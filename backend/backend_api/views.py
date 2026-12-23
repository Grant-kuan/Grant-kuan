import hashlib
import hmac
import json
import os
import re
import secrets
from datetime import datetime, time, timedelta
from functools import wraps
from urllib.parse import urlsplit

from django.conf import settings
from django.contrib.auth import authenticate
from django.db import IntegrityError, transaction
from django.http import JsonResponse
from django.shortcuts import redirect
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime
from django.views.decorators.csrf import csrf_exempt

from .models import Account, ApiToken, BackendSettings, FinanceSnapshot, FrontendUser
from . import wechat


PHONE_PATTERN = re.compile(r"^1[3-9]\d{9}$")
MAX_BODY_SIZE = 5 * 1024 * 1024


def json_error(detail, status=400):
    return JsonResponse({"detail": detail}, status=status)


def parse_body(request):
    if len(request.body) > MAX_BODY_SIZE:
        raise ValueError("请求数据过大")
    if not request.body:
        return {}
    try:
        value = json.loads(request.body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise ValueError("请求体不是有效 JSON") from error
    if not isinstance(value, dict):
        raise ValueError("请求体必须是 JSON 对象")
    return value


def handle_body_errors(view):
    @wraps(view)
    def wrapped(request, *args, **kwargs):
        try:
            return view(request, *args, **kwargs)
        except ValueError as error:
            return json_error(str(error))
        except IntegrityError:
            return json_error("手机号已存在", status=409)

    return wrapped


def get_api_user(request):
    header = request.headers.get("Authorization", "").strip()
    match = re.match(r"^(?:Bearer|Token)\s+(.+)$", header, re.IGNORECASE)
    if not match:
        return None
    try:
        token_obj = ApiToken.objects.select_related("user").get(
            key=match.group(1).strip()
        )
    except ApiToken.DoesNotExist:
        return None
    user = token_obj.user
    if not user.is_active:
        return None

    # 会话有效期：距最后活跃超过 SESSION_TTL_DAYS 天即过期，删除该令牌并返回 401；
    # 未过期则滑动续期——刷新最后活跃时间，活跃用户不掉线，长期不活跃才掉登录。
    ttl = timedelta(days=settings.SESSION_TTL_DAYS)
    now = timezone.now()
    if now - token_obj.created_at > ttl:
        token_obj.delete()
        return None
    token_obj.created_at = now
    token_obj.save(update_fields=["created_at"])
    return user


def token_required(view):
    @wraps(view)
    def wrapped(request, *args, **kwargs):
        user = get_api_user(request)
        if user is None or not user.is_active:
            return json_error("未登录或 Token 已失效", status=401)
        request.api_user = user
        return view(request, *args, **kwargs)

    return csrf_exempt(wrapped)


def admin_token_required(view):
    @wraps(view)
    def wrapped(request, *args, **kwargs):
        user = get_api_user(request)
        if user is None or not user.is_active:
            return json_error("未登录或 Token 已失效", status=401)
        if not user.is_staff:
            return json_error("无管理员权限", status=403)
        request.api_user = user
        return view(request, *args, **kwargs)

    return csrf_exempt(wrapped)


def user_payload(user):
    return {
        "id": user.id,
        "phone": user.phone or "",
        "nickname": getattr(user, "nickname", "") or "",
        "openid": getattr(user, "openid", "") or "",
        "authType": "wechat" if getattr(user, "openid", None) else "password",
        "createdAt": user.created_at.isoformat(),
    }


def create_api_token(user):
    # 多端共存：同一账号可在 App / PC / 小程序同时在线，签发新令牌不剔除旧令牌；
    # 旧令牌继续有效，仅在账号被禁用、或该端手动退出（本地清除凭据）后失效。
    return ApiToken.objects.create(user=user).key


def sync_frontend_user(user):
    FrontendUser.objects.update_or_create(
        phone=user.phone,
        defaults={"auth_type": "password"},
    )


def password_matches_legacy(user, password):
    if not user.legacy_salt or not user.legacy_password_hash:
        return False
    try:
        actual = hashlib.scrypt(
            password.encode("utf-8"),
            salt=user.legacy_salt.encode("utf-8"),
            n=16384,
            r=8,
            p=1,
            dklen=64,
        ).hex()
    except (ValueError, MemoryError):
        return False
    return hmac.compare_digest(actual, user.legacy_password_hash)


def health(request):
    if request.method != "GET":
        return json_error("请求方法不支持", status=405)
    return JsonResponse({"ok": True, "service": "grant-django-backend"})


def app_version(request):
    """公开的最新客户端版本信息：App/H5/小程序据此检测更新并展示一致版本号。

    版本号、APK 地址等通过环境变量配置，缺省回退到当前线上版本；发版时同步
    升级这些环境变量即可，无需改库。

    - 全量更新：versionName/versionCode/apkUrl，Android 下载 APK 覆盖安装；
      原生层、权限、SDK 变更必须走全量 APK。
    - 热更新（wgt）：wgtUrl/wgtVersion 仅含 JS/UI 资源包，App 端检测到更新的
      wgtVersion 时下载 wgt 安装并重启，无需重装 APK；wgtVersion 为空表示当前
      没有可下发的热更新包。
    """
    if request.method != "GET":
        return json_error("请求方法不支持", status=405)
    try:
        version_code = int(os.environ.get("APP_VERSION_CODE", "126") or 126)
    except ValueError:
        version_code = 126
    force_update = os.environ.get("APP_FORCE_UPDATE", "0").lower() in {"1", "true", "yes"}
    return JsonResponse(
        {
            "versionName": os.environ.get(
                "APP_VERSION_NAME", "1.1.26"
            ).strip(),
            "versionCode": version_code,
            "apkUrl": os.environ.get(
                "APP_APK_URL",
                "https://api.zxtselect.com/apk/grant-jizhang-1.1.26.apk",
            ).strip(),
            "releaseNotes": os.environ.get("APP_RELEASE_NOTES", "").strip(),
            "forceUpdate": force_update,
            "wgtUrl": os.environ.get("APP_WGT_URL", "").strip(),
            "wgtVersion": os.environ.get("APP_WGT_VERSION", "").strip(),
        }
    )


def root(request):
    frontend_url = os.environ.get("FRONTEND_URL")
    if not frontend_url:
        hostname = urlsplit(f"//{request.get_host()}").hostname or "127.0.0.1"
        frontend_port = os.environ.get("FRONTEND_PORT", "5173")
        frontend_url = f"{request.scheme}://{hostname}:{frontend_port}"
    return redirect(frontend_url)


@csrf_exempt
@handle_body_errors
def register(request):
    if request.method != "POST":
        return json_error("请求方法不支持", status=405)
    body = parse_body(request)
    phone = str(body.get("phone") or "").strip()
    password = str(body.get("password") or "")
    nickname = str(body.get("nickname") or "").strip()[:32]
    if not PHONE_PATTERN.fullmatch(phone):
        return json_error("请输入正确的手机号")
    if len(password) < 4:
        return json_error("密码至少 4 位")
    if Account.objects.filter(phone=phone).exists():
        return json_error("该手机号已注册", status=409)

    with transaction.atomic():
        user = Account.objects.create_user(
            username=phone,
            phone=phone,
            password=password,
            nickname=nickname,
        )
        token = create_api_token(user)
        sync_frontend_user(user)
    return JsonResponse(
        {"ok": True, "user": user_payload(user), "token": token},
        status=201,
    )


@csrf_exempt
@handle_body_errors
def login(request):
    if request.method != "POST":
        return json_error("请求方法不支持", status=405)
    body = parse_body(request)
    phone = str(body.get("phone") or "").strip()
    password = str(body.get("password") or "")
    try:
        account = Account.objects.get(phone=phone, is_active=True)
    except Account.DoesNotExist:
        return json_error("账号或密码不正确", status=401)
    user = authenticate(request, username=account.username, password=password)
    if user is None:
        user = account
        if not password_matches_legacy(user, password):
            return json_error("账号或密码不正确", status=401)
        user.set_password(password)
        user.legacy_salt = ""
        user.legacy_password_hash = ""
        user.save(update_fields=["password", "legacy_salt", "legacy_password_hash"])

    token = create_api_token(user)
    sync_frontend_user(user)
    return JsonResponse({"ok": True, "user": user_payload(user), "token": token})


@csrf_exempt
@handle_body_errors
def wechat_login(request):
    """微信小程序静默登录：code 换 openid，按 openid 找/建账号并签发 token。"""
    if request.method != "POST":
        return json_error("请求方法不支持", status=405)
    body = parse_body(request)
    code = str(body.get("code") or "").strip()
    try:
        session = wechat.code2session(code)
    except wechat.WechatAuthError as error:
        return json_error(error.detail, status=401)

    openid = session["openid"]
    unionid = session["unionid"]
    account = Account.objects.filter(openid=openid).first()
    if account is None:
        account = Account.objects.create_wechat_user(openid, unionid)
    elif unionid and account.unionid != unionid:
        account.unionid = unionid
        account.save(update_fields=["unionid"])

    if not account.is_active:
        return json_error("账号已被禁用", status=403)

    token = create_api_token(account)
    return JsonResponse({"ok": True, "user": user_payload(account), "token": token})


@admin_token_required
def admin_overview(request):
    if request.method != "GET":
        return json_error("请求方法不支持", status=405)
    settings_row = BackendSettings.objects.select_related("primary_user").filter(pk=1).first()
    snapshots = {
        item.user_id: {"phone": item.user.phone, "snapshot": item.data}
        for item in FinanceSnapshot.objects.select_related("user").all()
    }
    return JsonResponse(
        {
            "ok": True,
            "currentUserId": request.api_user.id,
            "primaryUserId": settings_row.primary_user_id if settings_row else "",
            "users": [user_payload(item) for item in Account.objects.all()],
            "snapshots": {
                item.id: {
                    "phone": item.phone,
                    "snapshot": snapshots.get(item.id, {}).get("snapshot"),
                }
                for item in Account.objects.all()
            },
            "frontendUsers": [
                frontend_user_payload(item) for item in FrontendUser.objects.all()
            ],
        }
    )


@admin_token_required
@handle_body_errors
def admin_users(request):
    if request.method != "POST":
        return json_error("请求方法不支持", status=405)
    body = parse_body(request)
    phone = str(body.get("phone") or "").strip()
    password = str(body.get("password") or "")
    if not PHONE_PATTERN.fullmatch(phone):
        return json_error("请输入正确的手机号")
    if len(password) < 4:
        return json_error("密码至少 4 位")
    if Account.objects.filter(phone=phone).exists():
        return json_error("该手机号已存在", status=409)
    user = Account.objects.create_user(
        username=phone,
        phone=phone,
        password=password,
    )
    return JsonResponse(
        {"ok": True, "message": "用户已新增", "user": user_payload(user)},
        status=201,
    )


@admin_token_required
@handle_body_errors
def admin_user_item(request, user_id):
    try:
        user = Account.objects.get(pk=user_id)
    except Account.DoesNotExist:
        return json_error("用户不存在", status=404)
    if request.method == "DELETE":
        user.delete()
        return JsonResponse({"ok": True, "message": "用户已删除"})
    if request.method != "PUT":
        return json_error("请求方法不支持", status=405)
    body = parse_body(request)
    phone = str(body.get("phone") or "").strip()
    password = str(body.get("password") or "")
    if not PHONE_PATTERN.fullmatch(phone):
        return json_error("请输入正确的手机号")
    if Account.objects.filter(phone=phone).exclude(pk=user_id).exists():
        return json_error("该手机号已存在", status=409)
    if password and len(password) < 6:
        return json_error("密码至少 6 位")
    user.phone = phone
    if password:
        user.set_password(password)
        user.legacy_salt = ""
        user.legacy_password_hash = ""
    user.save()
    return JsonResponse({"ok": True, "message": "用户已修改", "user": user_payload(user)})


@admin_token_required
@handle_body_errors
def admin_primary(request):
    if request.method != "PUT":
        return json_error("请求方法不支持", status=405)
    body = parse_body(request)
    user_id = str(body.get("userId") or "")
    try:
        primary_user = Account.objects.get(pk=user_id)
    except Account.DoesNotExist:
        return json_error("账号不存在")
    settings_row, _ = BackendSettings.objects.get_or_create(pk=1)
    settings_row.primary_user = primary_user
    settings_row.save(update_fields=["primary_user"])
    return JsonResponse(
        {"ok": True, "message": "主账号已设置", "primaryUserId": primary_user.id}
    )


def frontend_user_payload(user):
    return {
        "id": user.id,
        "phone": user.phone,
        "authType": user.auth_type,
        "createdAt": user.created_at.isoformat(),
    }


def parse_created_at(value):
    if not value:
        return None
    parsed = parse_datetime(str(value))
    if parsed:
        return parsed
    parsed_date = parse_date(str(value))
    if not parsed_date:
        return None
    return timezone.make_aware(datetime.combine(parsed_date, time.min))


@admin_token_required
@handle_body_errors
def admin_frontend_users(request):
    if request.method not in {"PUT", "POST"}:
        return json_error("请求方法不支持", status=405)
    body = parse_body(request)
    if request.method == "POST":
        phone = str(body.get("phone") or "").strip()
        if not PHONE_PATTERN.fullmatch(phone):
            return json_error("请输入正确的手机号")
        if FrontendUser.objects.filter(phone=phone).exists():
            return json_error("该手机号已存在", status=409)
        user = FrontendUser.objects.create(
            phone=phone,
            auth_type="wechat" if body.get("authType") == "wechat" else "password",
        )
        return JsonResponse(
            {"ok": True, "message": "用户已新增", "user": frontend_user_payload(user)},
            status=201,
        )

    users = body.get("users")
    if not isinstance(users, list):
        return json_error("users 必须是数组")
    clean_users = []
    seen_phones = set()
    for item in users:
        if not isinstance(item, dict):
            continue
        phone = str(item.get("phone") or item.get("username") or "").strip()
        if not PHONE_PATTERN.fullmatch(phone) or phone in seen_phones:
            continue
        seen_phones.add(phone)
        clean_users.append(
            {
                "id": str(item.get("id") or secrets.token_hex(16))[:64],
                "phone": phone,
                "auth_type": "wechat" if item.get("authType") == "wechat" else "password",
                "created_at": parse_created_at(item.get("createdAt")),
            }
        )
    with transaction.atomic():
        FrontendUser.objects.all().delete()
        for item in clean_users:
            values = {
                "phone": item["phone"],
                "auth_type": item["auth_type"],
            }
            if item["created_at"] is not None:
                values["created_at"] = item["created_at"]
            FrontendUser.objects.create(id=item["id"], **values)
    return JsonResponse({"ok": True, "message": "注册用户已同步"})


@admin_token_required
@handle_body_errors
def admin_frontend_user_item(request, user_id):
    try:
        user = FrontendUser.objects.get(pk=user_id)
    except FrontendUser.DoesNotExist:
        return json_error("用户不存在", status=404)
    if request.method == "DELETE":
        user.delete()
        return JsonResponse({"ok": True, "message": "用户已删除"})
    if request.method != "PUT":
        return json_error("请求方法不支持", status=405)
    body = parse_body(request)
    phone = str(body.get("phone") or "").strip()
    if not PHONE_PATTERN.fullmatch(phone):
        return json_error("请输入正确的手机号")
    if FrontendUser.objects.filter(phone=phone).exclude(pk=user_id).exists():
        return json_error("该手机号已存在", status=409)
    user.phone = phone
    user.auth_type = "wechat" if body.get("authType") == "wechat" else "password"
    user.save(update_fields=["phone", "auth_type"])
    return JsonResponse(
        {"ok": True, "message": "用户已修改", "user": frontend_user_payload(user)}
    )


@admin_token_required
@handle_body_errors
def admin_snapshot_item(request, user_id):
    try:
        user = Account.objects.get(pk=user_id)
    except Account.DoesNotExist:
        return json_error("用户不存在", status=404)
    if request.method == "DELETE":
        FinanceSnapshot.objects.filter(user=user).delete()
        return JsonResponse({"ok": True, "message": "数据已删除"})
    if request.method != "PUT":
        return json_error("请求方法不支持", status=405)
    snapshot = parse_body(request)
    FinanceSnapshot.objects.update_or_create(user=user, defaults={"data": snapshot})
    return JsonResponse({"ok": True, "message": "数据已修改"})


@token_required
@handle_body_errors
def finance_sync(request):
    user = request.api_user
    if request.method == "GET":
        snapshot = FinanceSnapshot.objects.filter(user=user).first()
        return JsonResponse({"ok": True, "snapshot": snapshot.data if snapshot else None})
    if request.method == "PUT":
        data = parse_body(request)
        FinanceSnapshot.objects.update_or_create(user=user, defaults={"data": data})
        return JsonResponse({"ok": True, "message": "云端数据已保存"})
    if request.method == "DELETE":
        FinanceSnapshot.objects.filter(user=user).delete()
        return JsonResponse({"ok": True, "message": "云端数据已删除"})
    return json_error("请求方法不支持", status=405)
