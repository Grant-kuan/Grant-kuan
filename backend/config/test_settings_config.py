import importlib
import os
import unittest
from unittest import mock

from django.core.exceptions import ImproperlyConfigured

from . import settings as app_settings


BASE_ENV = {
    # 基础环境固定为合法的开发态，保证 tearDown 重载后模块仍可正常导入；
    # “未设置 DJANGO_DEBUG 时默认 fail-closed（生产模式）”由专门的测试
    # 移除该变量后单独验证。
    "DJANGO_DEBUG": "1",
    "DJANGO_SECRET_KEY": "unit-test-secret-key",
    "DB_NAME": "unit_test_db",
    "DB_USER": "unit_test_user",
    "DB_PASSWORD": "unit_test_password",
}


class SettingsConfigurationTests(unittest.TestCase):
    def reload_settings(self, *, remove=(), **overrides):
        env = dict(BASE_ENV)
        env.update(overrides)
        for key in remove:
            env.pop(key, None)
        with mock.patch.dict(os.environ, env, clear=True), mock.patch("dotenv.load_dotenv"):
            return importlib.reload(app_settings)

    def tearDown(self):
        with mock.patch.dict(os.environ, BASE_ENV, clear=True), mock.patch("dotenv.load_dotenv"):
            importlib.reload(app_settings)

    def test_debug_enabled_by_default_uses_wildcard_allowed_host(self):
        settings = self.reload_settings(DJANGO_DEBUG="true")

        self.assertTrue(settings.DEBUG)
        self.assertEqual(settings.ALLOWED_HOSTS, ["*"])

    def test_debug_recognizes_case_insensitive_yes_value(self):
        settings = self.reload_settings(DJANGO_DEBUG="YES")

        self.assertTrue(settings.DEBUG)
        self.assertEqual(settings.ALLOWED_HOSTS, ["*"])

    def test_allowed_hosts_are_trimmed_and_blank_entries_are_removed(self):
        settings = self.reload_settings(
            DJANGO_ALLOWED_HOSTS="  app.example.com , , api.example.com,  "
        )

        self.assertEqual(settings.ALLOWED_HOSTS, ["app.example.com", "api.example.com"])

    def test_production_uses_configured_allowed_hosts(self):
        settings = self.reload_settings(
            DJANGO_DEBUG="0",
            DJANGO_ALLOWED_HOSTS="example.com, api.example.com",
            DJANGO_SECRET_KEY="production-test-key",
        )

        self.assertFalse(settings.DEBUG)
        self.assertEqual(settings.ALLOWED_HOSTS, ["example.com", "api.example.com"])

    def test_production_rejects_missing_allowed_hosts(self):
        with self.assertRaises(ImproperlyConfigured) as raised:
            self.reload_settings(DJANGO_DEBUG="0")

        self.assertIn("Set DJANGO_ALLOWED_HOSTS when DEBUG is disabled.", str(raised.exception))

    def test_production_rejects_blank_allowed_hosts(self):
        with self.assertRaises(ImproperlyConfigured) as raised:
            self.reload_settings(DJANGO_DEBUG="false", DJANGO_ALLOWED_HOSTS=" , , ")

        self.assertIn("Set DJANGO_ALLOWED_HOSTS when DEBUG is disabled.", str(raised.exception))

    def test_missing_secret_key_in_production_raises(self):
        with self.assertRaises(ImproperlyConfigured) as raised:
            self.reload_settings(DJANGO_DEBUG="0", remove=("DJANGO_SECRET_KEY",))

        self.assertIn("DJANGO_SECRET_KEY must be configured when DEBUG is disabled.", str(raised.exception))

    def test_placeholder_secret_key_in_production_raises(self):
        with self.assertRaises(ImproperlyConfigured) as raised:
            self.reload_settings(
                DJANGO_DEBUG="0",
                DJANGO_SECRET_KEY="change-this-placeholder",
                DJANGO_ALLOWED_HOSTS="example.com",
            )

        self.assertIn("Replace the placeholder DJANGO_SECRET_KEY before deployment.", str(raised.exception))

    def test_debug_mode_falls_back_to_local_development_secret_key(self):
        settings = self.reload_settings(
            DJANGO_DEBUG="1",
            remove=("DJANGO_SECRET_KEY",),
        )

        self.assertTrue(settings.DEBUG)
        self.assertEqual(settings.SECRET_KEY, "local-development-key-change-before-deploy")

    def test_missing_debug_defaults_to_production_and_requires_secret_key(self):
        with self.assertRaises(ImproperlyConfigured) as raised:
            self.reload_settings(remove=("DJANGO_DEBUG", "DJANGO_SECRET_KEY"))

        self.assertIn(
            "DJANGO_SECRET_KEY must be configured when DEBUG is disabled.",
            str(raised.exception),
        )

    def test_missing_debug_defaults_to_production_and_requires_allowed_hosts(self):
        with self.assertRaises(ImproperlyConfigured) as raised:
            self.reload_settings(remove=("DJANGO_DEBUG", "DJANGO_ALLOWED_HOSTS"))

        self.assertIn(
            "Set DJANGO_ALLOWED_HOSTS when DEBUG is disabled.",
            str(raised.exception),
        )

    def test_database_options_are_loaded_and_trimmed(self):
        settings = self.reload_settings(
            DB_NAME="  grant_db  ",
            DB_USER="  grant_user  ",
            DB_HOST="  db.local  ",
            DB_PORT="  3307  ",
            DB_CONN_MAX_AGE="15",
        )

        database = settings.DATABASES["default"]
        self.assertEqual(database["ENGINE"], "django.db.backends.mysql")
        self.assertEqual(database["NAME"], "grant_db")
        self.assertEqual(database["USER"], "grant_user")
        self.assertEqual(database["PASSWORD"], "unit_test_password")
        self.assertEqual(database["HOST"], "db.local")
        self.assertEqual(database["PORT"], "3307")
        self.assertEqual(database["CONN_MAX_AGE"], 15)
        self.assertTrue(database["CONN_HEALTH_CHECKS"])
        self.assertEqual(database["OPTIONS"], {"charset": "utf8mb4"})

    def test_missing_database_options_raise(self):
        with self.assertRaises(ImproperlyConfigured) as raised:
            self.reload_settings(DB_USER="")

        self.assertIn("Configure DB_NAME, DB_USER and DB_PASSWORD for the MySQL database.", str(raised.exception))

    def test_common_django_settings_are_configured(self):
        settings = self.reload_settings()

        self.assertEqual(settings.ROOT_URLCONF, "config.urls")
        self.assertEqual(settings.WSGI_APPLICATION, "config.wsgi.application")
        self.assertEqual(settings.ASGI_APPLICATION, "config.asgi.application")
        self.assertEqual(settings.AUTH_USER_MODEL, "backend_api.Account")
        self.assertEqual(settings.LANGUAGE_CODE, "zh-hans")
        self.assertEqual(settings.TIME_ZONE, "Asia/Shanghai")
        self.assertEqual(settings.STATIC_URL, "static/")
        self.assertFalse(settings.APPEND_SLASH)


if __name__ == "__main__":
    unittest.main()
