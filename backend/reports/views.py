import csv
from datetime import datetime, time, timedelta
import io
import uuid
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.db.models import Count, Max, Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from logs.models import Client, ServiceLog, User
from logs.permissions import (
    HasOrganization,
    IsAdminOrOwnerTechnician,
    IsOrganizationAdmin,
    is_org_admin,
)

from .tasks import (
    process_closed_service_log,
    render_executive_report_pdf,
    render_service_log_pdf,
)


def _scoped_service_log_queryset(user):
    """Filtra bitácoras por organización y, si es TECHNICIAN, únicamente por sus propias bitácoras."""
    qs = ServiceLog.objects.filter(organization=user.organization)
    if not is_org_admin(user):
        qs = qs.filter(technician=user)
    return qs


def _parse_optional_uuid(raw_value: str | None) -> uuid.UUID | None:
    if not raw_value:
        return None
    try:
        return uuid.UUID(str(raw_value))
    except (ValueError, TypeError):
        return None


def _resolve_report_timezone(raw_tz: str | None):
    tz_name = (raw_tz or "").strip()
    if tz_name:
        try:
            return ZoneInfo(tz_name)
        except (ZoneInfoNotFoundError, ValueError):
            pass
    return timezone.get_current_timezone()


def _format_local_dt(dt, tz=None) -> str:
    if not dt:
        return "—"
    return timezone.localtime(dt, tz).strftime("%d/%m/%Y %H:%M")


_CSV_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _sanitize_csv_cell(value) -> str:
    """Neutraliza CSV Injection anteponiendo comilla simple a prefijos de fórmula."""
    if value is None:
        return ""
    text = str(value)
    if text and text.startswith(_CSV_FORMULA_PREFIXES):
        return f"'{text}"
    return text


def _build_executive_report_payload(
    organization, qs, applied_filters: dict, report_tz=None
) -> dict:
    closed_q = Q(status__in=[ServiceLog.Status.SIGNED, ServiceLog.Status.CLOSED])
    open_q = Q(status__in=[ServiceLog.Status.DRAFT, ServiceLog.Status.SYNCED])

    totals = qs.aggregate(
        total_logs=Count("id"),
        closed_or_signed=Count("id", filter=closed_q),
        open_or_pending=Count("id", filter=open_q),
        signed_count=Count("id", filter=Q(status=ServiceLog.Status.SIGNED)),
        closed_count=Count("id", filter=Q(status=ServiceLog.Status.CLOSED)),
        draft_count=Count("id", filter=Q(status=ServiceLog.Status.DRAFT)),
        synced_count=Count("id", filter=Q(status=ServiceLog.Status.SYNCED)),
        clients_served_count=Count("client_id", distinct=True),
        technicians_active_count=Count("technician_id", distinct=True),
    )

    total_logs = totals["total_logs"] or 0
    closed_or_signed = totals["closed_or_signed"] or 0
    completion_rate = (
        round((closed_or_signed / total_logs) * 100, 1) if total_logs > 0 else 0.0
    )

    active_clients_count = Client.objects.filter(
        organization=organization, is_active=True
    ).count()

    # Desglose por técnico
    tech_rows = (
        qs.values(
            "technician_id",
            "technician__username",
            "technician__first_name",
            "technician__last_name",
        )
        .annotate(
            total_logs=Count("id"),
            closed_or_signed=Count("id", filter=closed_q),
            open_or_pending=Count("id", filter=open_q),
            last_activity=Max("started_at"),
        )
        .order_by("-total_logs", "technician__first_name", "technician__username")
    )

    by_technician = []
    for row in tech_rows:
        full_name = (
            f"{row['technician__first_name'] or ''} {row['technician__last_name'] or ''}".strip()
            or row["technician__username"]
        )
        t_total = row["total_logs"] or 0
        t_closed = row["closed_or_signed"] or 0
        last_act = row["last_activity"]
        by_technician.append(
            {
                "technician_id": str(row["technician_id"]),
                "username": row["technician__username"],
                "technician_name": full_name,
                "total_logs": t_total,
                "closed_or_signed": t_closed,
                "open_or_pending": row["open_or_pending"] or 0,
                "completion_rate": (
                    round((t_closed / t_total) * 100, 1) if t_total > 0 else 0.0
                ),
                "last_activity": last_act.isoformat() if last_act else None,
                "last_activity_display": _format_local_dt(last_act, report_tz),
            }
        )

    # Desglose por cliente
    client_rows = (
        qs.values("client_id", "client__name", "client__is_active")
        .annotate(
            total_logs=Count("id"),
            closed_or_signed=Count("id", filter=closed_q),
            open_or_pending=Count("id", filter=open_q),
            last_activity=Max("started_at"),
        )
        .order_by("-total_logs", "client__name")
    )

    by_client = []
    for row in client_rows:
        last_act = row["last_activity"]
        by_client.append(
            {
                "client_id": str(row["client_id"]),
                "client_name": row["client__name"],
                "is_active": bool(row["client__is_active"]),
                "total_logs": row["total_logs"] or 0,
                "closed_or_signed": row["closed_or_signed"] or 0,
                "open_or_pending": row["open_or_pending"] or 0,
                "last_activity": last_act.isoformat() if last_act else None,
                "last_activity_display": _format_local_dt(last_act, report_tz),
            }
        )

    # Desglose por tipo de servicio (siempre incluye los 4 tipos oficiales)
    service_type_map = {
        row["service_type"]: row
        for row in qs.values("service_type").annotate(
            count=Count("id"),
            closed_or_signed=Count("id", filter=closed_q),
            open_or_pending=Count("id", filter=open_q),
        )
    }
    by_service_type = []
    for value, label in ServiceLog.ServiceType.choices:
        stats = service_type_map.get(value, {})
        count = stats.get("count", 0)
        by_service_type.append(
            {
                "service_type": value,
                "label": str(label),
                "count": count,
                "closed_or_signed": stats.get("closed_or_signed", 0),
                "open_or_pending": stats.get("open_or_pending", 0),
                "percentage": (
                    round((count / total_logs) * 100, 1) if total_logs > 0 else 0.0
                ),
            }
        )

    # Desglose por estado
    status_map = {
        row["status"]: row["count"]
        for row in qs.values("status").annotate(count=Count("id"))
    }
    by_status = []
    for value, label in ServiceLog.Status.choices:
        count = status_map.get(value, 0)
        by_status.append(
            {
                "status": value,
                "label": str(label),
                "count": count,
                "percentage": (
                    round((count / total_logs) * 100, 1) if total_logs > 0 else 0.0
                ),
            }
        )

    return {
        "organization": {
            "id": str(organization.id),
            "name": organization.name,
            "tax_id": organization.tax_id,
        },
        "generated_at": timezone.now().isoformat(),
        "filters": applied_filters,
        "summary": {
            "total_logs": total_logs,
            "closed_or_signed": closed_or_signed,
            "open_or_pending": totals["open_or_pending"] or 0,
            "signed_count": totals["signed_count"] or 0,
            "closed_count": totals["closed_count"] or 0,
            "draft_count": totals["draft_count"] or 0,
            "synced_count": totals["synced_count"] or 0,
            "completion_rate": completion_rate,
            "active_clients_count": active_clients_count,
            "clients_served_count": totals["clients_served_count"] or 0,
            "technicians_active_count": totals["technicians_active_count"] or 0,
        },
        "by_technician": by_technician,
        "by_client": by_client,
        "by_service_type": by_service_type,
        "by_status": by_status,
    }


def _build_filters_summary_text(applied_filters: dict, organization=None) -> str:
    parts = []
    status_labels = {val: str(lbl) for val, lbl in ServiceLog.Status.choices}
    service_type_labels = {val: str(lbl) for val, lbl in ServiceLog.ServiceType.choices}

    if applied_filters.get("date_from"):
        parts.append(f"Desde: {applied_filters['date_from']}")
    if applied_filters.get("date_to"):
        parts.append(f"Hasta: {applied_filters['date_to']}")
    if applied_filters.get("status"):
        raw_status = applied_filters["status"]
        parts.append(f"Estado: {status_labels.get(raw_status, raw_status)}")
    if applied_filters.get("service_type"):
        raw_type = applied_filters["service_type"]
        parts.append(f"Servicio: {service_type_labels.get(raw_type, raw_type)}")
    if applied_filters.get("technician"):
        tech_label = "Técnico específico"
        if organization is not None:
            tech = (
                User.objects.filter(
                    organization=organization, pk=applied_filters["technician"]
                )
                .only("first_name", "last_name", "username")
                .first()
            )
            if tech is not None:
                tech_label = tech.get_full_name() or tech.username
        parts.append(f"Técnico: {tech_label}")
    if applied_filters.get("client"):
        client_label = "Cliente específico"
        if organization is not None:
            client = (
                Client.objects.filter(
                    organization=organization, pk=applied_filters["client"]
                )
                .only("name")
                .first()
            )
            if client is not None:
                client_label = client.name
        parts.append(f"Cliente: {client_label}")
    return " · ".join(parts) if parts else "Todas las bitácoras de servicio en sitio"


class ServiceLogPDFView(APIView):
    """Genera y descarga/visualiza el PDF de una bitácora respetando organización y rol/propiedad."""

    permission_classes = [IsAuthenticated, HasOrganization, IsAdminOrOwnerTechnician]

    def get(self, request, pk):
        service_log = get_object_or_404(
            _scoped_service_log_queryset(request.user)
            .select_related("organization", "client", "technician")
            .prefetch_related("photos"),
            pk=pk,
        )
        pdf_bytes = render_service_log_pdf(
            service_log, base_url=request.build_absolute_uri("/")
        )
        disposition = (
            "attachment"
            if request.query_params.get("download") in ("1", "true", "yes")
            else "inline"
        )
        filename = f"trazix_acta_{service_log.correlative:04d}.pdf"
        response = HttpResponse(pdf_bytes, content_type="application/pdf")
        response["Content-Disposition"] = f'{disposition}; filename="{filename}"'
        return response


class ServiceLogNotifyView(APIView):
    """Encola el procesamiento asíncrono de cierre (PDF, correo y webhook) vía Celery."""

    permission_classes = [IsAuthenticated, HasOrganization, IsAdminOrOwnerTechnician]

    def post(self, request, pk):
        service_log = get_object_or_404(
            _scoped_service_log_queryset(request.user),
            pk=pk,
        )
        recipient_email = request.data.get("email") or None
        process_closed_service_log.delay(
            str(service_log.id), recipient_email=recipient_email
        )
        return Response(
            {"detail": "Procesamiento de acta y notificaciones encolado."},
            status=status.HTTP_202_ACCEPTED,
        )


class ExecutiveReportView(APIView):
    """
    GET /api/v1/reports/executive/
    Reporte ejecutivo exclusivo para rol ADMIN filtrado por organización.
    Soporta filtros: date_from, date_to, technician, client, status, service_type.
    Soporta exportación: ?export=json (default) | csv | pdf.
    """

    permission_classes = [IsAuthenticated, HasOrganization, IsOrganizationAdmin]

    def get(self, request):
        organization = request.user.organization
        qs = ServiceLog.objects.filter(organization=organization).select_related(
            "client", "technician", "organization"
        )

        report_tz = _resolve_report_timezone(request.query_params.get("tz"))
        date_from_raw = (request.query_params.get("date_from") or "").strip()
        date_to_raw = (request.query_params.get("date_to") or "").strip()

        def _safe_parse_date(raw: str):
            if not raw:
                return None
            try:
                return parse_date(raw)
            except ValueError:
                return None

        date_from = _safe_parse_date(date_from_raw)
        date_to = _safe_parse_date(date_to_raw)

        validation_errors: dict[str, list[str]] = {}
        if date_from_raw and date_from is None:
            validation_errors["date_from"] = [
                "Formato de fecha inválido. Usa YYYY-MM-DD."
            ]
        if date_to_raw and date_to is None:
            validation_errors["date_to"] = [
                "Formato de fecha inválido. Usa YYYY-MM-DD."
            ]
        if date_from and date_to and date_from > date_to:
            validation_errors["date_range"] = [
                "La fecha 'date_from' no puede ser posterior a 'date_to'."
            ]

        export_format = (
            request.query_params.get("export") or "json"
        ).strip().lower()
        if export_format not in ("json", "csv", "pdf"):
            validation_errors["export"] = [
                "Formato de exportación inválido. Valores permitidos: json, csv, pdf."
            ]

        if validation_errors:
            return Response(validation_errors, status=status.HTTP_400_BAD_REQUEST)

        # Rango datetime timezone-aware sargable para aprovechar índice ["organization", "-started_at"] (MED-15)
        if date_from:
            start_dt = datetime.combine(date_from, time.min, tzinfo=report_tz)
            qs = qs.filter(started_at__gte=start_dt)
        if date_to:
            next_day_dt = datetime.combine(
                date_to + timedelta(days=1), time.min, tzinfo=report_tz
            )
            qs = qs.filter(started_at__lt=next_day_dt)

        technician_uuid = _parse_optional_uuid(request.query_params.get("technician"))
        if technician_uuid:
            qs = qs.filter(technician_id=technician_uuid)

        client_uuid = _parse_optional_uuid(request.query_params.get("client"))
        if client_uuid:
            qs = qs.filter(client_id=client_uuid)

        status_param = (request.query_params.get("status") or "").strip().upper()
        if status_param and status_param in ServiceLog.Status.values:
            qs = qs.filter(status=status_param)
        else:
            status_param = ""

        service_type_param = (
            (request.query_params.get("service_type") or "").strip().upper()
        )
        if service_type_param and service_type_param in ServiceLog.ServiceType.values:
            qs = qs.filter(service_type=service_type_param)
        else:
            service_type_param = ""

        applied_filters = {
            "date_from": date_from.isoformat() if date_from else None,
            "date_to": date_to.isoformat() if date_to else None,
            "technician": str(technician_uuid) if technician_uuid else None,
            "client": str(client_uuid) if client_uuid else None,
            "status": status_param or None,
            "service_type": service_type_param or None,
        }

        report_data = _build_executive_report_payload(
            organization, qs, applied_filters, report_tz=report_tz
        )
        today_stamp = timezone.localtime(timezone.now(), report_tz).strftime("%Y%m%d")

        if export_format == "csv":
            buffer = io.StringIO()
            # BOM UTF-8 para compatibilidad directa con Excel
            buffer.write("\ufeff")
            writer = csv.writer(buffer)
            writer.writerow(
                [
                    "Folio",
                    "Fecha Inicio",
                    "Fecha Fin",
                    "Cliente",
                    "Técnico",
                    "Tipo de Servicio",
                    "Estado",
                    "Firmado Por",
                    "Hallazgos",
                    "Trabajo Realizado",
                ]
            )
            for log in qs.order_by("-started_at", "-correlative"):
                tech_name = log.technician.get_full_name() or log.technician.username
                writer.writerow(
                    [
                        f"#{log.correlative:04d}",
                        _format_local_dt(log.started_at, report_tz),
                        _format_local_dt(log.finished_at, report_tz),
                        _sanitize_csv_cell(log.client.name),
                        _sanitize_csv_cell(tech_name),
                        _sanitize_csv_cell(log.get_service_type_display()),
                        _sanitize_csv_cell(log.get_status_display()),
                        _sanitize_csv_cell(log.signed_by_name or ""),
                        _sanitize_csv_cell(log.findings),
                        _sanitize_csv_cell(log.work_done),
                    ]
                )

            response = HttpResponse(
                buffer.getvalue(), content_type="text/csv; charset=utf-8"
            )
            response["Content-Disposition"] = (
                f'attachment; filename="trazix_reporte_ejecutivo_{today_stamp}.csv"'
            )
            return response

        if export_format == "pdf":
            logs_list = list(qs.order_by("-started_at", "-correlative")[:200])
            filters_summary = _build_filters_summary_text(applied_filters, organization)
            pdf_bytes = render_executive_report_pdf(
                organization=organization,
                report_data=report_data,
                logs=logs_list,
                filters_summary=filters_summary,
                base_url=request.build_absolute_uri("/"),
            )
            response = HttpResponse(pdf_bytes, content_type="application/pdf")
            response["Content-Disposition"] = (
                f'attachment; filename="trazix_reporte_ejecutivo_{today_stamp}.pdf"'
            )
            return response

        return Response(report_data, status=status.HTTP_200_OK)
