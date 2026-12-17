# Fase 3 — Detalle de Orden de Taller, Trabajos/Repuestos y Boleta PDF Imprimible

Documentación técnica de la implementación del ciclo completo de vida de la orden de taller: generación de la boleta imprimible en PDF (tamaño carta con código de barras Code128) en `backend/workshop/` y la vista detallada de 2 columnas en `frontend/src/pages/WorkshopOrderDetailPage.tsx`.

---

## 1. Resumen de Archivos Creados y Modificados

### Backend (`backend/workshop/`)
| Archivo | Tipo | Propósito |
| --- | --- | --- |
| `backend/workshop/barcode.py` | Nuevo | Generador puro en Python de códigos de barras **Code128 (Subset B)** en SVG vectorial y Data URI base64 (`data:image/svg+xml;base64,...`) sin dependencias externas. |
| `backend/workshop/pdf_config.py` | Nuevo | Configuración personalizable de datos de empresa (`DEFAULT_COMPANY_CONFIG`, variables `WORKSHOP_PDF_COMPANY_*` / `settings.WORKSHOP_PDF_COMPANY`, con respaldo automático en `Organization`) y cláusulas/tarifas legales (`DEFAULT_WORKSHOP_TERMS` / `settings.WORKSHOP_PDF_TERMS`). |
| `backend/workshop/pdf.py` | Nuevo | Motor de renderizado `render_workshop_order_pdf(order, base_url)` usando **WeasyPrint** y resolución de archivos locales `file://` idéntica a `backend/reports/tasks.py`. |
| `backend/workshop/templates/workshop/workshop_order_pdf.html` | Nuevo | Plantilla HTML/CSS tamaño carta (`@page { size: letter; }`) con fuentes `DejaVu Sans` / `Liberation Sans` listas para Docker. |
| `backend/workshop/views.py` | Modificado | Acción `@action(detail=True, methods=["get"], url_path="pdf")` en `WorkshopOrderViewSet` exponiendo `GET /api/workshop/orders/{id}/pdf/`. |
| `backend/workshop/serializers.py` | Modificado | Exposición de `client_email` (`client.contact_email`) en `WorkshopOrderListSerializer` y `WorkshopOrderDetailSerializer`. |
| `backend/workshop/tests.py` | Modificado | Nuevas pruebas unitarias y de API para generación Code128 SVG y endpoint `GET /api/workshop/orders/{id}/pdf/` (status 200, `Content-Type: application/pdf`, cabecera `%PDF`, modo `inline` y `?download=1`, aislamiento multi-tenant y autenticación). |

### Frontend (`frontend/src/`)
| Archivo | Tipo | Propósito |
| --- | --- | --- |
| `frontend/src/types/workshop.ts` | Modificado | Incorporación de `client_email?: string` en `WorkshopOrder`. |
| `frontend/src/services/workshopApi.ts` | Modificado | Función `downloadWorkshopOrderPdf(orderId, { download, signal })` (`responseType: 'blob'`) usando Axios con interceptores JWT. |
| `frontend/src/components/log-detail/PhotoLightboxModal.tsx` | Modificado | Mejora 100% retrocompatible para aceptar `tagLabel?: string` opcional en los ítems del visor, permitiendo mostrar etiquetas nativas del módulo de taller (`Ingreso`, `Diagnóstico`, `Entrega`) sin alterar `LogDetailPage.tsx`. |
| `frontend/src/features/workshop/detail/WorkshopEquipmentCard.tsx` | Nuevo | Ficha de cliente, equipo, contraseña con botón mostrar/ocultar, checklist de accesorios (`Cargador`, `Maletín`, `Backup` + notas, `Celeridad`), falla, estado físico y observaciones, con edición inline habilitada mientras `status !== 'DELIVERED'`. |
| `frontend/src/features/workshop/detail/WorkshopPhotoGallerySection.tsx` | Nuevo | Galería filtrable por categoría (`Todas`, `Ingreso`, `Diagnóstico`, `Entrega`), carga de fotografías reutilizando `CameraCapture.tsx`, eliminación con confirmación y vista ampliada con `PhotoLightboxModal.tsx`. |
| `frontend/src/features/workshop/detail/WorkshopItemsTable.tsx` | Nuevo | Tabla interactiva de **Trabajos / Piezas de repuesto** con alta, edición inline, eliminación y cálculo inmediato en Quetzales (`Q`) por fila y total general. |
| `frontend/src/features/workshop/detail/WorkshopSignaturesSection.tsx` | Nuevo | Visualización de firma de ingreso y entrega, más captura de **Firma de Entrega** + nombre de quien retira usando `SignaturePad.tsx` para transicionar la orden a `DELIVERED`. |
| `frontend/src/features/workshop/detail/WorkshopOrderSidebar.tsx` | Nuevo | Barra lateral (`lg:col-span-4`): botones **Imprimir Boleta (PDF)** y **Descargar archivo PDF**, selector de estado con nota opcional, resumen financiero + badge de celeridad + código de barras copiable, y línea de tiempo de `WorkshopStatusHistory`. |
| `frontend/src/pages/WorkshopOrderDetailPage.tsx` | Modificado | Orquestador completo de 2 columnas (`lg:grid-cols-12`, columna principal `lg:col-span-8` + sidebar `lg:col-span-4`), estados de carga/error, avisos inline y control de permisos por rol. |

---

## 2. Dependencias y Arquitectura del Endpoint `/api/workshop/orders/{id}/pdf/`

### Sin nuevas dependencias externas (Code128 SVG puro en Python)
Para mantener liviana la imagen Docker de `backend` sin necesidad de instalar paquetes adicionales en `backend/requirements.txt`, se implementó un codificador **Code128B conforme a ISO/IEC 15417** en `backend/workshop/barcode.py`:
- Genera la secuencia completa: `Start B (104)` + símbolos ASCII imprimibles (`32..126`) + dígito verificador `modulo 103` + `Stop (106)` + zonas silenciosas (*quiet zones*) de 10 módulos a cada lado.
- Exporta SVG vectorial limpio (`generate_code128_svg`) y Data URI base64 (`generate_code128_data_uri`) incrustado en `<img>` dentro del HTML para nitidez perfecta al imprimir con **WeasyPrint**.

### Flujo de generación del endpoint `GET /api/workshop/orders/{id}/pdf/`

```mermaid
flowchart LR
    REQ["GET /api/workshop/orders/{id}/pdf/"] --> AUTH["JWT + HasOrganization + IsWorkshopOrderAuthorized"]
    AUTH --> QS["WorkshopOrderViewSet.get_object() (multi-tenant + prefetch items/client/org)"]
    QS --> CFG["pdf_config.py (Empresa + Cláusulas/Tarifas)"]
    QS --> BAR["barcode.py (Code128B SVG Data URI)"]
    CFG --> PDF["pdf.py -> render_to_string('workshop/workshop_order_pdf.html')"]
    BAR --> PDF
    PDF --> WP["WeasyPrint HTML().write_pdf() (US Letter, DejaVu Sans)"]
    WP --> RESP["HttpResponse(application/pdf, inline | attachment)"]
```

- **Motor y fuentes:** Reutiliza exactamente `weasyprint>=62.3` y las fuentes instaladas en `backend/Dockerfile` (`fonts-dejavu-core` y `fonts-liberation`).
- **Disposición HTTP:**
  - Por defecto: `Content-Disposition: inline; filename="orden_taller_{order_number}.pdf"` (ideal para abrir en nueva pestaña e imprimir).
  - Con `?download=1` (o `true`/`yes`): `Content-Disposition: attachment; filename="orden_taller_{order_number}.pdf"`.
- **Seguridad y aislamiento:** Hereda `WorkshopOrderViewSet.get_queryset()` y `IsWorkshopOrderAuthorized`:
  - Usuario no autenticado → `401 Unauthorized`.
  - Usuario de otra organización → `404 Not Found`.
  - `ADMIN` y `TECHNICIAN` de la misma organización → `200 OK` (`GET` es método seguro).

---

## 3. Secciones de la Boleta PDF y Personalización por Cliente

### Secciones incluidas en `workshop_order_pdf.html` (tamaño carta)
1. **Encabezado:** Logotipo de la organización (si existe), nombre de empresa, subtítulo, NIT/RFC, dirección, teléfono, correo/web, título `Orden #{order_number}`, fecha de ingreso, técnico responsable y badges de estado / `Celeridad`.
2. **Bloque Cliente:** Nombre (y contacto si difiere), Teléfono, Correo y `Celeridad` (`Sí — Prioridad urgente` / `No`).
3. **Bloque Equipo y Recepción (2 columnas):**
   - **Izquierda:** Dispositivo, S/N, Contraseña, Cargador (`Sí`/`No`), Maletín (`Sí`/`No`), Backup (`Sí`/`No` + `backup_notes` si existen).
   - **Derecha:** Falla que reporta el cliente, Observaciones generales y Estado físico del equipo.
4. **Tabla de Trabajos / Piezas de repuesto:** Columnas `#`, `Trabajos / Piezas de repuesto`, `Unidades`, `Precio, Q`, `Total, Q` y pie de tabla `Total: Q X.XX`.
5. **Cláusulas y Tarifas:** Franja resumida + lista numerada con validez de cotización (**5 días**), almacenaje (**Q5.00/día** tras notificación), diagnóstico regular (**Q150.00 / 1-3 días hábiles**) y diagnóstico electrónico (**Q390.00 / 3-10 días hábiles**).
6. **Bloque de Entrega y Firmas:** Fecha de entrega, Nombre quien recibe, **Firma del Técnico**, **Firma del Cliente** (renderizando la firma de entrega capturada, o la de recepción si aún no se ha entregado; si existen ambas, incluye además una referencia compacta de la firma de ingreso al pie) y el **código de barras Code128** (`TRX-A1001`) en la esquina inferior derecha.

### Cómo configurar datos de empresa y cláusulas legales
En `backend/workshop/pdf_config.py`, los valores se resuelven con esta prioridad (mayor a menor):

1. **Diccionarios en `backend/core/settings.py`** (recomendado para personalizaciones completas por despliegue):
   ```python
   WORKSHOP_PDF_COMPANY = {
       "name": "Mi Taller Técnico S.A.",
       "tagline": "Soporte y Reparación Especializada",
       "tax_id": "1234567-8",
       "address": "6a Avenida 10-20 Zona 10, Ciudad de Guatemala",
       "phone": "+502 2222-0000",
       "email": "taller@mitaller.gt",
       "website": "www.mitaller.gt",
       "currency_symbol": "Q",
   }

   WORKSHOP_PDF_TERMS = {
       "title": "Cláusulas, Condiciones de Servicio y Tarifas",
       "quote_validity_days": 5,
       "storage_fee_per_day": "Q5.00",
       "regular_diagnosis_fee": "Q150.00",
       "regular_diagnosis_days": "1-3 días hábiles",
       "electronic_diagnosis_fee": "Q390.00",
       "electronic_diagnosis_days": "3-10 días hábiles",
       "clauses": [
           "Cláusula personalizada 1...",
           "Cláusula personalizada 2...",
       ],
   }
   ```
2. **Variables de entorno** para datos de empresa:
   - `WORKSHOP_PDF_COMPANY_NAME`, `WORKSHOP_PDF_COMPANY_TAGLINE`, `WORKSHOP_PDF_COMPANY_TAX_ID`, `WORKSHOP_PDF_COMPANY_ADDRESS`, `WORKSHOP_PDF_COMPANY_PHONE`, `WORKSHOP_PDF_COMPANY_EMAIL`, `WORKSHOP_PDF_COMPANY_WEBSITE`, `WORKSHOP_PDF_COMPANY_CURRENCY_SYMBOL`.
3. **Respaldo automático:** Si los campos de empresa no se sobreescriben explícitamente, se toman automáticamente de los datos de la `Organization` (`name`, `tax_id`, `address`, `phone`, `email` y `logo`) y de `DEFAULT_WORKSHOP_TERMS`.

---

## 4. Flujo Implementado en `WorkshopOrderDetailPage.tsx`

La página replica la arquitectura de **2 columnas** (`mx-auto max-w-5xl`, `lg:grid-cols-12`: columna principal `lg:col-span-8` y sidebar `lg:col-span-4`) y los tokens del sistema de diseño **Console** de `LogDetailPage.tsx`:

1. **Ficha del equipo y checklist de ingreso (`WorkshopEquipmentCard.tsx`):**
   - Muestra datos del cliente (nombre, contacto, teléfono, correo), técnico asignado, dispositivo, S/N, contraseña (oculta por defecto con botón *Ver / Ocultar*), chips de accesorios (`Cargador`, `Maletín`, `Backup` + notas, `Celeridad`), falla reportada, estado físico y observaciones.
   - Botón **Editar ficha** activo únicamente cuando el usuario tiene permiso (`canModifyWorkshopOrder`) y `order.status !== 'DELIVERED'`. Al guardar ejecuta `PATCH /api/workshop/orders/{id}/`.
2. **Galería fotográfica por categoría (`WorkshopPhotoGallerySection.tsx`):**
   - Filtros por pestaña con contador: **Todas**, **Ingreso** (`INTAKE`), **Diagnóstico** (`DIAGNOSIS`) y **Entrega** (`DELIVERY`).
   - Al hacer clic en cualquier fotografía abre `PhotoLightboxModal.tsx` con navegación por teclado (`Escape`, `ArrowLeft`, `ArrowRight`) y etiqueta de categoría.
   - Panel **Agregar fotos** integrado con `CameraCapture.tsx` (compresión automática `≤ 250 KB`, cámara/galería y notas por foto) que sube cada imagen a `POST /api/workshop/orders/{id}/photos/` con el `photo_type` seleccionado, y botón de eliminación con doble clic de confirmación (`DELETE /api/workshop/orders/{id}/photos/{photoId}/`).
3. **Tabla interactiva de Trabajos / Piezas de repuesto (`WorkshopItemsTable.tsx`):**
   - Columnas `#`, `Trabajos / Piezas de repuesto`, `Unidades`, `Precio, Q`, `Total, Q` y `Acciones`.
   - Permite agregar ítems (`POST /items/`), editarlos inline (`PATCH /items/{itemId}/`) y eliminarlos (`DELETE /items/{itemId}/`) mientras la orden no esté `DELIVERED`, mostrando cálculo instantáneo de subtotales y del total general en Quetzales (`Q`) conforme escribe el usuario y sincronizando el total oficial del servidor tras cada operación.
4. **Firmas de ingreso y flujo de entrega (`WorkshopSignaturesSection.tsx`):**
   - Muestra lado a lado la **Firma de ingreso** (si fue capturada en recepción) y la **Firma de entrega** (`delivered_to_name` y `delivered_at`).
   - Al pulsar **Entregar y firmar** (o al elegir el estado **Listo / Entregado** en el sidebar), despliega el panel con `SignaturePad.tsx` precargando el nombre del contacto/cliente, solicita la firma táctil y notas opcionales, convierte el PNG a base64 (`blobToDataUrl`) y envía `PATCH /api/workshop/orders/{id}/status/` con `status: "DELIVERED"`, `delivered_to_name` y `delivery_signature`.
5. **Sidebar lateral (`WorkshopOrderSidebar.tsx`):**
   - Botón prominente **Imprimir Boleta (PDF)** (obtiene el blob con autenticación JWT y lo abre en nueva pestaña listo para imprimir, con respaldo automático a descarga si el navegador bloquea ventanas emergentes) + botón **Descargar archivo PDF** (`?download=1`).
   - Selector de estado actual con nota opcional e integración directa con el panel de firma al seleccionar `DELIVERED`.
   - Resumen financiero en Quetzales (`Q`), badge de prioridad (`Celeridad` / `Prioridad normal`), fechas clave y código de barras copiable al portapapeles.
   - Línea de tiempo vertical de `WorkshopStatusHistory` ordenando del cambio más reciente al evento inicial de creación de la orden.

---

## 5. Resultados de Pruebas de Backend y Build de Frontend

### Suite de Pruebas de Backend (`logs`, `reports` y `workshop`)

Comando ejecutado:
```bash
docker compose exec -T backend python manage.py test logs reports workshop -v 2
```

Resultado: **22 tests ejecutados en 34.354s — `OK` (0 fallos, 0 errores, 0 regresiones).**

| App | Tests | Estado | Cobertura agregada en Fase 3 |
| --- | :---: | :---: | --- |
| `logs` | 10 | OK | Sin regresiones (regla de Cero Impacto respetada). |
| `reports` | 4 | OK | Sin regresiones (regla de Cero Impacto respetada). |
| `workshop` | 8 | OK | + `test_code128_barcode_svg_generation` (codificación Code128B, checksum, SVG y Data URI) y + `test_order_pdf_endpoint_renders_valid_pdf_and_enforces_permissions` (status `200`, `Content-Type: application/pdf`, firma `%PDF`, `inline` vs `?download=1`, técnico misma org `200`, otra org `404`, anónimo `401`). |

### Build de Producción de Frontend (`tsc -b` y `vite build`)

Comando ejecutado:
```bash
docker compose build frontend
```

Resultado:
```text
> bitacora-pwa-frontend@1.0.0 build
> tsc -b && vite build

vite v6.4.6 building for production...
✓ built in 5.67s

PWA v0.21.2
precache  13 entries (1120.10 KiB)
  dist/sw.js
  dist/workbox-e5929aca.js

✔ Image bitacora-pwa-frontend Built (18.9s)
```
