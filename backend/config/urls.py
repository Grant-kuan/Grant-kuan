from django.contrib import admin
from django.urls import path, re_path
from django.views.generic import RedirectView

from backend_api import views


urlpatterns = [
    path("", views.root, name="root"),
    path("login", RedirectView.as_view(url="/admin/login/", permanent=False), name="login"),
    path("admin/", admin.site.urls),
    path("api/v1/health", views.health),
    re_path(r"^api/v1/app-version/?$", views.app_version),
    re_path(r"^api/v1/auth/register/?$", views.register),
    re_path(r"^api/v1/auth/login/?$", views.login),
    re_path(r"^api/v1/auth/wechat/login/?$", views.wechat_login),
    re_path(r"^api/v1/admin/overview/?$", views.admin_overview),
    re_path(r"^api/v1/admin/users/?$", views.admin_users),
    re_path(r"^api/v1/admin/users/(?P<user_id>[^/]+)/?$", views.admin_user_item),
    re_path(r"^api/v1/admin/primary/?$", views.admin_primary),
    re_path(r"^api/v1/admin/frontend-users/?$", views.admin_frontend_users),
    re_path(
        r"^api/v1/admin/frontend-users/(?P<user_id>[^/]+)/?$",
        views.admin_frontend_user_item,
    ),
    re_path(
        r"^api/v1/admin/snapshots/(?P<user_id>[^/]+)/?$",
        views.admin_snapshot_item,
    ),
    re_path(r"^api/v1/finance/sync/?$", views.finance_sync),
]
