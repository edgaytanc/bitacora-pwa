from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import ClientViewSet, OrganizationTechnicianViewSet, ServiceLogViewSet

router = DefaultRouter()
router.register(r"clients", ClientViewSet, basename="client")
router.register(r"service-logs", ServiceLogViewSet, basename="service-log")
router.register(r"technicians", OrganizationTechnicianViewSet, basename="technician")

urlpatterns = [
    path("", include(router.urls)),
]
