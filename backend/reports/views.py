from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from logs.models import ServiceLog
from logs.permissions import HasOrganization

from .tasks import process_closed_service_log, render_service_log_pdf


class ServiceLogPDFView(APIView):
    """Genera y descarga/visualiza el PDF de una bitácora perteneciente a la organización del usuario."""

    permission_classes = [IsAuthenticated, HasOrganization]

    def get(self, request, pk):
        service_log = get_object_or_404(
            ServiceLog.objects.select_related(
                "organization", "client", "technician"
            ).prefetch_related("photos"),
            pk=pk,
            organization=request.user.organization,
        )
        pdf_bytes = render_service_log_pdf(
            service_log, base_url=request.build_absolute_uri("/")
        )
        disposition = (
            "attachment"
            if request.query_params.get("download") in ("1", "true", "yes")
            else "inline"
        )
        filename = f"bitacora_{service_log.correlative:04d}.pdf"
        response = HttpResponse(pdf_bytes, content_type="application/pdf")
        response["Content-Disposition"] = f'{disposition}; filename="{filename}"'
        return response


class ServiceLogNotifyView(APIView):
    """Encola el procesamiento asíncrono de cierre (PDF, correo y webhook) vía Celery."""

    permission_classes = [IsAuthenticated, HasOrganization]

    def post(self, request, pk):
        service_log = get_object_or_404(
            ServiceLog,
            pk=pk,
            organization=request.user.organization,
        )
        recipient_email = request.data.get("email") or None
        process_closed_service_log.delay(
            str(service_log.id), recipient_email=recipient_email
        )
        return Response(
            {"detail": "Procesamiento de acta y notificaciones encolado."},
            status=status.HTTP_202_ACCEPTED,
        )
