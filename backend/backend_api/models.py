import secrets
import uuid

from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.contrib.auth.models import PermissionsMixin
from django.db import models
from django.utils import timezone


def generate_id():
    return uuid.uuid4().hex


def generate_token():
    return secrets.token_hex(32)


class AccountManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, phone, password=None, username=None, **extra_fields):
        if not phone:
            raise ValueError("手机号不能为空")
        username = str(username or phone).strip()
        if not username:
            raise ValueError("用户名不能为空")
        account = self.model(username=username, phone=phone.strip(), **extra_fields)
        if password:
            account.set_password(password)
        else:
            account.set_unusable_password()
        account.save(using=self._db)
        return account

    def create_wechat_user(self, openid, unionid=""):
        """按微信 openid 创建独立账号：无手机号、不可用密码登录。"""
        if not openid:
            raise ValueError("openid 不能为空")
        account = self.model(
            username=f"wx_{openid}",
            phone=None,
            openid=openid,
            unionid=unionid or "",
        )
        account.set_unusable_password()
        account.save(using=self._db)
        return account

    def create_superuser(self, phone, password=None, username=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        if not extra_fields["is_staff"] or not extra_fields["is_superuser"]:
            raise ValueError("超级用户必须启用 staff 和 superuser 权限")
        return self.create_user(phone, password, username=username, **extra_fields)


class Account(AbstractBaseUser, PermissionsMixin):
    id = models.CharField(primary_key=True, max_length=32, default=generate_id, editable=False)
    username = models.CharField(
        "用户名",
        max_length=150,
        unique=True,
        validators=[UnicodeUsernameValidator()],
    )
    phone = models.CharField("手机号", max_length=11, unique=True, null=True, blank=True)
    nickname = models.CharField("昵称", max_length=32, blank=True, default="")
    openid = models.CharField("微信 openid", max_length=64, unique=True, null=True, blank=True)
    unionid = models.CharField("微信 unionid", max_length=64, blank=True, default="")
    created_at = models.DateTimeField("注册时间", default=timezone.now)
    is_active = models.BooleanField("启用", default=True)
    is_staff = models.BooleanField("管理员", default=False)
    legacy_salt = models.CharField(max_length=128, blank=True)
    legacy_password_hash = models.CharField(max_length=256, blank=True)

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = []
    objects = AccountManager()

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "用户"
        verbose_name_plural = "用户"

    def __str__(self):
        return self.username


class ApiToken(models.Model):
    key = models.CharField(primary_key=True, max_length=128, default=generate_token)
    user = models.ForeignKey(Account, on_delete=models.CASCADE, related_name="api_tokens")
    # 最后活跃时间（兼作签发时间）：鉴权通过时滑动续期刷新；超过有效期未活跃即删除。
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "API 令牌"
        verbose_name_plural = "API 令牌"


class FinanceSnapshot(models.Model):
    user = models.OneToOneField(
        Account,
        on_delete=models.CASCADE,
        related_name="finance_snapshot",
        verbose_name="用户",
    )
    data = models.JSONField("前端数据", default=dict)
    updated_at = models.DateTimeField("更新时间", auto_now=True, db_index=True)

    class Meta:
        verbose_name = "数据存储"
        verbose_name_plural = "数据存储"


class FrontendUser(models.Model):
    id = models.CharField(primary_key=True, max_length=64, default=generate_id)
    phone = models.CharField("手机号", max_length=11, unique=True)
    auth_type = models.CharField(
        "账号类型",
        max_length=16,
        default="password",
        choices=(("password", "个人"), ("wechat", "微信")),
    )
    created_at = models.DateTimeField("注册时间", default=timezone.now)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "注册用户"
        verbose_name_plural = "注册用户"

    def __str__(self):
        return self.phone


class BackendSettings(models.Model):
    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    primary_user = models.ForeignKey(
        Account,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name="主账号",
    )

    class Meta:
        verbose_name = "后端设置"
        verbose_name_plural = "后端设置"

