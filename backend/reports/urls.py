from django.urls import path

from .views import ExecutiveReportView, ServiceLogNotifyView, ServiceLogPDFView

urlpatterns = [
    path("executive/", ExecutiveReportView.as_view(), name="executive-report"),
    path("service-logs/<uuid:pk>/pdf/", ServiceLogPDFView.as_view(), name="service-log-pdf"),
    path("service-logs/<uuid:pk>/notify/", ServiceLogNotifyView.as_view(), name="service-log-notify"),
]
