"""
Configuración personalizable para la Boleta de Orden de Taller (PDF).

Prioriza siempre los datos guardados en la `Organization` de base de datos
(nombre, NIT/Tax ID, dirección, teléfono, correo y logotipo), manteniendo
variables de entorno (`WORKSHOP_PDF_*`), `django.conf.settings` y defaults
estáticos únicamente como fallback si un campo está vacío.
"""

import os
from django.conf import settings


# --- Datos de empresa por defecto (fallback únicamente si Organization tiene el campo vacío) ---
DEFAULT_COMPANY_CONFIG = {
    "name": "TRAZIX",
    "tagline": "Centro de Servicio Técnico y Taller Especializado",
    "tax_id": "",
    "address": "",
    "phone": "",
    "email": "",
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
}


def _build_default_clauses(terms: dict) -> list[str]:
    quote_days = terms.get("quote_validity_days", DEFAULT_WORKSHOP_TERMS["quote_validity_days"])
    storage_fee = terms.get("storage_fee_per_day", DEFAULT_WORKSHOP_TERMS["storage_fee_per_day"])
    regular_fee = terms.get("regular_diagnosis_fee", DEFAULT_WORKSHOP_TERMS["regular_diagnosis_fee"])
    regular_days = terms.get("regular_diagnosis_days", DEFAULT_WORKSHOP_TERMS["regular_diagnosis_days"])
    electronic_fee = terms.get(
        "electronic_diagnosis_fee", DEFAULT_WORKSHOP_TERMS["electronic_diagnosis_fee"]
    )
    electronic_days = terms.get(
        "electronic_diagnosis_days", DEFAULT_WORKSHOP_TERMS["electronic_diagnosis_days"]
    )
    return [
        (
            f"Validez de cotización: Toda cotización emitida tiene una validez de {quote_days} días "
            "calendario a partir de su notificación. Transcurrido dicho plazo, los precios "
            "y disponibilidad de repuestos quedan sujetos a nueva confirmación."
        ),
        (
            "Almacenaje: Una vez notificado el cliente de que el equipo está listo para retiro "
            "o que la cotización fue rechazada/vencida, se aplicará un cargo de almacenaje de "
            f"{storage_fee}/día a partir del quinto día calendario tras la notificación."
        ),
        (
            f"Diagnóstico regular: Costo de {regular_fee} con un tiempo estimado de entrega de "
            f"{regular_days} (revisiones de software, sistema operativo, pruebas de hardware "
            "y diagnóstico preventivo/correctivo estándar)."
        ),
        (
            f"Diagnóstico electrónico: Costo de {electronic_fee} con un tiempo estimado de entrega de "
            f"{electronic_days} (revisión a nivel componente, tarjeta madre, microsoldadura "
            "o fallas eléctricas complejas)."
        ),
        (
            "Respaldo de información y entrega: El taller no se hace responsable por pérdida "
            "de datos si el cliente no solicitó explícitamente respaldo al ingresar el equipo. "
            "Es indispensable presentar esta boleta o identificación oficial para el retiro."
        ),
    ]


def _read_setting(setting_name: str, env_name: str, fallback: str = "") -> str:
    value = getattr(settings, setting_name, None)
    if value is None:
        value = os.environ.get(env_name)
    if value is None:
        return fallback
    return str(value).strip()


def get_workshop_company_info(organization) -> dict:
    """
    Resuelve los datos de cabecera de la empresa priorizando los valores guardados
    en `organization` sobre settings/env y defaults estáticos (que actúan como fallback).
    """
    custom_dict = getattr(settings, "WORKSHOP_PDF_COMPANY", {}) or {}

    def _resolve(key: str, org_value: str = "") -> str:
        org_cleaned = (org_value or "").strip()
        if org_cleaned:
            return org_cleaned
        env_key = f"WORKSHOP_PDF_COMPANY_{key.upper()}"
        setting_key = env_key
        return (
            str(custom_dict.get(key, "")).strip()
            or _read_setting(setting_key, env_key, "")
            or DEFAULT_COMPANY_CONFIG.get(key, "")
        )

    return {
        "name": _resolve("name", getattr(organization, "name", "")),
        "tagline": _resolve("tagline", ""),
        "tax_id": _resolve("tax_id", getattr(organization, "tax_id", "")),
        "address": _resolve("address", getattr(organization, "address", "")),
        "phone": _resolve("phone", getattr(organization, "phone", "")),
        "email": _resolve("email", getattr(organization, "email", "")),
        "website": _resolve("website", ""),
        "currency_symbol": _resolve("currency_symbol", "") or "Q",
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
            merged["clauses"] = _build_default_clauses(merged)
        return merged

    return {
        **DEFAULT_WORKSHOP_TERMS,
        "clauses": _build_default_clauses(DEFAULT_WORKSHOP_TERMS),
    }
