from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    ClientViewSet,
    OrganizationTechnicianViewSet,
    OrganizationUserManagementViewSet,
    OrganizationView,
    ServiceAssignmentViewSet,
    ServiceLogViewSet,
)

router = DefaultRouter()
router.register(r"clients", ClientViewSet, basename="client")
router.register(r"service-logs", ServiceLogViewSet, basename="service-log")
router.register(r"technicians", OrganizationTechnicianViewSet, basename="technician")
router.register(r"users", OrganizationUserManagementViewSet, basename="user")
router.register(r"assignments", ServiceAssignmentViewSet, basename="assignment")

urlpatterns = [
    path("organization/", OrganizationView.as_view(), name="organization-detail"),
    path("", include(router.urls)),
]
