# Fase 8 — Widget de Resumen de Taller Interno en el Tablero Operativo

Documento de cierre de la **Fase 8** del módulo de **Taller Interno (`/workshop`)** en TRAZIX. Detalla la creación del endpoint agregado ligero `GET /api/workshop/orders/summary/` y la integración del widget **`WorkshopSummaryWidget`** en el Tablero Operativo (`DashboardPage.tsx`), conservando intactos los flujos offline-first de bitácoras de campo y asignaciones.

---

## 1. Resumen Ejecutivo

- **Backend ligero en una sola consulta SQL:** Se agregó la acción `GET /api/workshop/orders/summary/` en `WorkshopOrderViewSet`, evitando descargar la lista completa de órdenes al cargar el Tablero Operativo.
- **Visibilidad por rol y aislamiento multi-tenant:**
  - `ADMIN` y `RECEPTION` reciben el consolidado de toda su organización.
  - `TECHNICIAN` recibe únicamente las métricas correspondientes a las órdenes donde `assigned_technician=request.user`.
  - Usuarios de otra organización permanecen estrictamente aislados vía `get_queryset()`.
- **Integración nativa en el Tablero Operativo (Console + Operate mode):** `WorkshopSummaryWidget.tsx` se ubicó inmediatamente debajo de `DashboardKpiStrip` y antes de la grilla de bitácoras/actividad, sin desplazar ni alterar `SyncQueueAlert`, `NextAssignmentCard`, `DraftsBanner`, `DashboardKpiStrip`, `ServiceLogList`, `ServiceLogTimeline` ni `TechnicianActivityPanel`.
- **Resiliencia offline y zero-CLS:** Incluye skeleton compacto con dimensiones equivalentes al estado cargado y degradación silenciosa cuando no hay conectividad, actualizando automáticamente los KPIs al reconectar.

---

## 2. Archivos Creados y Modificados

### 2.1 Backend (`backend/workshop/`)

| Archivo | Acción | Cambios realizados |
| :--- | :---: | :--- |
| [permissions.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/permissions.py) | Modificado | Re-exporta `is_org_admin_or_reception` desde `logs.permissions` para el alcance de roles en `WorkshopOrderViewSet`. |
| [views.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/views.py) | Modificado | Se optimizó `get_queryset()` para omitir `select_related`/`prefetch_related` en la acción `summary` (manteniendo el filtro por `organization`) y se agregó `@action(detail=False, methods=["get"], url_path="summary")` con una sola consulta agregada (`Count` / `Sum` con filtros `Q`). |
| [tests.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/tests.py) | Modificado | Se añadió `test_workshop_orders_summary_endpoint_by_role_and_tenant` cubriendo autenticación (`401`), usuario sin organización (`403`), consolidado `ADMIN`/`RECEPTION`, alcance por técnico asignado (`TECHNICIAN`), exclusión de órdenes `CANCELLED`/mes anterior y aislamiento multi-tenant. |

### 2.2 Frontend (`frontend/src/`)

| Archivo | Acción | Cambios realizados |
| :--- | :---: | :--- |
| [workshop.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/types/workshop.ts) | Modificado | Se agregó la interfaz tipada `WorkshopSummary`. |
| [workshopApi.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/workshopApi.ts) | Modificado | Se agregó `fetchWorkshopSummary(signal?: AbortSignal)` apuntando a `GET /api/workshop/orders/summary/`. |
| [WorkshopSummaryWidget.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/dashboard/WorkshopSummaryWidget.tsx) | Creado | Widget compacto de resumen de taller con estética **Console** (`.surface-card`, `.measured`, retícula hairline `gap-px bg-rule`, modo claro/oscuro), skeleton sin CLS y manejo offline/error silencioso. |
| [DashboardPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx) | Modificado | Integración de `<WorkshopSummaryWidget isAdmin={d.isAdmin} isOnline={d.isOnline} />` debajo de `DashboardKpiStrip`. |

### 2.3 Documentación (`docs/workshop/`)

| Archivo | Acción | Contenido |
| :--- | :---: | :--- |
| [08-fase8-widget-taller-dashboard.md](file:///home/david/workspace/python/bitacora-pwa/docs/workshop/08-fase8-widget-taller-dashboard.md) | Creado | Documentación técnica, diseño UI/UX y evidencia de validación de la Fase 8. |

---

## 3. Endpoint `GET /api/workshop/orders/summary/`

### 3.1 Autorización y alcance

- **Permisos:** `[IsAuthenticated, HasOrganization, IsWorkshopOrderAuthorized]`
  - Sin JWT → `401 Unauthorized`
  - Usuario sin organización → `403 Forbidden`
- **Aislamiento multi-tenant:** Obtiene la base desde `self.get_queryset()` (`WorkshopOrder.objects.filter(organization=user.organization)`).
- **Filtro por rol:**
  - `ADMIN` (o superusuario) y `RECEPTION`: incluyen todas las órdenes de su organización.
  - `TECHNICIAN`: aplica `.filter(assigned_technician=request.user)`.

### 3.2 Cálculo agregado en una sola consulta

La acción ejecuta un único `qs.aggregate(...)` con expresiones `Count` y `Sum` condicionadas por `Q`:

- **Estados activos (`active_q`):** `NEW`, `IN_PROGRESS`, `PENDING_APPROVAL`, `READY_FOR_DELIVERY` (excluye `DELIVERED` y `CANCELLED`).
- **Urgentes activas (`urgent_active_count`):** `active_q & Q(is_urgent=True)`.
- **Entregadas en el mes calendario actual (`delivered_this_month_q`):** órdenes en estado `DELIVERED` cuyo `delivered_at` cae en `[month_start, next_month_start)` en zona horaria local (`timezone.localtime(timezone.now())`), con respaldo a `updated_at` únicamente si `delivered_at` es `NULL`.
- **Montos en Quetzales:** `active_total_amount` y `delivered_this_month_amount` se cuantizan a 2 decimales (`ROUND_HALF_UP`) y se serializan como cadenas decimales exactas (`"0.00"`), consistentes con `WorkshopOrder.total_amount`.

### 3.3 Ejemplo de respuesta JSON (`200 OK`)

```json
{
  "active_count": 4,
  "new_count": 1,
  "in_progress_count": 1,
  "pending_approval_count": 1,
  "ready_for_delivery_count": 1,
  "urgent_active_count": 2,
  "delivered_this_month_count": 2,
  "active_total_amount": "1075.50",
  "delivered_this_month_amount": "1250.25"
}
```

---

## 4. Diseño e Integración de `WorkshopSummaryWidget.tsx`

### 4.1 Sistema de diseño Console y jerarquía visual

- **Contenedor principal:** `.surface-card overflow-hidden` con barra de encabezado `bg-paper-3/60 border-b border-rule`, replicando el lenguaje visual de `TechnicianActivityPanel` y `ServiceLogList` en modo claro (`paper`) y oscuro (`graphite`).
- **Encabezado:**
  - Ícono `Wrench` en insignia `rounded-pill` (`border-accent/30 bg-accent-soft text-accent`).
  - Título **«Taller Interno»** (sin kicker/eyebrow redundante) y subtítulo sensible al rol:
    - `ADMIN`: **«Resumen de órdenes activas»**
    - `TECHNICIAN`: **«Tus órdenes asignadas»**
  - Botón secundario **«Ir al Taller»** con ícono `ArrowRight` enlazando a `/workshop` (`min-h-[44px]` en móvil, `sm:min-h-[34px]` en escritorio).
- **Cuatro mini KPIs en retícula hairline (`grid-cols-2 gap-px bg-rule lg:grid-cols-4`, sin tarjetas anidadas):**
  1. **Activas:** conteo total en `.measured` (`tabular-nums slashed-zero`), pill semántica de urgencia (`border-bad/35 bg-bad-soft text-bad`) solo si `urgent_active_count > 0`, y desglose compacto (`nuevas · en proc. · pend.`) con `title` descriptivo completo.
  2. **Listas para entrega:** `ready_for_delivery_count` destacado en `text-ok` cuando hay equipos esperando retiro.
  3. **Entregadas (mes):** `delivered_this_month_count` del mes calendario en curso.
  4. **Facturación taller (mes):** `delivered_this_month_amount` formateado en Quetzales (`formatQuetzales`) junto al total acumulado en órdenes activas (`active_total_amount`) como dato secundario.

### 4.2 Ubicación en `DashboardPage.tsx`

El widget se inserta entre `DashboardKpiStrip` y el contenedor `grid-cols-1 xl:grid-cols-12` (filtros, lista/línea de tiempo de bitácoras y panel lateral de actividad de técnicos):

- No desplaza `DashboardHeader`, `SyncQueueAlert`, `NextAssignmentCard`, `DraftsBanner` ni `DashboardKpiStrip`.
- Dispone del ancho completo tanto para `ADMIN` como para `TECHNICIAN`, evitando truncamientos en cifras monetarias (`Q`).
- Nota: el rol `RECEPTION` continúa redirigido directamente a `/workshop` mediante `FieldOpsRoute` (Fase 7), por lo que no accede al Tablero Operativo de bitácoras.

### 4.3 Estados de carga (zero-CLS) y comportamiento Offline

- **Carga inicial online (`isLoading && !summary`):** renderiza la misma cabecera y 4 celdas hairline con bloques `animate-pulse motion-reduce:animate-none` de alturas equivalentes al contenido final, evitando cualquier salto de layout (CLS).
- **Apertura sin conexión (`!isOnline && !summary`):** no dispara peticiones fallidas ni errores en consola; muestra la insignia **«Sin conexión»** en la cabecera y un aviso discreto indicando que el resumen se actualizará automáticamente al reconectar.
- **Pérdida de conexión tras cargar datos (`!isOnline && summary`):** conserva visibles las últimas métricas obtenidas junto a la insignia **«Sin conexión»**.
- **Reconexión automática:** al pasar `isOnline` a `true`, el `useEffect` ejecuta una carga cancelable con `AbortController` sin parpadeo ni pérdida del layout.
- **Error temporal de red/API online (`isOnline && hasError && !summary`):** muestra un mensaje calmado dentro del bloque del widget con un botón compacto **«Reintentar»**, sin afectar en ningún caso las bitácoras ni la cola offline del Dashboard.

---

## 5. Evidencia de Validación

### 5.1 Tests de Backend

Comando ejecutado:

```bash
docker compose exec -T backend python manage.py test logs reports workshop -v 2
```

Resultado:

```text
Found 26 test(s).
System check identified no issues (0 silenced).
...
test_code128_barcode_svg_generation (workshop.tests.WorkshopAPITests.test_code128_barcode_svg_generation) ... ok
test_create_order_and_automatic_correlative_and_barcode (workshop.tests.WorkshopAPITests.test_create_order_and_automatic_correlative_and_barcode) ... ok
test_filters_and_search_on_orders_list (workshop.tests.WorkshopAPITests.test_filters_and_search_on_orders_list) ... ok
test_items_crud_recalculates_total_amount (workshop.tests.WorkshopAPITests.test_items_crud_recalculates_total_amount) ... ok
test_order_pdf_endpoint_renders_valid_pdf_and_enforces_permissions (workshop.tests.WorkshopAPITests.test_order_pdf_endpoint_renders_valid_pdf_and_enforces_permissions) ... ok
test_permissions_roles_and_multi_tenant_isolation (workshop.tests.WorkshopAPITests.test_permissions_roles_and_multi_tenant_isolation) ... ok
test_photos_upload_delete_and_cover_photo_in_kanban_list (workshop.tests.WorkshopAPITests.test_photos_upload_delete_and_cover_photo_in_kanban_list) ... ok
test_reception_role_workshop_permissions_matrix (workshop.tests.WorkshopAPITests.test_reception_role_workshop_permissions_matrix) ... ok
test_status_change_creates_history_and_handles_delivery (workshop.tests.WorkshopAPITests.test_status_change_creates_history_and_handles_delivery) ... ok
test_technical_diagnosis_and_resolution_notes_crud_and_pdf (workshop.tests.WorkshopAPITests.test_technical_diagnosis_and_resolution_notes_crud_and_pdf) ... ok
test_workshop_orders_summary_endpoint_by_role_and_tenant (workshop.tests.WorkshopAPITests.test_workshop_orders_summary_endpoint_by_role_and_tenant) ... ok

----------------------------------------------------------------------
Ran 26 tests in 49.308s

OK
```

### 5.2 Build de Frontend

Comando ejecutado:

```bash
docker compose build frontend
```

Resultado:

```text
> bitacora-pwa-frontend@1.0.0 build
> tsc -b && vite build

✓ 1784 modules transformed.
✓ built in 5.70s
PWA v0.21.2
  dist/sw.js
  dist/workbox-e5929aca.js

[+] build 1/1
 ✔ Image bitacora-pwa-frontend Built                                       20.8s
```

### 5.3 Resumen de Cambios (`git diff --stat`)

```text
 backend/workshop/permissions.py      |   8 +-
 backend/workshop/tests.py            | 218 +++++++++++++++++++++++++++++++++++
 backend/workshop/views.py            |  93 ++++++++++++++-
 frontend/src/pages/DashboardPage.tsx |   3 +
 frontend/src/services/workshopApi.ts |  11 ++
 frontend/src/types/workshop.ts       |  12 ++
 6 files changed, 338 insertions(+), 7 deletions(-)
```

Archivos nuevos incorporados en esta fase:
- `frontend/src/features/dashboard/WorkshopSummaryWidget.tsx`
- `docs/workshop/08-fase8-widget-taller-dashboard.md`
