import os


os.environ.setdefault("DB_NAME", "grant_test")
os.environ.setdefault("DB_USER", "grant_test")
os.environ.setdefault("DB_PASSWORD", "test-only")

from .settings import *


DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}