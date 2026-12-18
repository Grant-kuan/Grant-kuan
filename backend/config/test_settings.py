import os

# 测试环境不依赖项目根目录的 .env：在导入 settings 之前提供合法的开发态默认值，
# 避免生产安全默认（DEBUG=0 且缺少 SECRET_KEY / ALLOWED_HOSTS 即拒绝启动）
# 导致测试运行器在没有 .env 的环境（CI、新克隆）中无法初始化。
# setdefault 不会覆盖外部显式注入的环境变量。
os.environ.setdefault("DJANGO_DEBUG", "1")
os.environ.setdefault("DJANGO_SECRET_KEY", "unit-test-secret-key")
os.environ.setdefault("DJANGO_ALLOWED_HOSTS", "*")
os.environ.setdefault("FRONTEND_URL", "http://testserver:5173")
os.environ.setdefault("CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
os.environ.setdefault("DB_NAME", "grant_test")
os.environ.setdefault("DB_USER", "grant_test")
os.environ.setdefault("DB_PASSWORD", "test-only")

from .settings import *  # noqa: E402,F401


DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}
