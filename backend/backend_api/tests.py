import json
import os
import hashlib
import tempfile
from datetime import timedelta
from pathlib import Path
from unittest.mock import patch

from django.core.management import call_command
from django.contrib.sessions.backends.db import SessionStore
from django.contrib.sessions.models import Session
from django.contrib.admin.models import ADDITION, LogEntry
from django.contrib.contenttypes.models import ContentType
from django.test import Client, TestCase
from django.utils import timezone

from .models import Account, ApiToken, BackendSettings, FinanceSnapshot, FrontendUser
from . import wechat


class FrontendApiTests(TestCase):
    def post_json(self, url, data, **extra):
        return self.client.post(
            url,
            data=json.dumps(data),
            content_type="application/json",
            **extra,
        )

    def register(self, phone):
        response = self.post_json(
            "/api/v1/auth/register/",
            {"phone": phone, "password": "1234"},
        )
        self.assertEqual(response.status_code, 201)
        self.assertTrue(FrontendUser.objects.filter(phone=phone).exists())
        return response.json()

    def auth_headers(self, token):
        return {"HTTP_AUTHORIZATION": f"Token {token}"}

    def create_admin_api(self, phone):
        user = Account.objects.create_superuser(phone=phone, password="admin-pass")
        token = ApiToken.objects.create(user=user)
        return user, self.auth_headers(token.key)

    def test_app_version_returns_configured_release(self):
        env = {
            "APP_VERSION_NAME": "1.2.0",
            "APP_VERSION_CODE": "120",
            "APP_APK_URL": "https://example.com/app.apk",
            "APP_RELEASE_NOTES": "修复已知问题",
            "APP_FORCE_UPDATE": "1",
            "APP_WGT_URL": "https://example.com/app.wgt",
            "APP_WGT_VERSION": "20261220-01",
        }
        with patch.dict(os.environ, env, clear=False):
            response = self.client.get("/api/v1/app-version/")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["versionName"], "1.2.0")
        self.assertEqual(body["versionCode"], 120)
        self.assertEqual(body["apkUrl"], "https://example.com/app.apk")
        self.assertEqual(body["releaseNotes"], "修复已知问题")
        self.assertTrue(body["forceUpdate"])
        self.assertEqual(body["wgtUrl"], "https://example.com/app.wgt")
        self.assertEqual(body["wgtVersion"], "20261220-01")

    def test_app_version_defaults_and_method_not_allowed(self):
        response = self.client.get("/api/v1/app-version/")
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["versionName"], "1.1.25")
        self.assertEqual(body["versionCode"], 125)
        self.assertIn(".apk", body["apkUrl"])
        self.assertFalse(body["forceUpdate"])
        self.assertIn("wgtUrl", body)
        self.assertIn("wgtVersion", body)
        self.assertEqual(body["wgtUrl"], "")
        self.assertEqual(body["wgtVersion"], "")
        self.assertEqual(self.client.post("/api/v1/app-version/").status_code, 405)

    def test_registration_login_and_duplicate_phone(self):
        registration = self.register("13800000001")
        self.assertEqual(registration["user"]["phone"], "13800000001")
        self.assertEqual(len(registration["token"]), 64)
        duplicate = self.post_json(
            "/api/v1/auth/register",
            {"phone": "13800000001", "password": "1234"},
        )
        self.assertEqual(duplicate.status_code, 409)

        login = self.post_json(
            "/api/v1/auth/login",
            {"phone": "13800000001", "password": "1234"},
        )
        self.assertEqual(login.status_code, 200)
        self.assertEqual(login.json()["user"]["id"], registration["user"]["id"])

    def test_multiple_devices_can_login_concurrently(self):
        # 同一账号可在多个端同时在线：先后两次登录签发的令牌都仍有效。
        first = self.register("13800000004")
        second = self.post_json(
            "/api/v1/auth/login",
            {"phone": "13800000004", "password": "1234"},
        )
        self.assertEqual(second.status_code, 200)
        second_token = second.json()["token"]

        first_still_valid = self.client.get(
            "/api/v1/finance/sync/",
            **self.auth_headers(first["token"]),
        )
        second_still_valid = self.client.get(
            "/api/v1/finance/sync/",
            **self.auth_headers(second_token),
        )
        self.assertEqual(first_still_valid.status_code, 200)
        self.assertEqual(second_still_valid.status_code, 200)
        self.assertEqual(
            ApiToken.objects.filter(user__phone="13800000004").count(), 2
        )

    def test_expired_token_is_rejected_and_removed(self):
        # 超过有效期未活跃的令牌：返回 401，并从库中删除，前端按 401 清本地凭据。
        auth = self.register("13800000031")
        token_obj = ApiToken.objects.get(key=auth["token"])
        token_obj.created_at = timezone.now() - timedelta(days=4)
        token_obj.save(update_fields=["created_at"])

        response = self.client.get(
            "/api/v1/finance/sync/",
            **self.auth_headers(auth["token"]),
        )
        self.assertEqual(response.status_code, 401)
        self.assertFalse(ApiToken.objects.filter(key=auth["token"]).exists())

    def test_active_token_is_renewed_on_each_request(self):
        # 滑动续期：未过期令牌在每次有效请求后把最后活跃时间刷新为当前时间。
        auth = self.register("13800000032")
        token_obj = ApiToken.objects.get(key=auth["token"])
        stale_at = timezone.now() - timedelta(days=1)
        token_obj.created_at = stale_at
        token_obj.save(update_fields=["created_at"])

        response = self.client.get(
            "/api/v1/finance/sync/",
            **self.auth_headers(auth["token"]),
        )
        self.assertEqual(response.status_code, 200)
        token_obj.refresh_from_db()
        self.assertGreaterEqual(token_obj.created_at, timezone.now() - timedelta(seconds=5))

    def test_admin_auth_uses_independent_username_and_frontend_login_uses_phone(self):
        account = Account.objects.create_user(
            username="independent-admin-name",
            phone="13800000026",
            password="secure-pass",
        )
        self.assertEqual(
            Account.objects.get(phone=account.phone).username,
            "independent-admin-name",
        )
        frontend_login = self.post_json(
            "/api/v1/auth/login/",
            {"phone": account.phone, "password": "secure-pass"},
        )
        self.assertEqual(frontend_login.status_code, 200)

        admin = Account.objects.create_superuser(
            username="django-admin-name",
            phone="13800000027",
            password="admin-pass",
        )
        admin_client = Client()
        admin_login = admin_client.post(
            "/admin/login/",
            {
                "username": admin.username,
                "password": "admin-pass",
                "next": "/admin/",
            },
        )
        self.assertEqual(admin_login.status_code, 302)
        self.assertEqual(admin_login["Location"], "/admin/")

        phone_login = Client().post(
            "/admin/login/",
            {
                "username": admin.phone,
                "password": "admin-pass",
                "next": "/admin/",
            },
        )
        self.assertEqual(phone_login.status_code, 200)

    def test_django_admin_and_frontend_management_pages_are_available(self):
        root = self.client.get("/", follow=False)
        self.assertEqual(root.status_code, 302)
        self.assertEqual(root["Location"], "http://testserver:5173")
        login_page = self.client.get("/login", follow=False)
        self.assertEqual(login_page.status_code, 302)
        self.assertEqual(login_page["Location"], "/admin/login/")

        native_login = self.client.get("/admin/login/")
        self.assertEqual(native_login.status_code, 200)
        self.assertContains(native_login, 'id="site-name"')
        self.assertContains(native_login, 'name="username"')

        superuser = Account.objects.create_superuser(
            phone="13800000012",
            password="1234",
        )
        self.client.force_login(superuser)
        dashboard = self.client.get("/admin/")
        self.assertEqual(dashboard.status_code, 200)
        self.assertContains(dashboard, "用户")
        self.assertContains(dashboard, "数据存储")
        self.assertEqual(
            self.client.get("/admin/backend_api/account/add/").status_code,
            200,
        )
        snapshot = FinanceSnapshot.objects.create(
            user=superuser,
            data={
                "profile": {"nickname": "测试昵称", "motto": "记录每一天"},
                "accounts": [
                    {"id": "cash", "name": "现金", "balance": 12},
                    {"id": "bank", "name": "银行卡", "balance": 0},
                ],
                "categories": [
                    {"id": "food", "name": "餐饮", "type": "expense"},
                    {"id": "shopping", "name": "购物", "type": "expense"},
                    {"id": "salary", "name": "工资", "type": "income"},
                    {"id": "investment", "name": "理财", "type": "income"},
                ],
                "records": [
                    {
                        "date": "2026-12-13",
                        "type": "expense",
                        "amount": 12,
                        "categoryId": "food",
                        "categoryName": "餐饮",
                        "accountId": "cash",
                        "accountName": "现金",
                    },
                    {
                        "date": "2026-12-13",
                        "type": "expense",
                        "amount": 3,
                        "categoryId": "food",
                        "categoryName": "餐饮",
                        "accountId": "cash",
                        "accountName": "现金",
                    },
                    {
                        "date": "2026-12-14",
                        "type": "income",
                        "amount": 50,
                        "categoryId": "salary",
                        "categoryName": "工资",
                        "accountId": "cash",
                        "accountName": "现金",
                    },
                ],
                "budgets": {"2026-12": 1000},
                "notes": [{"title": "采购计划", "content": "牛奶"}],
            },
        )
        snapshot_page = self.client.get(
            f"/admin/backend_api/financesnapshot/{snapshot.pk}/change/"
        )
        self.assertEqual(snapshot_page.status_code, 200)
        self.assertContains(snapshot_page, "测试昵称")
        self.assertContains(snapshot_page, "采购计划")
        self.assertContains(snapshot_page, "¥12.00")
        self.assertContains(snapshot_page, "现金")
        self.assertContains(snapshot_page, "支出分类")
        self.assertContains(snapshot_page, "finance_snapshot.js")
        self.assertContains(snapshot_page, "餐饮")
        self.assertContains(snapshot_page, "<th>数量</th>", html=True)
        self.assertContains(snapshot_page, "<td>餐饮</td><td>2</td>", html=True)
        self.assertContains(snapshot_page, "收入分类")
        self.assertContains(snapshot_page, "工资")
        self.assertNotContains(snapshot_page, "银行卡")
        self.assertNotContains(snapshot_page, "购物")
        self.assertNotContains(snapshot_page, "理财")
        self.assertNotContains(snapshot_page, 'id="id_data"')
        snapshot_html = snapshot_page.content.decode()
        self.assertLess(
            snapshot_html.index("2026-12-14"),
            snapshot_html.index("2026-12-13"),
        )

        empty_owner = Account.objects.create_user(phone="13800000024", password="1234")
        empty_snapshot = FinanceSnapshot.objects.create(user=empty_owner, data={})
        empty_snapshot_page = self.client.get(
            f"/admin/backend_api/financesnapshot/{empty_snapshot.pk}/change/"
        )
        self.assertNotContains(empty_snapshot_page, 'class="grant-snapshot-section"')
        self.assertNotContains(empty_snapshot_page, "暂无数据")

        preflight = self.client.options("/api/v1/auth/register/")
        self.assertEqual(preflight.status_code, 204)
        self.assertNotIn("Access-Control-Allow-Origin", preflight)

        allowed_preflight = self.client.options(
            "/api/v1/auth/register/",
            HTTP_ORIGIN="http://localhost:5173",
        )
        self.assertEqual(allowed_preflight.status_code, 204)
        self.assertEqual(
            allowed_preflight["Access-Control-Allow-Origin"],
            "http://localhost:5173",
        )

        denied_preflight = self.client.options(
            "/api/v1/auth/register/",
            HTTP_ORIGIN="https://evil.example.com",
        )
        self.assertNotIn("Access-Control-Allow-Origin", denied_preflight)

    def test_frontend_user_auth_type_uses_chinese_display_labels(self):
        account = Account.objects.create_user(phone="13800000014", password="1234")
        frontend_user = FrontendUser.objects.create(phone=account.phone, auth_type="password")
        superuser = Account.objects.create_superuser(
            phone="13800000015",
            password="1234",
        )
        self.client.force_login(superuser)

        page = self.client.get("/admin/backend_api/account/")
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, '<td class="field-frontend_auth_type_display">个人</td>', html=True)
        self.assertEqual(self.client.get("/admin/backend_api/frontenduser/").status_code, 404)

        frontend_user.auth_type = "wechat"
        frontend_user.save(update_fields=["auth_type"])
        page = self.client.get("/admin/backend_api/account/")
        self.assertContains(
            page,
            '<td class="field-frontend_auth_type_display">微信</td>',
            html=True,
        )

    def test_finance_snapshots_are_isolated_by_account(self):
        first = self.register("13800000002")
        second = self.register("13800000003")
        snapshot = {"records": [{"id": "record-1"}]}
        saved = self.client.put(
            "/api/v1/finance/sync/",
            data=json.dumps(snapshot),
            content_type="application/json",
            **self.auth_headers(first["token"]),
        )
        self.assertEqual(saved.status_code, 200)
        first_read = self.client.get(
            "/api/v1/finance/sync",
            **self.auth_headers(first["token"]),
        )
        second_read = self.client.get(
            "/api/v1/finance/sync",
            **self.auth_headers(second["token"]),
        )
        self.assertEqual(first_read.json()["snapshot"], snapshot)
        self.assertIsNone(second_read.json()["snapshot"])
        self.assertEqual(FinanceSnapshot.objects.count(), 1)

    def test_token_api_requests_bypass_session_csrf(self):
        auth = self.register("13800000013")
        csrf_checked_client = Client(enforce_csrf_checks=True)
        response = csrf_checked_client.put(
            "/api/v1/finance/sync/",
            data=json.dumps({"records": []}),
            content_type="application/json",
            **self.auth_headers(auth["token"]),
        )
        self.assertEqual(response.status_code, 200)

    def test_frontend_user_sync_drops_credentials_and_overview_omits_tokens(self):
        auth = self.register("13800000004")
        admin_user, headers = self.create_admin_api("13800000021")
        response = self.client.put(
            "/api/v1/admin/frontend-users/",
            data=json.dumps(
                {
                    "users": [
                        {
                            "id": "local-user",
                            "phone": "13800000005",
                            "authType": "password",
                            "passwordHash": "must-not-be-saved",
                            "salt": "must-not-be-saved",
                        }
                    ]
                }
            ),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(FrontendUser.objects.count(), 1)
        overview = self.client.get(
            "/api/v1/admin/overview",
            **headers,
        ).json()
        self.assertEqual(overview["currentUserId"], admin_user.id)
        self.assertNotIn("tokenUsers", overview)
        self.assertNotIn("passwordHash", overview["frontendUsers"][0])
        self.assertNotIn("salt", overview["frontendUsers"][0])
        self.assertNotIn("token", overview)
        self.assertTrue(Account.objects.filter(phone="13800000004").exists())

    def test_admin_crud_updates_users_primary_account_and_snapshots(self):
        _, headers = self.create_admin_api("13800000022")
        created = self.post_json(
            "/api/v1/admin/users",
            {"phone": "13800000007", "password": "1234"},
            **headers,
        )
        self.assertEqual(created.status_code, 201)
        user_id = created.json()["user"]["id"]
        updated = self.client.put(
            f"/api/v1/admin/users/{user_id}",
            data=json.dumps({"phone": "13800000008", "password": "567890"}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(updated.status_code, 200)

        primary = self.client.put(
            "/api/v1/admin/primary",
            data=json.dumps({"userId": user_id}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(primary.json()["primaryUserId"], user_id)
        snapshot = {"records": [{"id": "managed-record"}]}
        saved = self.client.put(
            f"/api/v1/admin/snapshots/{user_id}",
            data=json.dumps(snapshot),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(saved.status_code, 200)
        overview = self.client.get("/api/v1/admin/overview", **headers).json()
        self.assertEqual(overview["snapshots"][user_id]["snapshot"], snapshot)

        deleted_snapshot = self.client.delete(
            f"/api/v1/admin/snapshots/{user_id}", **headers
        )
        self.assertEqual(deleted_snapshot.status_code, 200)
        deleted_user = self.client.delete(
            f"/api/v1/admin/users/{user_id}", **headers
        )
        self.assertEqual(deleted_user.status_code, 200)

        frontend = self.post_json(
            "/api/v1/admin/frontend-users",
            {"phone": "13800000009", "authType": "wechat"},
            **headers,
        )
        frontend_id = frontend.json()["user"]["id"]
        frontend_update = self.client.put(
            f"/api/v1/admin/frontend-users/{frontend_id}",
            data=json.dumps({"phone": "13800000010", "authType": "password"}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(frontend_update.status_code, 200)
        frontend_delete = self.client.delete(
            f"/api/v1/admin/frontend-users/{frontend_id}", **headers
        )
        self.assertEqual(frontend_delete.status_code, 200)

    def test_regular_accounts_cannot_read_or_change_other_users_admin_data(self):
        first = self.register("13800000023")
        second = self.register("13800000024")
        private_snapshot = {"records": [{"id": "second-only"}]}
        self.client.put(
            "/api/v1/finance/sync/",
            data=json.dumps(private_snapshot),
            content_type="application/json",
            **self.auth_headers(second["token"]),
        )

        overview = self.client.get(
            "/api/v1/admin/overview",
            **self.auth_headers(first["token"]),
        )
        self.assertEqual(overview.status_code, 403)
        read_other = self.client.put(
            f"/api/v1/admin/snapshots/{second['user']['id']}",
            data=json.dumps({"records": [{"id": "tampered"}]}),
            content_type="application/json",
            **self.auth_headers(first["token"]),
        )
        self.assertEqual(read_other.status_code, 403)
        first_snapshot = self.client.get(
            "/api/v1/finance/sync/",
            **self.auth_headers(first["token"]),
        )
        second_snapshot = self.client.get(
            "/api/v1/finance/sync/",
            **self.auth_headers(second["token"]),
        )
        self.assertIsNone(first_snapshot.json()["snapshot"])
        self.assertEqual(second_snapshot.json()["snapshot"], private_snapshot)

    def test_deleting_primary_account_clears_primary_reference(self):
        primary = Account.objects.create_user(phone="13800000016", password="1234")
        other = Account.objects.create_user(phone="13800000020", password="1234")
        admin_user = Account.objects.create_superuser(
            phone="13800000017",
            password="1234",
        )
        FinanceSnapshot.objects.create(user=primary, data={"records": [{"id": "p"}]})
        FinanceSnapshot.objects.create(user=other, data={"records": [{"id": "o"}]})
        ApiToken.objects.create(user=primary)
        FrontendUser.objects.create(phone=primary.phone, auth_type="password")
        FrontendUser.objects.create(phone=other.phone, auth_type="password")
        LogEntry.objects.create(
            user=admin_user,
            content_type=ContentType.objects.get_for_model(Account),
            object_id=str(primary.pk),
            object_repr=primary.phone,
            action_flag=ADDITION,
            change_message="注册",
        )
        LogEntry.objects.create(
            user=admin_user,
            content_type=ContentType.objects.get_for_model(Account),
            object_id=str(other.pk),
            object_repr=other.phone,
            action_flag=ADDITION,
            change_message="注册",
        )
        primary_session = SessionStore()
        primary_session["_auth_user_id"] = str(primary.pk)
        primary_session.create()
        other_session = SessionStore()
        other_session["_auth_user_id"] = str(other.pk)
        other_session.create()
        settings_row = BackendSettings.objects.create(primary_user=primary)
        self.client.force_login(admin_user)

        response = self.client.post(
            f"/admin/backend_api/account/{primary.pk}/delete/",
            {"post": "yes"},
        )

        self.assertEqual(response.status_code, 302)
        self.assertFalse(Account.objects.filter(pk=primary.pk).exists())
        self.assertFalse(FinanceSnapshot.objects.filter(user=primary).exists())
        self.assertFalse(ApiToken.objects.filter(user=primary).exists())
        self.assertFalse(FrontendUser.objects.filter(phone=primary.phone).exists())
        self.assertFalse(Session.objects.filter(session_key=primary_session.session_key).exists())
        self.assertFalse(
            LogEntry.objects.filter(
                content_type=ContentType.objects.get_for_model(Account),
                object_id=str(primary.pk),
            ).exists()
        )
        self.assertTrue(FinanceSnapshot.objects.filter(user=other).exists())
        self.assertTrue(FrontendUser.objects.filter(phone=other.phone).exists())
        self.assertTrue(Session.objects.filter(session_key=other_session.session_key).exists())
        self.assertTrue(
            LogEntry.objects.filter(
                content_type=ContentType.objects.get_for_model(Account),
                object_id=str(other.pk),
            ).exists()
        )
        re_registered = self.register(primary.phone)
        self.assertNotEqual(re_registered["user"]["id"], primary.pk)
        self.assertFalse(
            FinanceSnapshot.objects.filter(user_id=re_registered["user"]["id"]).exists()
        )
        settings_row.refresh_from_db()
        self.assertIsNone(settings_row.primary_user_id)

    def test_frontend_user_metadata_is_merged_and_admin_password_can_be_reset(self):
        account = Account.objects.create_user(phone="13800000018", password="old-pass")
        token = ApiToken.objects.create(user=account)
        FrontendUser.objects.create(phone=account.phone, auth_type="wechat")
        admin_user = Account.objects.create_superuser(
            phone="13800000019",
            password="admin-pass",
        )
        self.client.force_login(admin_user)

        user_list = self.client.get("/admin/backend_api/account/")
        self.assertEqual(user_list.status_code, 200)
        self.assertContains(user_list, "用户名")
        self.assertContains(user_list, "前端账号类型")
        self.assertContains(user_list, "微信")
        self.assertNotContains(user_list, "/admin/backend_api/frontenduser/")

        change_page = self.client.get(
            f"/admin/backend_api/account/{account.pk}/change/"
        )
        self.assertEqual(change_page.status_code, 200)
        self.assertContains(
            change_page,
            f'href="/admin/backend_api/account/{account.pk}/password/"',
        )
        self.assertContains(change_page, "重置密码")

        password_page = self.client.get(
            f"/admin/backend_api/account/{account.pk}/password/"
        )
        self.assertEqual(password_page.status_code, 200)
        reset = self.client.post(
            f"/admin/backend_api/account/{account.pk}/password/",
            {"password1": "new-pass-123", "password2": "new-pass-123"},
        )
        self.assertEqual(reset.status_code, 302)
        account.refresh_from_db()
        self.assertTrue(account.check_password("new-pass-123"))
        self.assertFalse(ApiToken.objects.filter(user=account).exists())
        revoked_request = self.client.get(
            "/api/v1/finance/sync/",
            **self.auth_headers(token.key),
        )
        self.assertEqual(revoked_request.status_code, 401)

        old_password_login = self.post_json(
            "/api/v1/auth/login/",
            {"phone": account.phone, "password": "old-pass"},
        )
        self.assertEqual(old_password_login.status_code, 401)
        new_password_login = self.post_json(
            "/api/v1/auth/login/",
            {"phone": account.phone, "password": "new-pass-123"},
        )
        self.assertEqual(new_password_login.status_code, 200)

    def test_node_data_import_preserves_legacy_token_and_password(self):
        phone = "13800000011"
        user_id = "a" * 32
        token = "b" * 64
        salt = "0123456789abcdef0123456789abcdef"
        password_hash = hashlib.scrypt(
            b"1234",
            salt=salt.encode("utf-8"),
            n=16384,
            r=8,
            p=1,
            dklen=64,
        ).hex()
        legacy = {
            "users": [
                {
                    "id": user_id,
                    "phone": phone,
                    "salt": salt,
                    "passwordHash": password_hash,
                    "createdAt": "2026-01-01T00:00:00.000Z",
                }
            ],
            "tokens": {token: user_id},
            "snapshots": {user_id: {"records": [{"id": "legacy"}]}},
            "frontendUsers": [],
            "primaryUserId": user_id,
        }
        with tempfile.TemporaryDirectory() as temp_dir:
            source = Path(temp_dir) / "legacy.json"
            source.write_text(json.dumps(legacy), encoding="utf-8")
            call_command("import_node_data", source=str(source), verbosity=0)

        imported = self.client.get(
            "/api/v1/finance/sync",
            **self.auth_headers(token),
        )
        self.assertEqual(imported.status_code, 200)
        self.assertEqual(imported.json()["snapshot"], legacy["snapshots"][user_id])
        migrated_login = self.post_json(
            "/api/v1/auth/login",
            {"phone": phone, "password": "1234"},
        )
        self.assertEqual(migrated_login.status_code, 200)
        account = Account.objects.get(pk=user_id)
        self.assertFalse(account.legacy_salt)
        self.assertFalse(account.legacy_password_hash)

    def test_wechat_login_creates_and_reuses_account_by_openid(self):
        openid = "oX9example-openid-0001"
        session = {"openid": openid, "unionid": "unionid-1", "session_key": "sk"}

        with patch("backend_api.wechat.code2session") as mock_code:
            mock_code.return_value = session
            first = self.post_json("/api/v1/auth/wechat/login/", {"code": "code-1"})
        self.assertEqual(first.status_code, 200)
        first_body = first.json()
        self.assertEqual(first_body["user"]["openid"], openid)
        self.assertEqual(first_body["user"]["authType"], "wechat")
        self.assertEqual(first_body["user"]["phone"], "")
        self.assertEqual(len(first_body["token"]), 64)

        account = Account.objects.get(openid=openid)
        self.assertIsNone(account.phone)
        self.assertFalse(account.has_usable_password())

        with patch("backend_api.wechat.code2session") as mock_code:
            mock_code.return_value = session
            second = self.post_json("/api/v1/auth/wechat/login/", {"code": "code-2"})
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.json()["user"]["id"], account.id)
        self.assertEqual(Account.objects.filter(openid=openid).count(), 1)

    def test_wechat_login_rejects_missing_code(self):
        with patch("backend_api.wechat.code2session") as mock_code:
            mock_code.side_effect = wechat.WechatAuthError("缺少微信登录凭证 code")
            response = self.post_json("/api/v1/auth/wechat/login/", {"code": ""})
        self.assertEqual(response.status_code, 401)
        mock_code.assert_called_once_with("")

    def test_wechat_login_propagates_wechat_error(self):
        with patch("backend_api.wechat.code2session") as mock_code:
            mock_code.side_effect = wechat.WechatAuthError("微信登录凭证无效", errcode=40029)
            response = self.post_json("/api/v1/auth/wechat/login/", {"code": "bad-code"})
        self.assertEqual(response.status_code, 401)
        self.assertIn("凭证无效", response.json()["detail"])

    def test_wechat_login_blocks_inactive_account(self):
        openid = "oX9example-openid-0002"
        account = Account.objects.create_wechat_user(openid, "unionid-2")
        account.is_active = False
        account.save(update_fields=["is_active"])

        with patch("backend_api.wechat.code2session") as mock_code:
            mock_code.return_value = {"openid": openid, "unionid": "unionid-2", "session_key": "sk"}
            response = self.post_json("/api/v1/auth/wechat/login/", {"code": "code-3"})
        self.assertEqual(response.status_code, 403)
