from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path

from core.auth import LoginView, LogoutView, MeView, RefreshView
from logs.views import OrganizationView


def health_check(request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health_check, name="health-check"),
    # Auth JWT
    path("api/v1/auth/login/", LoginView.as_view(), name="auth-login"),
    path("api/v1/auth/refresh/", RefreshView.as_view(), name="auth-refresh"),
    path("api/v1/auth/logout/", LogoutView.as_view(), name="auth-logout"),
    path("api/v1/auth/me/", MeView.as_view(), name="auth-me"),
    # Alias directo para configuración de organización
    path("api/organization/", OrganizationView.as_view(), name="organization-root-detail"),
    # Apps
    path("api/v1/", include("logs.urls")),
    path("api/v1/reports/", include("reports.urls")),
    path("api/workshop/", include("workshop.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
