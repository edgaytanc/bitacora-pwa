import csv
from datetime import datetime, time, timedelta
from decimal import Decimal, ROUND_HALF_UP
import io
import uuid
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.db.models import Count, Max, Q, Sum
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
from workshop.models import WorkshopOrder

from .tasks import (
    process_closed_service_log,
    render_executive_report_pdf,
    render_service_log_pdf,
)


REPORT_CHANNEL_LABELS = {
    "ALL": "Todos (Sitio + Taller)",
    "FIELD": "Servicio en Sitio",
    "WORKSHOP": "Taller Interno",
}

WORKSHOP_OPEN_STATUSES = [
    WorkshopOrder.Status.NEW,
    WorkshopOrder.Status.IN_PROGRESS,
    WorkshopOrder.Status.PENDING_APPROVAL,
    WorkshopOrder.Status.READY_FOR_DELIVERY,
]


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


def _quantize_amount(value) -> Decimal:
    return Decimal(value or Decimal("0.00")).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )


def _format_amount(value) -> str:
    return f"{_quantize_amount(value):.2f}"


def _latest_dt(dt_a, dt_b):
    if dt_a and dt_b:
        return dt_a if dt_a >= dt_b else dt_b
    return dt_a or dt_b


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
    organization, logs_qs, workshop_qs, applied_filters: dict, report_tz=None
) -> dict:
    closed_q = Q(status__in=[ServiceLog.Status.SIGNED, ServiceLog.Status.CLOSED])
    open_q = Q(status__in=[ServiceLog.Status.DRAFT, ServiceLog.Status.SYNCED])

    field_totals = logs_qs.aggregate(
        total_logs=Count("id"),
        closed_or_signed=Count("id", filter=closed_q),
        open_or_pending=Count("id", filter=open_q),
        signed_count=Count("id", filter=Q(status=ServiceLog.Status.SIGNED)),
        closed_count=Count("id", filter=Q(status=ServiceLog.Status.CLOSED)),
        draft_count=Count("id", filter=Q(status=ServiceLog.Status.DRAFT)),
        synced_count=Count("id", filter=Q(status=ServiceLog.Status.SYNCED)),
    )

    workshop_delivered_q = Q(status=WorkshopOrder.Status.DELIVERED)
    workshop_open_q = Q(status__in=WORKSHOP_OPEN_STATUSES)
    workshop_totals = workshop_qs.aggregate(
        workshop_orders_count=Count("id"),
        workshop_delivered_count=Count("id", filter=workshop_delivered_q),
        workshop_open_count=Count("id", filter=workshop_open_q),
        workshop_urgent_count=Count("id", filter=Q(is_urgent=True)),
        workshop_total_amount=Sum("total_amount"),
        workshop_delivered_amount=Sum("total_amount", filter=workshop_delivered_q),
    )

    field_logs_count = field_totals["total_logs"] or 0
    closed_or_signed = field_totals["closed_or_signed"] or 0
    open_or_pending = field_totals["open_or_pending"] or 0

    workshop_orders_count = workshop_totals["workshop_orders_count"] or 0
    workshop_delivered_count = workshop_totals["workshop_delivered_count"] or 0
    workshop_open_count = workshop_totals["workshop_open_count"] or 0
    workshop_urgent_count = workshop_totals["workshop_urgent_count"] or 0
    workshop_total_amount = _quantize_amount(workshop_totals["workshop_total_amount"])
    workshop_delivered_amount = _quantize_amount(
        workshop_totals["workshop_delivered_amount"]
    )

    total_services = field_logs_count + workshop_orders_count
    completed_services = closed_or_signed + workshop_delivered_count
    completion_rate = (
        round((completed_services / total_services) * 100, 1)
        if total_services > 0
        else 0.0
    )

    active_clients_count = Client.objects.filter(
        organization=organization, is_active=True
    ).count()

    # Desglose unificado por técnico (Campo + Taller)
    tech_map: dict[str, dict] = {}

    field_tech_rows = logs_qs.values(
        "technician_id",
        "technician__username",
        "technician__first_name",
        "technician__last_name",
    ).annotate(
        field_count=Count("id"),
        closed_or_signed=Count("id", filter=closed_q),
        open_or_pending=Count("id", filter=open_q),
        last_activity=Max("started_at"),
    )

    for row in field_tech_rows:
        tech_id = str(row["technician_id"])
        full_name = (
            f"{row['technician__first_name'] or ''} {row['technician__last_name'] or ''}".strip()
            or row["technician__username"]
        )
        tech_map[tech_id] = {
            "technician_id": tech_id,
            "username": row["technician__username"],
            "technician_name": full_name,
            "field_count": row["field_count"] or 0,
            "closed_or_signed": row["closed_or_signed"] or 0,
            "open_or_pending": row["open_or_pending"] or 0,
            "workshop_count": 0,
            "workshop_delivered_count": 0,
            "_last_dt": row["last_activity"],
        }

    workshop_tech_rows = (
        workshop_qs.filter(assigned_technician__isnull=False)
        .values(
            "assigned_technician_id",
            "assigned_technician__username",
            "assigned_technician__first_name",
            "assigned_technician__last_name",
        )
        .annotate(
            workshop_count=Count("id"),
            workshop_delivered_count=Count("id", filter=workshop_delivered_q),
            last_activity=Max("created_at"),
        )
    )

    for row in workshop_tech_rows:
        tech_id = str(row["assigned_technician_id"])
        full_name = (
            f"{row['assigned_technician__first_name'] or ''} {row['assigned_technician__last_name'] or ''}".strip()
            or row["assigned_technician__username"]
        )
        entry = tech_map.get(tech_id)
        if entry is None:
            entry = {
                "technician_id": tech_id,
                "username": row["assigned_technician__username"],
                "technician_name": full_name,
                "field_count": 0,
                "closed_or_signed": 0,
                "open_or_pending": 0,
                "workshop_count": 0,
                "workshop_delivered_count": 0,
                "_last_dt": None,
            }
            tech_map[tech_id] = entry
        entry["workshop_count"] = row["workshop_count"] or 0
        entry["workshop_delivered_count"] = row["workshop_delivered_count"] or 0
        entry["_last_dt"] = _latest_dt(entry["_last_dt"], row["last_activity"])

    by_technician = []
    for entry in tech_map.values():
        field_count = entry["field_count"]
        workshop_count = entry["workshop_count"]
        total_count = field_count + workshop_count
        completed = entry["closed_or_signed"] + entry["workshop_delivered_count"]
        last_dt = entry["_last_dt"]
        last_iso = last_dt.isoformat() if last_dt else None
        by_technician.append(
            {
                "technician_id": entry["technician_id"],
                "username": entry["username"],
                "technician_name": entry["technician_name"],
                "total_count": total_count,
                "field_count": field_count,
                "workshop_count": workshop_count,
                "workshop_delivered_count": entry["workshop_delivered_count"],
                # Claves retrocompatibles
                "total_logs": field_count,
                "closed_or_signed": entry["closed_or_signed"],
                "open_or_pending": entry["open_or_pending"],
                "completion_rate": (
                    round((completed / total_count) * 100, 1)
                    if total_count > 0
                    else 0.0
                ),
                "last_service_at": last_iso,
                "last_activity": last_iso,
                "last_activity_display": _format_local_dt(last_dt, report_tz),
            }
        )

    by_technician.sort(
        key=lambda r: (-r["total_count"], r["technician_name"].lower(), r["username"].lower())
    )

    # Desglose unificado por cliente (Campo + Taller)
    client_map: dict[str, dict] = {}

    field_client_rows = logs_qs.values(
        "client_id", "client__name", "client__is_active"
    ).annotate(
        field_count=Count("id"),
        closed_or_signed=Count("id", filter=closed_q),
        open_or_pending=Count("id", filter=open_q),
        last_activity=Max("started_at"),
    )

    for row in field_client_rows:
        client_id = str(row["client_id"])
        client_map[client_id] = {
            "client_id": client_id,
            "client_name": row["client__name"],
            "is_active": bool(row["client__is_active"]),
            "field_count": row["field_count"] or 0,
            "closed_or_signed": row["closed_or_signed"] or 0,
            "open_or_pending": row["open_or_pending"] or 0,
            "workshop_count": 0,
            "workshop_delivered_count": 0,
            "workshop_amount": Decimal("0.00"),
            "_last_dt": row["last_activity"],
        }

    workshop_client_rows = workshop_qs.values(
        "client_id", "client__name", "client__is_active"
    ).annotate(
        workshop_count=Count("id"),
        workshop_delivered_count=Count("id", filter=workshop_delivered_q),
        workshop_amount=Sum("total_amount"),
        last_activity=Max("created_at"),
    )

    for row in workshop_client_rows:
        client_id = str(row["client_id"])
        entry = client_map.get(client_id)
        if entry is None:
            entry = {
                "client_id": client_id,
                "client_name": row["client__name"],
                "is_active": bool(row["client__is_active"]),
                "field_count": 0,
                "closed_or_signed": 0,
                "open_or_pending": 0,
                "workshop_count": 0,
                "workshop_delivered_count": 0,
                "workshop_amount": Decimal("0.00"),
                "_last_dt": None,
            }
            client_map[client_id] = entry
        entry["workshop_count"] = row["workshop_count"] or 0
        entry["workshop_delivered_count"] = row["workshop_delivered_count"] or 0
        entry["workshop_amount"] = _quantize_amount(row["workshop_amount"])
        entry["_last_dt"] = _latest_dt(entry["_last_dt"], row["last_activity"])

    by_client = []
    for entry in client_map.values():
        field_count = entry["field_count"]
        workshop_count = entry["workshop_count"]
        total_count = field_count + workshop_count
        last_dt = entry["_last_dt"]
        last_iso = last_dt.isoformat() if last_dt else None
        by_client.append(
            {
                "client_id": entry["client_id"],
                "client_name": entry["client_name"],
                "is_active": entry["is_active"],
                "total_count": total_count,
                "field_count": field_count,
                "workshop_count": workshop_count,
                "workshop_delivered_count": entry["workshop_delivered_count"],
                "workshop_amount": f"{entry['workshop_amount']:.2f}",
                "last_service_at": last_iso,
                # Claves retrocompatibles
                "total_logs": field_count,
                "closed_or_signed": entry["closed_or_signed"],
                "open_or_pending": entry["open_or_pending"],
                "last_activity": last_iso,
                "last_activity_display": _format_local_dt(last_dt, report_tz),
            }
        )

    by_client.sort(key=lambda r: (-r["total_count"], r["client_name"].lower()))

    # Desglose por tipo de servicio (Servicio en Sitio: siempre incluye los 4 tipos oficiales)
    service_type_map = {
        row["service_type"]: row
        for row in logs_qs.values("service_type").annotate(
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
                    round((count / field_logs_count) * 100, 1)
                    if field_logs_count > 0
                    else 0.0
                ),
            }
        )

    # Desglose por estado (Servicio en Sitio)
    status_map = {
        row["status"]: row["count"]
        for row in logs_qs.values("status").annotate(count=Count("id"))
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
                    round((count / field_logs_count) * 100, 1)
                    if field_logs_count > 0
                    else 0.0
                ),
            }
        )

    # Desglose por estado de Taller Interno (siempre incluye los 6 estados oficiales)
    workshop_status_map = {
        row["status"]: row
        for row in workshop_qs.values("status").annotate(
            count=Count("id"),
            amount=Sum("total_amount"),
        )
    }
    by_workshop_status = []
    for value, label in WorkshopOrder.Status.choices:
        stats = workshop_status_map.get(value, {})
        count = stats.get("count", 0)
        by_workshop_status.append(
            {
                "status": value,
                "label": str(label),
                "count": count,
                "amount": _format_amount(stats.get("amount")),
                "percentage": (
                    round((count / workshop_orders_count) * 100, 1)
                    if workshop_orders_count > 0
                    else 0.0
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
            # Claves retrocompatibles
            "total_logs": field_logs_count,
            "closed_or_signed": closed_or_signed,
            "open_or_pending": open_or_pending,
            "signed_count": field_totals["signed_count"] or 0,
            "closed_count": field_totals["closed_count"] or 0,
            "draft_count": field_totals["draft_count"] or 0,
            "synced_count": field_totals["synced_count"] or 0,
            "completion_rate": completion_rate,
            "active_clients_count": active_clients_count,
            "clients_served_count": len(by_client),
            "technicians_active_count": len(by_technician),
            # Claves unificadas de Fase 10 (Campo + Taller)
            "total_services": total_services,
            "field_logs_count": field_logs_count,
            "workshop_orders_count": workshop_orders_count,
            "workshop_delivered_count": workshop_delivered_count,
            "workshop_open_count": workshop_open_count,
            "workshop_urgent_count": workshop_urgent_count,
            "workshop_total_amount": f"{workshop_total_amount:.2f}",
            "workshop_delivered_amount": f"{workshop_delivered_amount:.2f}",
        },
        "by_technician": by_technician,
        "by_client": by_client,
        "by_service_type": by_service_type,
        "by_status": by_status,
        "by_workshop_status": by_workshop_status,
    }


def _build_unified_detail_records(logs_qs, workshop_qs, report_tz=None, limit: int | None = None) -> list[dict]:
    """Construye registros unificados de Campo + Taller ordenados del más reciente al más antiguo."""
    ordered_logs = logs_qs.order_by("-started_at", "-correlative")
    ordered_orders = workshop_qs.order_by("-created_at", "-sequence_number")
    if limit is not None:
        ordered_logs = ordered_logs[:limit]
        ordered_orders = ordered_orders[:limit]

    items: list[dict] = []

    for log in ordered_logs:
        tech_name = log.technician.get_full_name() or log.technician.username
        is_done = log.status in (ServiceLog.Status.SIGNED, ServiceLog.Status.CLOSED)
        items.append(
            {
                "_sort_dt": log.started_at,
                "_sort_seq": log.correlative,
                "channel": "FIELD",
                "channel_label": "En sitio",
                "folio": f"#{log.correlative:04d}",
                "started_display": _format_local_dt(log.started_at, report_tz),
                "finished_display": _format_local_dt(log.finished_at, report_tz),
                "client_name": log.client.name,
                "technician_name": tech_name,
                "detail": log.get_service_type_display(),
                "status": log.status,
                "status_label": log.get_status_display(),
                "badge_class": "badge-ok" if is_done else "badge-info",
                "amount_raw": "",
                "amount_display": "—",
                "signed_or_delivered": log.signed_by_name or "",
                "findings_or_fault": log.findings,
                "work_or_resolution": log.work_done,
            }
        )

    for order in ordered_orders:
        if order.assigned_technician:
            tech_name = (
                order.assigned_technician.get_full_name()
                or order.assigned_technician.username
            )
        else:
            tech_name = "Sin asignar"

        if order.status in (
            WorkshopOrder.Status.DELIVERED,
            WorkshopOrder.Status.READY_FOR_DELIVERY,
        ):
            badge_class = "badge-ok"
        elif order.status in (
            WorkshopOrder.Status.PENDING_APPROVAL,
            WorkshopOrder.Status.CANCELLED,
        ):
            badge_class = "badge-warn"
        else:
            badge_class = "badge-info"

        amount_str = _format_amount(order.total_amount)
        items.append(
            {
                "_sort_dt": order.created_at,
                "_sort_seq": order.sequence_number,
                "channel": "WORKSHOP",
                "channel_label": "Taller",
                "folio": f"#{order.order_number}",
                "started_display": _format_local_dt(order.created_at, report_tz),
                "finished_display": _format_local_dt(order.delivered_at, report_tz),
                "client_name": order.client.name,
                "technician_name": tech_name,
                "detail": order.device_model,
                "status": order.status,
                "status_label": order.get_status_display(),
                "badge_class": badge_class,
                "amount_raw": amount_str,
                "amount_display": f"Q {amount_str}",
                "signed_or_delivered": order.delivered_to_name
                or order.intake_signed_by_name
                or "",
                "findings_or_fault": order.reported_fault,
                "work_or_resolution": order.resolution_notes
                or order.technical_diagnosis
                or "",
            }
        )

    items.sort(
        key=lambda row: (row["_sort_dt"], row["_sort_seq"]),
        reverse=True,
    )
    if limit is not None:
        return items[:limit]
    return items


def _build_filters_summary_text(applied_filters: dict, organization=None) -> str:
    parts = []
    status_labels = {val: str(lbl) for val, lbl in ServiceLog.Status.choices}
    status_labels.update({val: str(lbl) for val, lbl in WorkshopOrder.Status.choices})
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

    if parts:
        return " · ".join(parts)

    channel = (applied_filters.get("channel") or "ALL").upper()
    if channel == "FIELD":
        return "Todas las bitácoras de servicio en sitio"
    if channel == "WORKSHOP":
        return "Todas las órdenes de taller interno"
    return "Todos los servicios (En sitio + Taller Interno)"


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
    Unifica Servicio en Sitio (ServiceLog) y Taller Interno (WorkshopOrder).
    Soporta filtros: channel (ALL|FIELD|WORKSHOP), date_from, date_to, technician, client, status, service_type.
    Soporta exportación: ?export=json (default) | csv | pdf.
    """

    permission_classes = [IsAuthenticated, HasOrganization, IsOrganizationAdmin]

    def get(self, request):
        organization = request.user.organization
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

        channel_param = (
            (request.query_params.get("channel") or "ALL").strip().upper()
        )
        if channel_param not in REPORT_CHANNEL_LABELS:
            validation_errors["channel"] = [
                "Canal inválido. Valores permitidos: ALL, FIELD, WORKSHOP."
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

        logs_qs = ServiceLog.objects.filter(organization=organization).select_related(
            "client", "technician", "organization"
        )
        workshop_qs = WorkshopOrder.objects.filter(
            organization=organization
        ).select_related("client", "assigned_technician", "organization")

        if channel_param == "FIELD":
            workshop_qs = workshop_qs.none()
        elif channel_param == "WORKSHOP":
            logs_qs = logs_qs.none()

        # Rango datetime timezone-aware sargable para aprovechar índices compuestos por organización y fecha
        if date_from:
            start_dt = datetime.combine(date_from, time.min, tzinfo=report_tz)
            logs_qs = logs_qs.filter(started_at__gte=start_dt)
            workshop_qs = workshop_qs.filter(created_at__gte=start_dt)
        if date_to:
            next_day_dt = datetime.combine(
                date_to + timedelta(days=1), time.min, tzinfo=report_tz
            )
            logs_qs = logs_qs.filter(started_at__lt=next_day_dt)
            workshop_qs = workshop_qs.filter(created_at__lt=next_day_dt)

        technician_uuid = _parse_optional_uuid(request.query_params.get("technician"))
        if technician_uuid:
            logs_qs = logs_qs.filter(technician_id=technician_uuid)
            workshop_qs = workshop_qs.filter(assigned_technician_id=technician_uuid)

        client_uuid = _parse_optional_uuid(request.query_params.get("client"))
        if client_uuid:
            logs_qs = logs_qs.filter(client_id=client_uuid)
            workshop_qs = workshop_qs.filter(client_id=client_uuid)

        status_param = (request.query_params.get("status") or "").strip().upper()
        if status_param and status_param in ServiceLog.Status.values:
            logs_qs = logs_qs.filter(status=status_param)
            workshop_qs = workshop_qs.none()
        elif status_param and status_param in WorkshopOrder.Status.values:
            workshop_qs = workshop_qs.filter(status=status_param)
            logs_qs = logs_qs.none()
        else:
            status_param = ""

        service_type_param = (
            (request.query_params.get("service_type") or "").strip().upper()
        )
        if service_type_param and service_type_param in ServiceLog.ServiceType.values:
            logs_qs = logs_qs.filter(service_type=service_type_param)
            workshop_qs = workshop_qs.none()
        else:
            service_type_param = ""

        applied_filters = {
            "channel": channel_param,
            "date_from": date_from.isoformat() if date_from else None,
            "date_to": date_to.isoformat() if date_to else None,
            "technician": str(technician_uuid) if technician_uuid else None,
            "client": str(client_uuid) if client_uuid else None,
            "status": status_param or None,
            "service_type": service_type_param or None,
        }

        report_data = _build_executive_report_payload(
            organization,
            logs_qs,
            workshop_qs,
            applied_filters,
            report_tz=report_tz,
        )
        today_stamp = timezone.localtime(timezone.now(), report_tz).strftime("%Y%m%d")

        if export_format == "csv":
            records = _build_unified_detail_records(
                logs_qs, workshop_qs, report_tz=report_tz, limit=None
            )
            buffer = io.StringIO()
            # BOM UTF-8 para compatibilidad directa con Excel
            buffer.write("\ufeff")
            writer = csv.writer(buffer)
            writer.writerow(
                [
                    "Canal",
                    "Folio",
                    "Fecha Inicio",
                    "Fecha Fin",
                    "Cliente",
                    "Técnico",
                    "Tipo de Servicio / Equipo",
                    "Estado",
                    "Monto Taller (Q)",
                    "Firmado / Entregado A",
                    "Hallazgos / Falla Reportada",
                    "Trabajo Realizado / Resolución",
                ]
            )
            for row in records:
                writer.writerow(
                    [
                        _sanitize_csv_cell(row["channel_label"]),
                        _sanitize_csv_cell(row["folio"]),
                        row["started_display"],
                        row["finished_display"],
                        _sanitize_csv_cell(row["client_name"]),
                        _sanitize_csv_cell(row["technician_name"]),
                        _sanitize_csv_cell(row["detail"]),
                        _sanitize_csv_cell(row["status_label"]),
                        _sanitize_csv_cell(row["amount_raw"]),
                        _sanitize_csv_cell(row["signed_or_delivered"]),
                        _sanitize_csv_cell(row["findings_or_fault"]),
                        _sanitize_csv_cell(row["work_or_resolution"]),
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
            records = _build_unified_detail_records(
                logs_qs, workshop_qs, report_tz=report_tz, limit=200
            )
            filters_summary = _build_filters_summary_text(applied_filters, organization)
            pdf_bytes = render_executive_report_pdf(
                organization=organization,
                report_data=report_data,
                logs=records,
                filters_summary=filters_summary,
                channel=channel_param,
                channel_label=REPORT_CHANNEL_LABELS[channel_param],
                base_url=request.build_absolute_uri("/"),
            )
            response = HttpResponse(pdf_bytes, content_type="application/pdf")
            response["Content-Disposition"] = (
                f'attachment; filename="trazix_reporte_ejecutivo_{today_stamp}.pdf"'
            )
            return response

        return Response(report_data, status=status.HTTP_200_OK)
