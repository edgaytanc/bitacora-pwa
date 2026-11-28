from django.urls import path

from .views import ServiceLogNotifyView, ServiceLogPDFView

urlpatterns = [
    path("service-logs/<uuid:pk>/pdf/", ServiceLogPDFView.as_view(), name="service-log-pdf"),
    path("service-logs/<uuid:pk>/notify/", ServiceLogNotifyView.as_view(), name="service-log-notify"),
]
