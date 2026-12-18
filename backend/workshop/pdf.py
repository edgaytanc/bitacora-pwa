"""
Renderizado de la Boleta de Orden de Taller (PDF tamaño carta) usando WeasyPrint.

Reutiliza exactamente el mismo motor (WeasyPrint) y estrategia de resolución de
archivos locales (`file://`) que `backend/reports/tasks.py`, manteniéndose
completamente aislado dentro de `backend/workshop/`.
"""

from decimal import Decimal
import os
from pathlib import Path

from django.conf import settings
from django.template.loader import render_to_string
from django.utils import timezone
import weasyprint

from core.security import escape_css_string, safe_weasyprint_url_fetcher

from .barcode import generate_code128_data_uri
from .models import WorkshopOrder
from .pdf_config import get_workshop_company_info, get_workshop_legal_terms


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


def _format_quantity(value: Decimal) -> str:
    """Formatea cantidades enteras sin decimales sobrantes (ej. 2.00 -> 2, 1.50 -> 1.50)."""
    dec = Decimal(value)
    if dec == dec.to_integral_value():
        return str(int(dec))
    return f"{dec:.2f}"


def _format_money(value: Decimal) -> str:
    """Formatea montos con separador de miles y 2 decimales (ej. 1,250.00)."""
    return f"{Decimal(value):,.2f}"


def render_workshop_order_pdf(
    order: WorkshopOrder,
    base_url: str | None = None,
    *,
    include_password: bool = False,
) -> bytes:
    """Genera los bytes de la boleta PDF tamaño carta para una orden de taller."""
    company = get_workshop_company_info(order.organization)
    terms = get_workshop_legal_terms()

    technician = order.assigned_technician
    technician_name = (
        (technician.get_full_name() or technician.username)
        if technician
        else "Sin asignar"
    )
    received_by_name = (
        (order.created_by.get_full_name() or order.created_by.username)
        if order.created_by
        else ""
    )

    items_list = []
    computed_total = Decimal("0.00")
    for idx, item in enumerate(order.items.all(), start=1):
        computed_total += Decimal(item.subtotal)
        items_list.append(
            {
                "index": idx,
                "description": item.description,
                "quantity_display": _format_quantity(item.quantity),
                "unit_price_display": _format_money(item.unit_price),
                "subtotal_display": _format_money(item.subtotal),
            }
        )

    display_total = computed_total
    barcode_uri = generate_code128_data_uri(order.barcode_value or order.order_number)

    intake_signature_uri = _field_file_uri(order.intake_signature)
    delivery_signature_uri = _field_file_uri(order.delivery_signature)
    client_signature_uri = delivery_signature_uri or intake_signature_uri

    intake_signer_name = (
        (order.intake_signed_by_name or "").strip()
        or (order.client.contact_name or "").strip()
        or order.client.name
    )

    company_contact_parts = []
    if company.get("phone"):
        company_contact_parts.append(f"Tel: {company['phone']}")
    if company.get("email"):
        company_contact_parts.append(company["email"])
    if company.get("website"):
        company_contact_parts.append(company["website"])
    company_contact_line = " · ".join(company_contact_parts)

    created_local = timezone.localtime(order.created_at) if order.created_at else timezone.localtime(timezone.now())
    delivered_local = timezone.localtime(order.delivered_at) if order.delivered_at else None

    if not order.device_password:
        device_password_display = "No registrada"
    elif include_password:
        device_password_display = order.device_password
    else:
        device_password_display = "Registrada (uso interno)"

    pdf_footer_left = escape_css_string(
        f"{company['name']} · Orden de Taller #{order.order_number} · TRAZIX"
    )

    context = {
        "order": order,
        "org": order.organization,
        "client": order.client,
        "company": company,
        "company_contact_line": company_contact_line,
        "terms": terms,
        "org_logo_uri": _field_file_uri(order.organization.logo),
        "technician_name": technician_name,
        "received_by_name": received_by_name,
        "intake_signer_name": intake_signer_name,
        "device_password_display": device_password_display,
        "pdf_footer_left": pdf_footer_left,
        "created_at_local": created_local,
        "delivered_at_local": delivered_local,
        "generated_at": timezone.localtime(timezone.now()),
        "items": items_list,
        "total_display": _format_money(display_total),
        "technical_diagnosis": (order.technical_diagnosis or "").strip(),
        "resolution_notes": (order.resolution_notes or "").strip(),
        "intake_signature_uri": intake_signature_uri,
        "delivery_signature_uri": delivery_signature_uri,
        "client_signature_uri": client_signature_uri,
        "barcode_uri": barcode_uri,
    }

    html_string = render_to_string("workshop/workshop_order_pdf.html", context)
    return weasyprint.HTML(
        string=html_string,
        base_url=str(settings.MEDIA_ROOT),
        url_fetcher=safe_weasyprint_url_fetcher,
    ).write_pdf()
