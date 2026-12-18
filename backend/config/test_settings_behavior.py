"""Unit tests for ``config.settings`` configuration resolution."""

import importlib
import os
import sys
import unittest
from pathlib import Path
from unittest import mock

from django.core.exceptions import ImproperlyConfigured

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import dotenv  # noqa: E402  (path setup must happen before importing dependencies)

SETTINGS_MODULE = "config.settings"
LOCAL_DEV_KEY = "local-development-key-change-before-deploy"

_BASE_ENV = {
    "DJANGO_DEBUG": "1",
    "DJANGO_SECRET_KEY": "unit-test-secret",
    "DJANGO_ALLOWED_HOSTS": "testserver",
    "DB_NAME": "grant_test",
    "DB_USER": "grant_test",
    "DB_PASSWORD": "test-only",
    "DB_HOST": "127.0.0.1",
    "DB_PORT": "3306",
    "DB_CONN_MAX_AGE": "60",
}


def _environment(**overrides):
    """Build a deterministic environment; ``None`` removes a variable."""
    env = dict(_BASE_ENV)
    for key, value in overrides.items():
        if value is None:
            env.pop(key, None)
        else:
            env[key] = value
    return env


def _load_settings(env=None):
    """Import or reload the settings module under the supplied environment."""
    env = dict(_BASE_ENV) if env is None else dict(env)
    was_imported = SETTINGS_MODULE in sys.modules

    with mock.patch.dict(os.environ, env, clear=True):
        with mock.patch.object(dotenv, "load_dotenv") as load_dotenv:
            if was_imported:
                module = importlib.reload(sys.modules[SETTINGS_MODULE])
            else:
                module = importlib.import_module(SETTINGS_MODULE)

    return module, load_dotenv


class SettingsConfigurationTests(unittest.TestCase):
    @classmethod
    def tearDownClass(cls):
        # Leave the module in a valid state for other tests in the same process.
        _load_settings()

    def test_module_paths_and_dotenv_loading(self):
        module, load_dotenv = _load_settings()

        self.assertEqual(module.BASE_DIR, Path(module.__file__).resolve().parent.parent)
        load_dotenv.assert_called_once_with(module.BASE_DIR.parent / ".env")

    def test_debug_accepts_truthy_values_case_insensitively(self):
        for raw_value in ("1", "true", "TRUE", "yes", "YeS"):
            with self.subTest(raw_value=raw_value):
                module, _ = _load_settings(_environment(DJANGO_DEBUG=raw_value))
                self.assertTrue(module.DEBUG)

    def test_debug_treats_unknown_and_empty_values_as_false(self):
        for raw_value in ("0", "false", "FALSE", "no", "", "unexpected"):
            with self.subTest(raw_value=raw_value):
                module, _ = _load_settings(_environment(DJANGO_DEBUG=raw_value))
                self.assertFalse(module.DEBUG)

    def test_secret_key_uses_configured_value(self):
        module, _ = _load_settings(
            _environment(
                DJANGO_DEBUG="0",
                DJANGO_SECRET_KEY="production-secret",
                DJANGO_ALLOWED_HOSTS="example.com",
            )
        )

        self.assertEqual(module.SECRET_KEY, "production-secret")

    def test_secret_key_defaults_to_local_development_key_in_debug_mode(self):
        module, _ = _load_settings(_environment(DJANGO_SECRET_KEY=None))

        self.assertEqual(module.SECRET_KEY, LOCAL_DEV_KEY)

    def test_production_requires_secret_key(self):
        env = _environment(
            DJANGO_DEBUG="0",
            DJANGO_SECRET_KEY=None,
            DJANGO_ALLOWED_HOSTS="example.com",
        )

        with self.assertRaisesRegex(
            ImproperlyConfigured,
            "DJANGO_SECRET_KEY must be configured when DEBUG is disabled",
        ):
            _load_settings(env)

    def test_placeholder_secret_key_is_allowed_in_debug_mode_only(self):
        debug_module, _ = _load_settings(
            _environment(DJANGO_DEBUG="1", DJANGO_SECRET_KEY="change-this-placeholder")
        )
        self.assertEqual(debug_module.SECRET_KEY, "change-this-placeholder")

        production_env = _environment(
            DJANGO_DEBUG="0",
            DJANGO_SECRET_KEY="change-this-placeholder",
            DJANGO_ALLOWED_HOSTS="example.com",
        )
        with self.assertRaisesRegex(
            ImproperlyConfigured, "Replace the placeholder DJANGO_SECRET_KEY"
        ):
            _load_settings(production_env)

    def test_allowed_hosts_defaults_to_wildcard_in_debug_mode(self):
        module, _ = _load_settings(_environment(DJANGO_ALLOWED_HOSTS=None))

        self.assertEqual(module.ALLOWED_HOSTS, ["*"])

    def test_allowed_hosts_are_trimmed_and_empty_entries_removed(self):
        module, _ = _load_settings(
            _environment(DJANGO_ALLOWED_HOSTS="  example.com , , api.example.com,  ")
        )

        self.assertEqual(module.ALLOWED_HOSTS, ["example.com", "api.example.com"])

    def test_production_requires_allowed_hosts(self):
        env = _environment(
            DJANGO_DEBUG="0",
            DJANGO_SECRET_KEY="production-secret",
            DJANGO_ALLOWED_HOSTS=None,
        )

        with self.assertRaisesRegex(
            ImproperlyConfigured, "Set DJANGO_ALLOWED_HOSTS when DEBUG is disabled"
        ):
            _load_settings(env)

    def test_production_accepts_explicit_allowed_hosts(self):
        module, _ = _load_settings(
            _environment(
                DJANGO_DEBUG="0",
                DJANGO_SECRET_KEY="production-secret",
                DJANGO_ALLOWED_HOSTS="example.com, localhost",
            )
        )

        self.assertEqual(module.ALLOWED_HOSTS, ["example.com", "localhost"])

    def test_database_options_use_environment_values(self):
        module, _ = _load_settings(
            _environment(
                DB_NAME=" grant_app ",
                DB_USER=" alice ",
                DB_PASSWORD=" p@ss word ",
                DB_HOST=" db.local ",
                DB_PORT=" 3307 ",
                DB_CONN_MAX_AGE="15",
            )
        )

        database = module.DATABASES["default"]
        self.assertEqual(database["ENGINE"], "django.db.backends.mysql")
        self.assertEqual(database["NAME"], "grant_app")
        self.assertEqual(database["USER"], "alice")
        self.assertEqual(database["PASSWORD"], " p@ss word ")
        self.assertEqual(database["HOST"], "db.local")
        self.assertEqual(database["PORT"], "3307")
        self.assertEqual(database["CONN_MAX_AGE"], 15)
        self.assertIs(database["CONN_HEALTH_CHECKS"], True)
        self.assertEqual(database["OPTIONS"], {"charset": "utf8mb4"})

    def test_database_options_fall_back_to_defaults(self):
        # 显式提供密码以通过“必填凭据”校验；NAME/USER/HOST/PORT 均走代码默认值。
        # 密码默认值为空字符串，其“缺失即报错”由 test_missing_required_* 覆盖。
        module, _ = _load_settings({"DJANGO_DEBUG": "1", "DB_PASSWORD": "test-only"})

        database = module.DATABASES["default"]
        self.assertEqual(database["NAME"], "backend")
        self.assertEqual(database["USER"], "root")
        self.assertEqual(database["PASSWORD"], "test-only")
        self.assertEqual(database["HOST"], "127.0.0.1")
        self.assertEqual(database["PORT"], "3306")
        self.assertEqual(database["CONN_MAX_AGE"], 60)

    def test_missing_required_database_options_raise(self):
        env_keys = {"NAME": "DB_NAME", "USER": "DB_USER", "PASSWORD": "DB_PASSWORD"}

        for option in ("NAME", "USER", "PASSWORD"):
            with self.subTest(option=option):
                # 置为空字符串而非删除键：os.environ.get(key, default) 在键存在
                # 但值为空时返回 ""，从而触发缺失校验；若删除键，NAME/USER 会
                # 回退到非空代码默认值（backend/root）而无法触发。
                env = _environment(**{env_keys[option]: ""})
                with self.assertRaisesRegex(
                    ImproperlyConfigured,
                    "Configure DB_NAME, DB_USER and DB_PASSWORD",
                ):
                    _load_settings(env)

    def test_invalid_connection_max_age_raises_value_error(self):
        with self.assertRaises(ValueError):
            _load_settings(_environment(DB_CONN_MAX_AGE="not-a-number"))

    def test_static_django_configuration_is_consistent(self):
        module, _ = _load_settings()

        self.assertEqual(
            module.INSTALLED_APPS,
            [
                "django.contrib.admin",
                "django.contrib.auth",
                "django.contrib.contenttypes",
                "django.contrib.sessions",
                "django.contrib.messages",
                "django.contrib.staticfiles",
                "backend_api",
            ],
        )
        self.assertEqual(
            module.MIDDLEWARE,
            [
                "backend_api.middleware.CorsMiddleware",
                "django.middleware.security.SecurityMiddleware",
                "django.contrib.sessions.middleware.SessionMiddleware",
                "django.middleware.common.CommonMiddleware",
                "django.middleware.csrf.CsrfViewMiddleware",
                "django.contrib.auth.middleware.AuthenticationMiddleware",
                "django.contrib.messages.middleware.MessageMiddleware",
                "django.middleware.clickjacking.XFrameOptionsMiddleware",
            ],
        )
        self.assertEqual(module.ROOT_URLCONF, "config.urls")
        self.assertEqual(module.WSGI_APPLICATION, "config.wsgi.application")
        self.assertEqual(module.ASGI_APPLICATION, "config.asgi.application")
        self.assertEqual(module.TEMPLATES[0]["BACKEND"],
                         "django.template.backends.django.DjangoTemplates")
        self.assertEqual(module.TEMPLATES[0]["DIRS"], [])
        self.assertIs(module.TEMPLATES[0]["APP_DIRS"], True)
        self.assertEqual(
            module.TEMPLATES[0]["OPTIONS"]["context_processors"],
            [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        )
        self.assertEqual(module.AUTH_USER_MODEL, "backend_api.Account")
        self.assertEqual(
            [validator["NAME"] for validator in module.AUTH_PASSWORD_VALIDATORS],
            [
                "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
                "django.contrib.auth.password_validation.MinimumLengthValidator",
                "django.contrib.auth.password_validation.CommonPasswordValidator",
                "django.contrib.auth.password_validation.NumericPasswordValidator",
            ],
        )
        self.assertEqual(module.LANGUAGE_CODE, "zh-hans")
        self.assertEqual(module.TIME_ZONE, "Asia/Shanghai")
        self.assertIs(module.USE_I18N, True)
        self.assertIs(module.USE_TZ, True)
        self.assertEqual(module.STATIC_URL, "static/")
        self.assertEqual(module.DEFAULT_AUTO_FIELD, "django.db.models.BigAutoField")
        self.assertIs(module.APPEND_SLASH, False)


if __name__ == "__main__":
    unittest.main()
