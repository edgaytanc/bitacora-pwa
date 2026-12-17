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
    order: WorkshopOrder, base_url: str | None = None
) -> bytes:
    """Genera los bytes de la boleta PDF tamaño carta para una orden de taller."""
    company = get_workshop_company_info(order.organization)
    terms = get_workshop_legal_terms()

    technician = order.assigned_technician or order.created_by
    technician_name = (
        (technician.get_full_name() or technician.username)
        if technician
        else "Sin asignar"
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

    display_total = order.total_amount if items_list else computed_total
    barcode_uri = generate_code128_data_uri(order.barcode_value or order.order_number)

    intake_signature_uri = _field_file_uri(order.intake_signature)
    delivery_signature_uri = _field_file_uri(order.delivery_signature)
    client_signature_uri = delivery_signature_uri or intake_signature_uri

    created_local = timezone.localtime(order.created_at) if order.created_at else timezone.localtime(timezone.now())
    delivered_local = timezone.localtime(order.delivered_at) if order.delivered_at else None

    context = {
        "order": order,
        "org": order.organization,
        "client": order.client,
        "company": company,
        "terms": terms,
        "org_logo_uri": _field_file_uri(order.organization.logo),
        "technician_name": technician_name,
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
        string=html_string, base_url=base_url or str(settings.MEDIA_ROOT)
    ).write_pdf()
