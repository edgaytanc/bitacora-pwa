"""
Generador ligero de códigos de barras Code128 (Subset B) en formato SVG puro.

Sin dependencias externas: produce un SVG vectorial nítido compatible con
WeasyPrint y navegadores modernos para imprimir códigos como `TRX-A1001`.
"""

import base64
from xml.sax.saxutils import escape

# Patrones estándar ISO/IEC 15417 Code 128 (códigos 0..106).
# Cada entrada representa los anchos alternados de barras y espacios:
# códigos 0..105 tienen 6 elementos (11 módulos), código 106 (Stop) tiene 7 elementos (13 módulos).
_CODE128_PATTERNS: list[str] = [
    "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312",
    "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222",
    "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131",
    "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321",
    "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
    "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121",
    "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321",
    "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224",
    "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
    "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
    "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112",
    "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113",
    "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412",
    "211214", "211232", "2331112",
]

_START_B = 104
_STOP = 106


def encode_code128b_codes(value: str) -> list[int]:
    """Codifica una cadena ASCII imprimible (32..126) a secuencia de símbolos Code128B."""
    cleaned = (value or "").strip()
    if not cleaned:
        raise ValueError("El valor del código de barras no puede estar vacío.")

    codes = [_START_B]
    checksum = _START_B

    for idx, ch in enumerate(cleaned, start=1):
        ascii_code = ord(ch)
        if ascii_code < 32 or ascii_code > 126:
            # Normaliza caracteres fuera del rango imprimible ASCII a '?'
            ascii_code = ord("?")
        symbol_value = ascii_code - 32
        codes.append(symbol_value)
        checksum += symbol_value * idx

    codes.append(checksum % 103)
    codes.append(_STOP)
    return codes


def generate_code128_svg(
    value: str,
    *,
    module_width: float = 1.6,
    bar_height: float = 42.0,
    quiet_zone_modules: int = 10,
    include_text: bool = True,
    font_size: float = 10.5,
) -> str:
    """Genera un documento SVG limpio de un código de barras Code128B."""
    display_text = (value or "").strip()
    codes = encode_code128b_codes(display_text)

    rects: list[str] = []
    cursor_modules = quiet_zone_modules

    for code in codes:
        pattern = _CODE128_PATTERNS[code]
        is_bar = True
        for digit in pattern:
            width_modules = int(digit)
            if is_bar:
                x = cursor_modules * module_width
                w = width_modules * module_width
                rects.append(
                    f'<rect x="{x:.2f}" y="2" width="{w:.2f}" height="{bar_height:.2f}" fill="#0f172a" />'
                )
            cursor_modules += width_modules
            is_bar = not is_bar

    total_modules = cursor_modules + quiet_zone_modules
    total_width = total_modules * module_width
    text_block_height = (font_size + 7.0) if include_text else 2.0
    total_height = bar_height + 2.0 + text_block_height

    text_element = ""
    if include_text:
        text_y = bar_height + font_size + 5.0
        text_element = (
            f'<text x="{total_width / 2:.2f}" y="{text_y:.2f}" '
            f'text-anchor="middle" font-family="DejaVu Sans, Liberation Sans, monospace" '
            f'font-size="{font_size:.1f}" font-weight="700" letter-spacing="1.2" '
            f'fill="#0f172a">{escape(display_text)}</text>'
        )

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" '
        f'width="{total_width:.2f}" height="{total_height:.2f}" '
        f'viewBox="0 0 {total_width:.2f} {total_height:.2f}" '
        f'role="img" aria-label="Código de barras {escape(display_text)}">'
        f'<rect width="100%" height="100%" fill="#ffffff" />'
        f'{"".join(rects)}'
        f"{text_element}"
        f"</svg>"
    )


def generate_code128_data_uri(value: str, **kwargs) -> str:
    """Devuelve el SVG Code128B como Data URI base64 para incrustar en <img> (WeasyPrint)."""
    svg_markup = generate_code128_svg(value, **kwargs)
    encoded = base64.b64encode(svg_markup.encode("utf-8")).decode("ascii")
    return f"data:image/svg+xml;base64,{encoded}"
