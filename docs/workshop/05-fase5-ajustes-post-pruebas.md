# Fase 5 — Ajustes Post-Pruebas del Módulo de Taller

Documento de cierre de la **Fase 5** del módulo de **Taller Interno (`/workshop`)** en TRAZIX. Detalla las correcciones derivadas de pruebas reales en dispositivos móviles y escritorio, manteniendo estrictamente la regla de **Cero Impacto** sobre `backend/logs/` y `backend/reports/`.

---

## 1. Inventario de Archivos Creados y Modificados

### Backend (`backend/workshop/`)

| Archivo | Estado | Descripción del cambio |
| :--- | :---: | :--- |
| [models.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/models.py) | Modificado | Se agregaron los campos opcionales `technical_diagnosis` y `resolution_notes` (`models.TextField(blank=True, default="")`) a `WorkshopOrder`. |
| [0002_workshoporder_resolution_notes_and_more.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/migrations/0002_workshoporder_resolution_notes_and_more.py) | **Creado** | Migración `0002` exclusiva para la app `workshop` que agrega `resolution_notes` y `technical_diagnosis` a `WorkshopOrder`. |
| [serializers.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/serializers.py) | Modificado | Se expusieron `technical_diagnosis` y `resolution_notes` (lectura y escritura) en `WorkshopOrderDetailSerializer`. |
| [pdf.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/pdf.py) | Modificado | Se inyectaron `technical_diagnosis` y `resolution_notes` saneados (`.strip()`) en el contexto del renderizado WeasyPrint. |
| [workshop_order_pdf.html](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/templates/workshop/workshop_order_pdf.html) | Modificado | Se incorporó el bloque condicional **«Diagnóstico Técnico y Resolución»** entre recepción y la tabla de trabajos/repuestos (se muestra únicamente si al menos uno de los dos campos tiene contenido). |
| [tests.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/tests.py) | Modificado | Se añadió `test_technical_diagnosis_and_resolution_notes_crud_and_pdf` validando creación por defecto, guardado/actualización `PATCH` por técnico asignado y admin, rechazo `403` a técnico ajeno y renderizado condicional en HTML/PDF. |

### Frontend (`frontend/src/`)

| Archivo | Estado | Descripción del cambio |
| :--- | :---: | :--- |
| [CameraCapture.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/CameraCapture.tsx) | Modificado | Migración de `<input className="hidden">` + `.click()` programático a `<input className="peer sr-only">` con IDs únicos (`useId()`) y disparo nativo mediante `<label htmlFor={...}>`, además de props opcionales `showTagSelector` y `emptyHint` (100% retrocompatible con `EvidenceSignatureStep.tsx`). |
| [NewWorkshopOrderModal.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/NewWorkshopOrderModal.tsx) | Modificado | Eliminación del `onClick={(e) => e.stopPropagation()}` en la tarjeta del portal (sustituido por verificación `e.target === e.currentTarget` en el backdrop), activación de `showTagSelector={false}` y aclaración explícita de que diagnóstico, cotización y fotos de diagnóstico/entrega se gestionan en el detalle de la orden (sin jerga técnica como `INTAKE`). |
| [WorkshopPhotoGallerySection.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/detail/WorkshopPhotoGallerySection.tsx) | Modificado | Uso de `showTagSelector={false}` y `emptyHint` contextualizado a la categoría activa (`Ingreso`, `Diagnóstico` o `Entrega`), manteniendo intacta la captura directa con cámara trasera y carga manual desde galería. |
| [workshop.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/types/workshop.ts) | Modificado | Se agregaron `technical_diagnosis` y `resolution_notes` a `WorkshopOrder`, `WorkshopOrderDetail` y `CreateWorkshopOrderPayload` (heredado por `UpdateWorkshopOrderPayload`). |
| [WorkshopDiagnosisSection.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/detail/WorkshopDiagnosisSection.tsx) | **Creado** | Nueva sección **«Diagnóstico y Resolución del Técnico»** con guardado independiente, indicador de cambios sin guardar, botón de descarte y vista de solo lectura cuando la orden está `DELIVERED` o el usuario no tiene permiso de edición. |
| [WorkshopOrderDetailPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/WorkshopOrderDetailPage.tsx) | Modificado | Integración de `WorkshopDiagnosisSection` inmediatamente encima de `WorkshopItemsTable` con estado de guardado independiente `savingDiagnosis` y feedback dedicado. |
| [WorkshopEquipmentCard.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/detail/WorkshopEquipmentCard.tsx) | Modificado | Ajuste de la etiqueta `Observaciones generales / Diagnóstico` a `Observaciones generales` para evitar ambigüedad frente a la nueva sección técnica dedicada. |
| [WorkshopOrderCard.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopOrderCard.tsx) | Modificado | Se agregó la acción explícita **«Abrir orden / Cotizar →»** en el pie de cada tarjeta Kanban con navegación directa a `/workshop/:id` y objetivo táctil de `44px` en móvil. |

### Documentación

| Archivo | Estado | Descripción |
| :--- | :---: | :--- |
| [05-fase5-ajustes-post-pruebas.md](file:///home/david/workspace/python/bitacora-pwa/docs/workshop/05-fase5-ajustes-post-pruebas.md) | **Creado** | Reporte técnico completo de cambios, causa raíz y evidencias de validación de la Fase 5. |

---

## 2. Diagnóstico y Corrección de Cámara Nativa en Móvil (`CameraCapture`)

### Comparativa entre invocaciones

| Aspecto | `EvidenceSignatureStep.tsx` (Bitácoras) | `NewWorkshopOrderModal.tsx` (Recepción Taller) | `WorkshopPhotoGallerySection.tsx` (Detalle Taller) |
| :--- | :--- | :--- | :--- |
| Contenedor DOM | `<section>` estándar dentro de `#root` | `createPortal(..., document.body)` + `<form>` + `fixed` scroll | Panel condicional `{showUploader && ...}` dentro de `<article>` |
| Interceptación de clic | Ninguna | Backdrop `onClick={requestClose}` + contenedor `onClick={(e) => e.stopPropagation()}` | Ninguna en padre, pero dependía del `.click()` programático sobre input `display: none` |
| Atributos de `<input>` previos | `className="hidden"` (`display: none`), sin `id`, disparado por `ref.current?.click()` | Igual (mismo `CameraCapture.tsx`) | Igual (mismo `CameraCapture.tsx`) |

### Causa raíz exacta

1. **`display: none` (`className="hidden"`) + disparo programático `.click()`:** En `CameraCapture.tsx`, ambos `<input type="file">` se ocultaban con `className="hidden"` (`display: none`), sin `id`, y se activaban indirectamente desde `<button onClick={() => cameraInputRef.current?.click()}>`. En navegadores móviles (especialmente **iOS Safari / PWA standalone** y varios navegadores/WebViews de **Android**), retirar el `<input>` del árbol de render con `display: none` e invocar `.click()` de forma programática dentro de un handler sintético de React —sobre todo dentro de un portal montado en `document.body` (`NewWorkshopOrderModal.tsx`) o un panel montado dinámicamente (`WorkshopPhotoGallerySection.tsx`)— degrada o rompe la cadena de activación confiable del usuario (*user activation*), provocando que el navegador ignore `capture="environment"` (abriendo el selector genérico de archivos) o bloquee la apertura.
2. **Interceptación de eventos dentro del modal/portal:** En `NewWorkshopOrderModal.tsx`, la tarjeta del modal utilizaba `onClick={(e) => e.stopPropagation()}` para evitar que los clics internos cerraran el modal mediante el `onClick={requestClose}` del backdrop.
3. **Ausencia de IDs únicos por instancia:** Al no asociar `<label htmlFor={...}>` con `useId()`, no se aprovechaba la activación nativa HTML ni se garantizaba aislamiento de identificadores en caso de coexistir múltiples instancias.

### Solución aplicada

- En [CameraCapture.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/CameraCapture.tsx):
  - Se generan IDs únicos por instancia mediante `useId()` (`${instanceId}-camera` y `${instanceId}-gallery`).
  - Se reemplazó `className="hidden"` por `className="peer sr-only"` (oculto visualmente pero presente en el árbol de render y accesibilidad).
  - El botón **«Tomar foto»** pasó a ser un **`<label htmlFor={cameraInputId}>`** nativo enlazado al `<input type="file" accept="image/*" capture="environment" />` (sin `multiple`), garantizando activación nativa directa de la cámara trasera del móvil sin intermediación JS `.click()`.
  - El botón **«Desde galería»** (y el enlace de recuperación **«Abrir galería»**) pasó a ser un **`<label htmlFor={galleryInputId}>`** nativo enlazado a `<input type="file" accept="image/*" multiple />` (sin `capture`).
  - Se mantuvo accesibilidad por teclado (`peer-focus-visible:ring-2 peer-focus-visible:ring-focus`) y estado deshabilitado durante compresión (`disabled={compressing}` + `aria-disabled={compressing}`).
  - Se añadió `showTagSelector?: boolean` (por defecto `true`, preservando al 100% el comportamiento en `EvidenceSignatureStep.tsx`) y `emptyHint?: string` para evitar mostrar etiquetas ajenas (`Antes / Después / Evidencia`) dentro de Taller.
- En [NewWorkshopOrderModal.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/NewWorkshopOrderModal.tsx):
  - Se eliminó `onClick={(e) => e.stopPropagation()}` del contenedor del modal y se reemplazó el manejador del backdrop por `if (e.target === e.currentTarget) requestClose()`, eliminando cualquier bloqueo de propagación dentro del portal.

---

## 3. Campos de Diagnóstico Técnico y Resolución (Backend + Frontend + PDF)

### Modelo y migración `0002`
- Se añadieron a `WorkshopOrder` en [models.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/models.py):
  - `technical_diagnosis = models.TextField("Diagnóstico técnico", blank=True, default="")`
  - `resolution_notes = models.TextField("Trabajo realizado / Resolución", blank=True, default="")`
- Se generó y aplicó únicamente la migración de `workshop`:
  - [0002_workshoporder_resolution_notes_and_more.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/migrations/0002_workshoporder_resolution_notes_and_more.py) (`Applying workshop.0002_workshoporder_resolution_notes_and_more... OK`).
- Ambos campos quedaron expuestos para lectura y escritura en `WorkshopOrderDetailSerializer` ([serializers.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/serializers.py)).

### Detalle de la Orden (Frontend)
- Se añadieron `technical_diagnosis` y `resolution_notes` a los tipos en [workshop.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/types/workshop.ts).
- Se creó [WorkshopDiagnosisSection.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/detail/WorkshopDiagnosisSection.tsx) y se montó en [WorkshopOrderDetailPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/WorkshopOrderDetailPage.tsx) justo encima de `WorkshopItemsTable`:
  - Editable por el técnico asignado o por `ADMIN` mientras la orden no esté en estado `DELIVERED`.
  - Cuenta con botón independiente **«Guardar diagnóstico»**, botón **«Descartar»** cuando hay cambios pendientes, badge de estado (`Cambios sin guardar` / `Guardado` / `Solo lectura`) y campos `.field-input` compatibles con protección anti-zoom en móvil (`16px`).

### Boleta Imprimible PDF
- En [pdf.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/pdf.py) y [workshop_order_pdf.html](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/templates/workshop/workshop_order_pdf.html), si `technical_diagnosis` o `resolution_notes` contienen texto no vacío, se renderiza la sección **«Diagnóstico Técnico y Resolución»** justo antes de **«Trabajos / Piezas de Repuesto»**. Si ambos están vacíos (por ejemplo en la boleta impresa al momento de recepción), el bloque se omite por completo para conservar la compacidad de la hoja carta.

---

## 4. Mejoras de Acceso al Detalle/Cotización en Kanban y Recepción

- **Tarjeta Kanban ([WorkshopOrderCard.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopOrderCard.tsx)):** Se incorporó en el pie de la tarjeta un enlace explícito y de ancho completo **«Abrir orden / Cotizar →»** dirigido a `/workshop/:id` (`draggable={false}`, `min-h-[44px]` en móvil y `min-h-[34px]` en escritorio), haciendo inmediato el punto de entrada para documentar diagnóstico, agregar repuestos/costos y subir fotos de diagnóstico o entrega.
- **Modal de Recepción ([NewWorkshopOrderModal.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/NewWorkshopOrderModal.tsx)):** Se verificó la ausencia total de textos técnicos como `(INTAKE)` en toda la interfaz y se actualizó la nota bajo la captura fotográfica aclarando explícitamente que el diagnóstico técnico, la cotización de trabajos/repuestos y las fotografías de diagnóstico o entrega se gestionan dentro del detalle de la orden.

---

## 5. Evidencia de Validación y Cero Impacto

### 5.1 Suite de Pruebas de Backend (`logs`, `reports`, `workshop`)

Comando ejecutado: `docker compose exec -T backend python manage.py test logs reports workshop -v 2`

```text
Found 23 test(s).
...
  Applying workshop.0001_initial... OK
  Applying workshop.0002_workshoporder_resolution_notes_and_more... OK
System check identified no issues (0 silenced).
...
test_code128_barcode_svg_generation (workshop.tests.WorkshopAPITests.test_code128_barcode_svg_generation) ... ok
test_create_order_and_automatic_correlative_and_barcode (workshop.tests.WorkshopAPITests.test_create_order_and_automatic_correlative_and_barcode) ... ok
test_filters_and_search_on_orders_list (workshop.tests.WorkshopAPITests.test_filters_and_search_on_orders_list) ... ok
test_items_crud_recalculates_total_amount (workshop.tests.WorkshopAPITests.test_items_crud_recalculates_total_amount) ... ok
test_order_pdf_endpoint_renders_valid_pdf_and_enforces_permissions (workshop.tests.WorkshopAPITests.test_order_pdf_endpoint_renders_valid_pdf_and_enforces_permissions) ... ok
test_permissions_roles_and_multi_tenant_isolation (workshop.tests.WorkshopAPITests.test_permissions_roles_and_multi_tenant_isolation) ... ok
test_photos_upload_delete_and_cover_photo_in_kanban_list (workshop.tests.WorkshopAPITests.test_photos_upload_delete_and_cover_photo_in_kanban_list) ... ok
test_status_change_creates_history_and_handles_delivery (workshop.tests.WorkshopAPITests.test_status_change_creates_history_and_handles_delivery) ... ok
test_technical_diagnosis_and_resolution_notes_crud_and_pdf (workshop.tests.WorkshopAPITests.test_technical_diagnosis_and_resolution_notes_crud_and_pdf) ... ok

----------------------------------------------------------------------
Ran 23 tests in 42.779s

OK
```

| App | Tests | Resultado |
| :--- | :---: | :---: |
| `logs` | 10 | `OK` |
| `reports` | 4 | `OK` |
| `workshop` | 9 | `OK` |
| **Total** | **23** | **OK (0 fallos, 0 errores)** |

### 5.2 Build de Producción de Frontend

Comando ejecutado: `docker compose build frontend` (`npm run build` → `tsc -b && vite build`)

```text
> bitacora-pwa-frontend@1.0.0 build
> tsc -b && vite build

✓ built in 7.37s

PWA v0.21.2
precache  13 entries (1151.66 KiB)
  dist/sw.js
  dist/workbox-e5929aca.js

✔ Image bitacora-pwa-frontend Built (22.9s)
```

- **Resultado:** `exit code 0` · 0 errores de TypeScript (`tsc -b`), 0 errores de Vite/PWA.

### 5.3 Confirmación de Cero Impacto (`git diff --stat`)

```text
 backend/workshop/models.py                         |   8 +
 backend/workshop/pdf.py                            |   2 +
 backend/workshop/serializers.py                    |   2 +
 .../templates/workshop/workshop_order_pdf.html     |  29 +++
 backend/workshop/tests.py                          | 119 ++++++++++
 frontend/src/components/CameraCapture.tsx          | 243 ++++++++++++---------
 .../features/workshop/NewWorkshopOrderModal.tsx    |  11 +-
 .../src/features/workshop/WorkshopOrderCard.tsx    |  16 ++
 .../workshop/detail/WorkshopEquipmentCard.tsx      |   4 +-
 .../detail/WorkshopPhotoGallerySection.tsx         |   2 +
 frontend/src/pages/WorkshopOrderDetailPage.tsx     |  42 +++-
 frontend/src/types/workshop.ts                     |   6 +
 12 files changed, 369 insertions(+), 115 deletions(-)
```

Archivos nuevos sin seguimiento aún:
- `backend/workshop/migrations/0002_workshoporder_resolution_notes_and_more.py`
- `frontend/src/features/workshop/detail/WorkshopDiagnosisSection.tsx`
- `docs/workshop/05-fase5-ajustes-post-pruebas.md`

Verificación explícita: `git diff --stat -- backend/logs backend/reports` devolvió salida vacía (**0 archivos modificados en `backend/logs/` y `backend/reports/`**).
