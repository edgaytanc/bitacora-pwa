"""
Configuración personalizable para la Boleta de Orden de Taller (PDF).

Permite personalizar los datos de la empresa y las cláusulas/tarifas legales
por cliente mediante:
1. Variables de entorno (`WORKSHOP_PDF_*`) o atributos en `django.conf.settings`.
2. Fallback automático a los datos de la `Organization` registrada en base de datos
   (nombre, NIT/Tax ID, dirección, teléfono, correo y logotipo).
"""

import os
from django.conf import settings


# --- Datos de empresa por defecto (override opcional por despliegue/cliente) ---
DEFAULT_COMPANY_CONFIG = {
    "name": "",  # Si está vacío, usa `order.organization.name`
    "tagline": "Centro de Servicio Técnico y Taller Especializado",
    "tax_id": "",  # Si está vacío, usa `order.organization.tax_id`
    "address": "",  # Si está vacío, usa `order.organization.address`
    "phone": "",  # Si está vacío, usa `order.organization.phone`
    "email": "",  # Si está vacío, usa `order.organization.email`
    "website": "",
    "currency_symbol": "Q",
}

# --- Tarifas y Cláusulas Legales por defecto ---
DEFAULT_WORKSHOP_TERMS = {
    "title": "Cláusulas, Condiciones de Servicio y Tarifas de Diagnóstico",
    "quote_validity_days": 5,
    "storage_fee_per_day": "Q5.00",
    "regular_diagnosis_fee": "Q150.00",
    "regular_diagnosis_days": "1-3 días hábiles",
    "electronic_diagnosis_fee": "Q390.00",
    "electronic_diagnosis_days": "3-10 días hábiles",
    "clauses": [
        (
            "Validez de cotización: Toda cotización emitida tiene una validez de 5 días "
            "calendario a partir de su notificación. Transcurrido dicho plazo, los precios "
            "y disponibilidad de repuestos quedan sujetos a nueva confirmación."
        ),
        (
            "Almacenaje: Una vez notificado el cliente de que el equipo está listo para retiro "
            "o que la cotización fue rechazada/vencida, se aplicará un cargo de almacenaje de "
            "Q5.00/día a partir del quinto día calendario tras la notificación."
        ),
        (
            "Diagnóstico regular: Costo de Q150.00 con un tiempo estimado de entrega de "
            "1-3 días hábiles (revisiones de software, sistema operativo, pruebas de hardware "
            "y diagnóstico preventivo/correctivo estándar)."
        ),
        (
            "Diagnóstico electrónico: Costo de Q390.00 con un tiempo estimado de entrega de "
            "3-10 días hábiles (revisión a nivel componente, tarjeta madre, microsoldadura "
            "o fallas eléctricas complejas)."
        ),
        (
            "Respaldo de información y entrega: El taller no se hace responsable por pérdida "
            "de datos si el cliente no solicitó explícitamente respaldo al ingresar el equipo. "
            "Es indispensable presentar esta boleta o identificación oficial para el retiro."
        ),
    ],
}


def _read_setting(setting_name: str, env_name: str, fallback: str = "") -> str:
    value = getattr(settings, setting_name, None)
    if value is None:
        value = os.environ.get(env_name)
    if value is None:
        return fallback
    return str(value).strip()


def get_workshop_company_info(organization) -> dict:
    """
    Resuelve los datos de cabecera de la empresa combinando configuración explícita
    (`WORKSHOP_PDF_COMPANY_*`) y los campos de `Organization` como respaldo.
    """
    custom_dict = getattr(settings, "WORKSHOP_PDF_COMPANY", {}) or {}

    def _resolve(key: str, org_value: str = "") -> str:
        env_key = f"WORKSHOP_PDF_COMPANY_{key.upper()}"
        setting_key = env_key
        explicit = (
            str(custom_dict.get(key, "")).strip()
            or _read_setting(setting_key, env_key, "")
            or DEFAULT_COMPANY_CONFIG.get(key, "")
        )
        return explicit or (org_value or "").strip()

    return {
        "name": _resolve("name", getattr(organization, "name", "")),
        "tagline": _resolve("tagline", ""),
        "tax_id": _resolve("tax_id", getattr(organization, "tax_id", "")),
        "address": _resolve("address", getattr(organization, "address", "")),
        "phone": _resolve("phone", getattr(organization, "phone", "")),
        "email": _resolve("email", getattr(organization, "email", "")),
        "website": _resolve("website", ""),
        "currency_symbol": _resolve("currency_symbol", "Q") or "Q",
    }


def get_workshop_legal_terms() -> dict:
    """
    Devuelve la configuración de cláusulas y tarifas para la boleta PDF.
    Se puede sobreescribir definiendo `WORKSHOP_PDF_TERMS` en `settings.py`.
    """
    custom_terms = getattr(settings, "WORKSHOP_PDF_TERMS", None)
    if isinstance(custom_terms, dict):
        merged = {**DEFAULT_WORKSHOP_TERMS, **custom_terms}
        if not merged.get("clauses"):
            merged["clauses"] = list(DEFAULT_WORKSHOP_TERMS["clauses"])
        return merged

    return {
        **DEFAULT_WORKSHOP_TERMS,
        "clauses": list(DEFAULT_WORKSHOP_TERMS["clauses"]),
    }
