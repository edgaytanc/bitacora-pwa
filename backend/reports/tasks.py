import logging
import os
from pathlib import Path

import requests
import weasyprint
from celery import shared_task
from django.conf import settings
from django.core.mail import EmailMessage
from django.template.loader import render_to_string
from django.utils import timezone

from core.security import (
    escape_css_string,
    safe_weasyprint_url_fetcher,
    validate_safe_webhook_url,
)
from logs.models import ServiceLog

logger = logging.getLogger(__name__)

EQUIPMENT_LABELS = {
    "brand": "Marca",
    "model": "Modelo",
    "serial": "No. Serie",
    "location": "Ubicación",
    "asset_tag": "Etiqueta / Activo",
}


def _field_file_uri(file_field) -> str | None:
    """Devuelve un URI file:// seguro si el archivo existe en disco."""
    if not file_field:
        return None
    try:
        file_path = file_field.path
    except (ValueError, NotImplementedError):
        return None
    if file_path and os.path.exists(file_path):
        return Path(file_path).as_uri()
    return None


def _build_equipment_rows(equipment_info: dict | None) -> list[tuple[dict, dict | None]]:
    """Convierte equipment_info en pares de (label, value) para la tabla de 2 columnas."""
    if not isinstance(equipment_info, dict):
        return []

    items: list[dict] = []
    seen_keys: set[str] = set()

    for key, label in EQUIPMENT_LABELS.items():
        val = equipment_info.get(key)
        if val not in (None, ""):
            items.append({"label": label, "value": str(val)})
            seen_keys.add(key)

    for key, val in equipment_info.items():
        if key not in seen_keys and val not in (None, ""):
            pretty_label = str(key).replace("_", " ").capitalize()
            items.append({"label": pretty_label, "value": str(val)})

    rows: list[tuple[dict, dict | None]] = []
    for idx in range(0, len(items), 2):
        left = items[idx]
        right = items[idx + 1] if idx + 1 < len(items) else None
        rows.append((left, right))
    return rows


def render_service_log_pdf(
    service_log: ServiceLog, base_url: str | None = None
) -> bytes:
    """Genera los bytes del PDF de una bitácora usando WeasyPrint."""
    photo_items = []
    for photo in service_log.photos.all():
        uri = _field_file_uri(photo.image)
        if uri:
            photo_items.append(
                {
                    "uri": uri,
                    "tag": photo.tag,
                    "tag_label": photo.get_tag_display(),
                    "caption": photo.caption,
                }
            )

    technician_name = (
        service_log.technician.get_full_name() or service_log.technician.username
    )

    pdf_footer_left = escape_css_string(
        f"{service_log.organization.name} · Acta de Servicio #{service_log.correlative:04d} · TRAZIX"
    )

    context = {
        "log": service_log,
        "org": service_log.organization,
        "client": service_log.client,
        "technician_name": technician_name,
        "org_logo_uri": _field_file_uri(service_log.organization.logo),
        "signature_uri": _field_file_uri(service_log.signature_image),
        "photo_items": photo_items,
        "equipment_rows": _build_equipment_rows(service_log.equipment_info),
        "generated_at": timezone.localtime(timezone.now()),
        "pdf_footer_left": pdf_footer_left,
    }

    html_string = render_to_string("reports/service_log_pdf.html", context)
    return weasyprint.HTML(
        string=html_string,
        base_url=str(settings.MEDIA_ROOT),
        url_fetcher=safe_weasyprint_url_fetcher,
    ).write_pdf()


def render_executive_report_pdf(
    organization,
    report_data: dict,
    logs: list,
    filters_summary: str,
    channel: str = "ALL",
    channel_label: str = "Todos (Sitio + Taller)",
    base_url: str | None = None,
) -> bytes:
    """Genera el Reporte Ejecutivo en PDF usando WeasyPrint."""
    pdf_footer_left = escape_css_string(
        f"{organization.name} · Reporte Ejecutivo · {channel_label} · TRAZIX"
    )
    context = {
        "org": organization,
        "org_logo_uri": _field_file_uri(organization.logo),
        "generated_at": timezone.localtime(timezone.now()),
        "filters_summary": filters_summary,
        "channel": channel,
        "channel_label": channel_label,
        "summary": report_data["summary"],
        "by_service_type": report_data["by_service_type"],
        "by_workshop_status": report_data.get("by_workshop_status", []),
        "by_technician": report_data["by_technician"],
        "by_client": report_data["by_client"],
        "records": logs,
        "pdf_footer_left": pdf_footer_left,
    }
    html_string = render_to_string("reports/executive_report_pdf.html", context)
    return weasyprint.HTML(
        string=html_string,
        base_url=str(settings.MEDIA_ROOT),
        url_fetcher=safe_weasyprint_url_fetcher,
    ).write_pdf()


def save_service_log_pdf(service_log: ServiceLog, pdf_bytes: bytes) -> str:
    """Guarda el PDF generado dentro de MEDIA_ROOT y devuelve la ruta relativa."""
    rel_dir = Path(
        f"orgs/{service_log.organization_id}/logs/{service_log.id}/reports"
    )
    filename = f"trazix_acta_{service_log.correlative:04d}.pdf"
    abs_dir = Path(settings.MEDIA_ROOT) / rel_dir
    abs_dir.mkdir(parents=True, exist_ok=True)
    abs_path = abs_dir / filename
    abs_path.write_bytes(pdf_bytes)
    return str(rel_dir / filename)


def _send_email_with_pdf(
    service_log: ServiceLog, pdf_bytes: bytes, recipient_email: str
) -> None:
    """Envía el correo con resumen del servicio y el acta PDF adjunta."""
    technician_name = (
        service_log.technician.get_full_name() or service_log.technician.username
    )
    started_str = timezone.localtime(service_log.started_at).strftime("%d/%m/%Y %H:%M")
    finished_str = (
        timezone.localtime(service_log.finished_at).strftime("%d/%m/%Y %H:%M")
        if service_log.finished_at
        else "En curso"
    )
    folio = f"#{service_log.correlative:04d}"

    subject = (
        f"Acta de Servicio {folio} - {service_log.client.name} | "
        f"{service_log.organization.name}"
    )
    body_lines = [
        f"Hola {service_log.client.contact_name or service_log.client.name},",
        "",
        f"Se adjunta el Acta de Servicio Técnico {folio} correspondiente a la visita realizada.",
        "",
        "Resumen del servicio:",
        f"- Cliente: {service_log.client.name}",
        f"- Tipo de servicio: {service_log.get_service_type_display()}",
        f"- Estado: {service_log.get_status_display()}",
        f"- Técnico responsable: {technician_name}",
        f"- Inicio: {started_str}",
        f"- Fin: {finished_str}",
        f"- Hallazgos: {service_log.findings}",
    ]
    if service_log.work_done:
        body_lines.append(f"- Trabajo realizado: {service_log.work_done}")
    if service_log.signed_by_name:
        body_lines.append(f"- Firmado por: {service_log.signed_by_name}")

    body_lines.extend(
        [
            "",
            "Atentamente,",
            service_log.organization.name,
        ]
    )

    email = EmailMessage(
        subject=subject,
        body="\n".join(body_lines),
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[recipient_email],
    )
    email.attach(
        f"trazix_acta_{service_log.correlative:04d}.pdf",
        pdf_bytes,
        "application/pdf",
    )
    email.send(fail_silently=False)


def _post_webhook_payload(service_log: ServiceLog, pdf_rel_path: str) -> int:
    """Envía el payload JSON de la bitácora cerrada al webhook de la organización."""
    technician_name = (
        service_log.technician.get_full_name() or service_log.technician.username
    )
    payload = {
        "event": "service_log.closed",
        "service_log_id": str(service_log.id),
        "correlative": service_log.correlative,
        "organization": {
            "id": str(service_log.organization_id),
            "name": service_log.organization.name,
            "tax_id": service_log.organization.tax_id,
        },
        "client": {
            "id": str(service_log.client_id),
            "name": service_log.client.name,
            "contact_name": service_log.client.contact_name,
            "contact_email": service_log.client.contact_email,
        },
        "technician": {
            "id": str(service_log.technician_id),
            "name": technician_name,
        },
        "service_type": service_log.service_type,
        "status": service_log.status,
        "equipment_info": service_log.equipment_info,
        "checklist": service_log.checklist,
        "findings": service_log.findings,
        "work_done": service_log.work_done,
        "started_at": service_log.started_at.isoformat() if service_log.started_at else None,
        "finished_at": service_log.finished_at.isoformat() if service_log.finished_at else None,
        "signed_by_name": service_log.signed_by_name,
        "photos_count": service_log.photos.count(),
        "pdf_url": f"{settings.MEDIA_URL}{pdf_rel_path}",
        "processed_at": timezone.now().isoformat(),
    }

    safe_webhook_url = validate_safe_webhook_url(service_log.organization.webhook_url)
    response = requests.post(
        safe_webhook_url,
        json=payload,
        timeout=10,
        allow_redirects=False,
    )
    response.raise_for_status()
    return response.status_code


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def process_closed_service_log(
    self, service_log_id: str, recipient_email: str | None = None
):
    """
    Tarea principal de cierre de bitácora:
    1. Genera y almacena el PDF oficial con WeasyPrint.
    2. Si el cliente tiene contact_email (o se indica recipient_email), envía el correo con el PDF adjunto.
    3. Si la organización tiene webhook_url configurado, envía el POST JSON con el payload completo.
    """
    service_log = (
        ServiceLog.objects.select_related("organization", "client", "technician")
        .prefetch_related("photos")
        .get(pk=service_log_id)
    )

    pdf_bytes = render_service_log_pdf(service_log)
    pdf_rel_path = save_service_log_pdf(service_log, pdf_bytes)

    result = {
        "service_log_id": str(service_log.id),
        "correlative": service_log.correlative,
        "pdf_path": pdf_rel_path,
        "email_sent": False,
        "email_to": None,
        "webhook_dispatched": False,
        "webhook_status_code": None,
    }

    to_email = recipient_email or service_log.client.contact_email
    if to_email:
        try:
            _send_email_with_pdf(service_log, pdf_bytes, to_email)
            result["email_sent"] = True
            result["email_to"] = to_email
        except Exception as exc:
            logger.exception(
                "Error enviando correo para bitácora %s a %s", service_log_id, to_email
            )
            raise self.retry(exc=exc)
    else:
        logger.info(
            "Bitácora %s sin contact_email; se omite envío de correo.", service_log_id
        )

    webhook_url = service_log.organization.webhook_url
    if webhook_url:
        try:
            status_code = _post_webhook_payload(service_log, pdf_rel_path)
            result["webhook_dispatched"] = True
            result["webhook_status_code"] = status_code
        except ValueError as exc:
            logger.warning(
                "Webhook bloqueado por validación SSRF para bitácora %s (%s): %s",
                service_log_id,
                webhook_url,
                exc,
            )
        except requests.RequestException as exc:
            logger.exception(
                "Error enviando webhook para bitácora %s a %s",
                service_log_id,
                webhook_url,
            )
            raise self.retry(exc=exc)

    return result


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_service_log_report_email(
    self, service_log_id: str, recipient_email: str | None = None
):
    """Genera el PDF de la bitácora y lo envía por correo al cliente."""
    service_log = (
        ServiceLog.objects.select_related("organization", "client", "technician")
        .prefetch_related("photos")
        .get(pk=service_log_id)
    )
    to_email = recipient_email or service_log.client.contact_email
    if not to_email:
        logger.warning("Bitácora %s sin correo de destino.", service_log_id)
        return {"sent": False, "reason": "no_recipient_email"}

    pdf_bytes = render_service_log_pdf(service_log)
    try:
        _send_email_with_pdf(service_log, pdf_bytes, to_email)
    except Exception as exc:
        raise self.retry(exc=exc)
    return {"sent": True, "to": to_email}


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def dispatch_service_log_webhook(
    self, service_log_id: str, event: str = "service_log.closed"
):
    """Notifica al webhook configurado en la organización."""
    service_log = (
        ServiceLog.objects.select_related("organization", "client", "technician")
        .prefetch_related("photos")
        .get(pk=service_log_id)
    )
    if not service_log.organization.webhook_url:
        return {"dispatched": False, "reason": "no_webhook_url"}

    pdf_bytes = render_service_log_pdf(service_log)
    pdf_rel_path = save_service_log_pdf(service_log, pdf_bytes)
    try:
        status_code = _post_webhook_payload(service_log, pdf_rel_path)
        return {"dispatched": True, "status_code": status_code}
    except ValueError as exc:
        logger.warning(
            "Webhook bloqueado por validación SSRF para bitácora %s: %s",
            service_log_id,
            exc,
        )
        return {"dispatched": False, "reason": "unsafe_webhook_url"}
    except requests.RequestException as exc:
        raise self.retry(exc=exc)
