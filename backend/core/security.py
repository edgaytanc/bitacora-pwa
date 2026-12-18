"""Utilidades compartidas de seguridad para TRAZIX (SSRF, WeasyPrint, CSS)."""

import ipaddress
from pathlib import Path
import socket
from urllib.parse import urlparse
from urllib.request import url2pathname

from django.conf import settings
import weasyprint

_BLOCKED_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "metadata",
    "metadata.google.internal",
    "metadata.goog",
    "db",
    "redis",
    "backend",
    "nginx",
    "frontend",
    "celery",
    "worker",
}

_BLOCKED_HOST_SUFFIXES = (
    ".localhost",
    ".local",
    ".internal",
    ".lan",
    ".home",
    ".arpa",
)

_ALLOWED_DATA_IMAGE_PREFIXES = (
    "data:image/png;",
    "data:image/jpeg;",
    "data:image/jpg;",
    "data:image/webp;",
    "data:image/gif;",
    "data:image/svg+xml;base64,",
)


def _is_disallowed_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip_obj, ipaddress.IPv6Address) and ip_obj.ipv4_mapped is not None:
        ip_obj = ip_obj.ipv4_mapped
    return bool(
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
    )


def validate_safe_webhook_url(
    raw_url: str | None,
    *,
    require_https: bool | None = None,
    resolve_dns: bool = True,
) -> str:
    """
    Valida una URL de webhook contra SSRF:
    - Exige https:// en producción (o http/https cuando DEBUG=True).
    - Bloquea hostnames internos/locales y nombres sin dominio (ej. db, redis, localhost).
    - Bloquea IPs literales o resueltas vía DNS que sean privadas, loopback, link-local o reservadas.
    """
    cleaned = (raw_url or "").strip()
    if not cleaned:
        return ""

    if require_https is None:
        require_https = not settings.DEBUG

    parsed = urlparse(cleaned)
    scheme = (parsed.scheme or "").lower()
    allowed_schemes = ("https",) if require_https else ("https", "http")
    if scheme not in allowed_schemes:
        if require_https:
            raise ValueError("La URL del webhook debe usar el protocolo HTTPS.")
        raise ValueError("La URL del webhook debe usar HTTP o HTTPS.")

    hostname = (parsed.hostname or "").strip().lower().rstrip(".")
    if not hostname:
        raise ValueError("La URL del webhook debe incluir un host válido.")

    if hostname in _BLOCKED_HOSTNAMES or any(
        hostname.endswith(suffix) for suffix in _BLOCKED_HOST_SUFFIXES
    ):
        raise ValueError(
            "La URL del webhook no puede apuntar a hosts locales o internos."
        )

    # Verificar si es una IP literal
    try:
        literal_ip = ipaddress.ip_address(hostname)
    except ValueError:
        literal_ip = None

    if literal_ip is not None:
        if _is_disallowed_ip(literal_ip):
            raise ValueError(
                "La URL del webhook no puede apuntar a direcciones IP privadas, loopback o reservadas."
            )
        return cleaned

    # Bloquear nombres de un solo segmento (ej. servicios Docker internos como `db` o `redis`)
    if "." not in hostname:
        raise ValueError(
            "La URL del webhook debe usar un nombre de dominio público válido."
        )

    if resolve_dns:
        port = parsed.port or (443 if scheme == "https" else 80)
        try:
            addr_infos = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
        except OSError:
            addr_infos = []

        for info in addr_infos:
            sockaddr = info[4]
            if not sockaddr:
                continue
            resolved_ip_str = sockaddr[0]
            try:
                resolved_ip = ipaddress.ip_address(resolved_ip_str)
            except ValueError:
                continue
            if _is_disallowed_ip(resolved_ip):
                raise ValueError(
                    "El dominio del webhook resuelve a una dirección IP privada o interna no permitida."
                )

    return cleaned


class SafeMediaURLFetcher(weasyprint.URLFetcher):
    """
    URLFetcher restringido para WeasyPrint (compatible con WeasyPrint 70+):
    - Permite únicamente archivos `file://` contenidos dentro de `settings.MEDIA_ROOT`.
    - Permite Data URIs `data:image/...` locales (ej. código de barras Code128B).
    - Bloquea `http://`, `https://`, `file://` fuera de `MEDIA_ROOT` y cualquier otro esquema.
    """

    def __init__(self, **kwargs):
        super().__init__(
            allowed_protocols=("file", "data"),
            allow_redirects=False,
            **kwargs,
        )

    def fetch(self, url: str, headers=None):
        if not isinstance(url, str) or not url.strip():
            raise ValueError("URL vacía no permitida en renderizado PDF.")

        cleaned = url.strip()
        lower_url = cleaned.lower()
        if any(lower_url.startswith(prefix) for prefix in _ALLOWED_DATA_IMAGE_PREFIXES):
            return super().fetch(cleaned, headers=headers)

        parsed = urlparse(cleaned)
        if parsed.scheme.lower() == "file":
            if parsed.netloc and parsed.netloc not in ("", "localhost"):
                raise ValueError(f"Host remoto en file:// bloqueado en PDF: {url}")
            local_path = url2pathname(parsed.path)
            resolved_target = Path(local_path).resolve()
            media_root = Path(settings.MEDIA_ROOT).resolve()
            if not resolved_target.is_relative_to(media_root):
                raise ValueError(
                    f"Acceso bloqueado a ruta fuera de MEDIA_ROOT en PDF: {url}"
                )
            return super().fetch(resolved_target.as_uri(), headers=headers)

        raise ValueError(f"Recurso externo o esquema no permitido en PDF: {url}")


safe_weasyprint_url_fetcher = SafeMediaURLFetcher()


def escape_css_string(value: str | None) -> str:
    """
    Escapa una cadena de forma segura para usarla dentro de `content: "..."` en CSS
    (sin secuencias JavaScript `\\uXXXX` incompatibles con WeasyPrint).
    """
    text = str(value or "")
    text = text.replace("\r\n", " ").replace("\r", " ").replace("\n", " ")
    # Eliminar caracteres de control ASCII
    text = "".join(ch for ch in text if ord(ch) >= 0x20)
    # Escapar backslash, comillas y delimitadores HTML/CSS potencialmente peligrosos
    text = (
        text.replace("\\", "\\\\")
        .replace('"', '\\"')
        .replace("'", "\\'")
        .replace("<", "\\3c ")
        .replace(">", "\\3e ")
    )
    return text
