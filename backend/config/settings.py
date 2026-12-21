import os
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR.parent / ".env")
# 安全默认（fail-closed）：未显式设置 DJANGO_DEBUG 时按生产模式处理，
# 缺少 SECRET_KEY / ALLOWED_HOSTS 会在下方校验中直接拒绝启动。
DEBUG = os.environ.get("DJANGO_DEBUG", "0").lower() in {"1", "true", "yes"}
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured("DJANGO_SECRET_KEY must be configured when DEBUG is disabled.")
    SECRET_KEY = "local-development-key-change-before-deploy"
if not DEBUG and SECRET_KEY.startswith("change-this"):
    raise ImproperlyConfigured("Replace the placeholder DJANGO_SECRET_KEY before deployment.")
ALLOWED_HOSTS = [
    host.strip()
    for host in os.environ.get("DJANGO_ALLOWED_HOSTS", "*" if DEBUG else "").split(",")
    if host.strip()
]
if not ALLOWED_HOSTS:
    raise ImproperlyConfigured("Set DJANGO_ALLOWED_HOSTS when DEBUG is disabled.")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "backend_api",
]

MIDDLEWARE = [
    "backend_api.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

database_options = {
    "NAME": os.environ.get("DB_NAME", "backend").strip(),
    "USER": os.environ.get("DB_USER", "root").strip(),
    # 不在代码中内置任何密码或公网主机：缺失时由下方校验拒绝启动，
    # 本地/生产均通过 .env 注入（本地经 SSH 隧道，HOST=127.0.0.1）。
    "PASSWORD": os.environ.get("DB_PASSWORD", ""),
    "HOST": os.environ.get("DB_HOST", "127.0.0.1").strip(),
    "PORT": os.environ.get("DB_PORT", "3306").strip(),
}
missing_database_options = [
    key for key in ("NAME", "USER", "PASSWORD") if not database_options[key]
]
if missing_database_options:
    raise ImproperlyConfigured(
        "Configure DB_NAME, DB_USER and DB_PASSWORD for the MySQL database."
    )

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.mysql",
        **database_options,
        "CONN_MAX_AGE": int(os.environ.get("DB_CONN_MAX_AGE", "60")),
        "CONN_HEALTH_CHECKS": True,
        "OPTIONS": {"charset": "utf8mb4"},
    }
}

AUTH_USER_MODEL = "backend_api.Account"
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 8},
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]

# 微信小程序登录（jscode2session）。AppID / AppSecret 从环境变量读取，
# 不写入仓库；未配置时微信登录接口返回配置错误，不影响手机号密码登录。
WECHAT_APPID = os.environ.get("WECHAT_APPID", "").strip()
WECHAT_APPSECRET = os.environ.get("WECHAT_APPSECRET", "").strip()

# 登录态有效期（天）：令牌连续多久未活跃即过期。滑动续期——每次有效请求都会
# 把最后活跃时间向后刷新，长期不活跃才掉登录；过期后前端按 401 清除本地凭据。
# 留空或非法值时回退默认 3 天。
try:
    SESSION_TTL_DAYS = int(os.environ.get("SESSION_TTL_DAYS", "3"))
except ValueError:
    SESSION_TTL_DAYS = 3
SESSION_TTL_DAYS = max(SESSION_TTL_DAYS, 1)

# CORS 跨域来源白名单（逗号分隔，协议+域名，不带路径）。
# 仅名单内的来源会被回显跨域头；小程序请求不带 Origin，无需配置此项。
CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get("CORS_ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]

LANGUAGE_CODE = "zh-hans"
TIME_ZONE = "Asia/Shanghai"
USE_I18N = True
USE_TZ = True
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
APPEND_SLASH = False

# 传输安全：生产（DEBUG=0）强制 HTTPS、下发安全 Cookie 与 HSTS；开发模式关闭。
# 前提：部署在反向代理之后，且代理转发 X-Forwarded-Proto 头（见 SECURE_PROXY_SSL_HEADER）。
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SECURE_SSL_REDIRECT = not DEBUG
SECURE_HSTS_SECONDS = 31536000 if not DEBUG else 0
SECURE_HSTS_INCLUDE_SUBDOMAINS = not DEBUG
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
