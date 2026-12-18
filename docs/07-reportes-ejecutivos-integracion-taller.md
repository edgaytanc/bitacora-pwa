# Fase 10: Integración del Módulo de Taller en Reportes Ejecutivos (Backend, Frontend, PDF y CSV)

> Documentación técnica de la **Fase 10**: unificación de **Servicio en Sitio** (`ServiceLog`) y **Taller Interno** (`WorkshopOrder`) dentro del Reporte Ejecutivo (`GET /api/v1/reports/executive/`), sus exportaciones PDF/CSV y la vista de Reportes Ejecutivos bajo el sistema de diseño **Console** (`tokens.css`, modo claro y oscuro).

---

## 1. Archivos Creados y Modificados

### Backend

| Archivo | Acción | Propósito |
| :--- | :---: | :--- |
| `backend/reports/views.py` | Modificado | Se incorporó el filtro `channel` (`ALL` \| `FIELD` \| `WORKSHOP`, con validación `400` para valores inválidos), filtrado timezone-aware sobre `ServiceLog.started_at` y `WorkshopOrder.created_at`, aislamiento por `request.user.organization`, unificación de métricas en `summary`, `by_client`, `by_technician` y `by_workshop_status`, además de registros unificados para PDF y CSV (con columna `Canal`, `Monto Taller (Q)` y saneamiento `_sanitize_csv_cell`). |
| `backend/reports/tasks.py` | Modificado | Se actualizó `render_executive_report_pdf()` para propagar `channel`, `channel_label`, `by_workshop_status` y la lista unificada de `records` hacia la plantilla PDF y su pie de página dinámico. |
| `backend/reports/templates/reports/executive_report_pdf.html` | Modificado | Se actualizó el encabezado, resumen de filtros y pie de página con el canal seleccionado (`Todos (Sitio + Taller)`, `Servicio en Sitio` o `Taller Interno`); se agregaron KPIs de taller (órdenes, entregadas, monto en `Q`), tabla de estados de taller, tablas unificadas **Por Técnico** y **Por Cliente** (`En sitio`, `En taller`, `Total`, `Facturación Taller (Q)`), y detalle de registros con columna `Canal` y folios `#A1001` con monto en `Q`. |
| `backend/reports/tests.py` | Modificado | Se añadieron las pruebas `test_executive_report_phase10_unifies_field_and_workshop_channels` y `test_executive_report_phase10_pdf_and_csv_include_workshop_and_sanitize`, validando `channel=ALL/FIELD/WORKSHOP`, `400` en canal inválido, `403` para `TECHNICIAN`/`RECEPTION`, aislamiento multi-tenant, cruce de clientes/técnicos entre canales, totales en `Q`, filtrado `tz` en taller y exportaciones PDF/CSV con saneamiento anti CSV Injection. |

### Frontend

| Archivo | Acción | Propósito |
| :--- | :---: | :--- |
| `frontend/src/features/reports/WorkshopStatusBreakdownBar.tsx` | **Creado** | Componente **Console** que muestra la distribución proporcional por los 6 estados de Taller Interno (`NEW`, `IN_PROGRESS`, `PENDING_APPROVAL`, `READY_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`) con conteos, porcentajes y montos en `Q`. |
| `frontend/src/types/index.ts` | Modificado | Se agregó `ExecutiveReportChannel`, `EXECUTIVE_CHANNEL_LABELS`, `ExecutiveWorkshopStatusRow` y se ampliaron `ExecutiveReportFilters`, `ExecutiveReportSummary`, `ExecutiveClientRow`, `ExecutiveTechnicianRow` y `ExecutiveReportResponse` manteniendo retrocompatibilidad. |
| `frontend/src/services/api.ts` | Modificado | Se envió el parámetro `channel` en `cleanReportParams()` y se registró la etiqueta legible `channel: 'Canal'` en `API_FIELD_LABELS`. |
| `frontend/src/features/reports/types.ts` | Modificado | Se ampliaron las claves de ordenamiento `TechnicianSortKey` y `ClientSortKey` (`total_count`, `field_count`, `workshop_count`, `workshop_amount`, `last_activity`). |
| `frontend/src/features/reports/useExecutiveReport.ts` | Modificado | Se sincronizó el selector `channel` con la URL (`?channel=ALL\|FIELD\|WORKSHOP`), se limpiaron automáticamente los filtros exclusivos de campo (`status`, `service_type`) al cambiar a `WORKSHOP`, se agregó chip de alcance para `channel` y se preservó el canal activo en filtros por cliente/técnico. |
| `frontend/src/features/reports/ReportsFiltersBar.tsx` | Modificado | Se incorporó el selector segmentado **Todos \| En sitio \| Taller** (`role="group"`) sincronizado con la URL y deshabilitación semántica de `Estado (En sitio)` y `Tipo de servicio` cuando `channel === 'WORKSHOP'`. |
| `frontend/src/features/reports/ReportsHeader.tsx` | Modificado | Se actualizó el subtítulo dinámico según el canal activo y se reemplazó `totalLogs` por `totalServices` para habilitar descargas PDF/CSV cuando existan órdenes de taller. |
| `frontend/src/features/reports/ReportsKpiStrip.tsx` | Modificado | Se rediseñó la franja `.panels` para mostrar el volumen combinado (`total_services`), desglose **En sitio** vs **En taller** y la métrica **Facturación Taller (`Q`)** (total y entregado) siempre que `channel !== 'FIELD'`. |
| `frontend/src/features/reports/ClientBreakdownSection.tsx` | Modificado | Se añadieron columnas/badges con tipografía `.measured` para **En sitio**, **En taller**, **Total** y **Facturación Taller (`Q`)**, ordenamientos dedicados, filtrado por cliente preservando el canal activo y enlaces de drill-down a **Sitio** y **Taller**. |
| `frontend/src/features/reports/TechnicianBreakdownSection.tsx` | Modificado | Se añadieron columnas/badges `.measured` para **En sitio**, **En taller** (con entregas de taller) y **Total**, ordenamientos por canal, filtrado por técnico preservando el canal activo y drill-down hacia **Sitio** y **Taller**. |
| `frontend/src/features/reports/ReportsStatusBanners.tsx` | Modificado | Se actualizó el aviso offline (`role="status"`) indicando que el cálculo local cubre únicamente **Servicio en Sitio** y que los datos de **Taller Interno** requieren conexión a internet. |
| `frontend/src/features/reports/offlineReportAggregator.ts` | Modificado | Se actualizó el agregador local para respetar `channel` (excluyendo bitácoras cuando `channel === 'WORKSHOP'`) y retornar el esquema completo de Fase 10 con contadores de taller en `0` y `by_workshop_status` inicializado. |
| `frontend/src/features/reports/StatusBreakdownBar.tsx` | Modificado | Se precisó el título a **Distribución por Estado (En sitio)** para distinguirlo claramente de la banda de Taller Interno. |
| `frontend/src/features/reports/ServiceTypeBreakdown.tsx` | Modificado | Se precisó el título a **Desglose por Tipo de Servicio (En sitio)**. |
| `frontend/src/features/reports/ReportsEmptyOrErrorState.tsx` | Modificado | Se actualizó el copy de estados vacíos para reflejar servicios de ambos canales con accesos directos a **Nueva bitácora** e **Ir a Taller**. |
| `frontend/src/features/reports/useExecutiveExport.ts` | Modificado | Se ajustó la guardia de exportación para validar `totalServices` en lugar de únicamente `totalLogs`. |
| `frontend/src/pages/ExecutiveReportsPage.tsx` | Modificado | Se orquestó el renderizado condicional de `StatusBreakdownBar`, `WorkshopStatusBreakdownBar`, `ServiceTypeBreakdown`, `ReportsKpiStrip` y `ReportsHeader` en función del canal activo. |
| `docs/07-reportes-ejecutivos-integracion-taller.md` | **Creado** | Documentación técnica de cierre de la Fase 10. |

---

## 2. Contrato Actualizado de `GET /api/v1/reports/executive/`

### Parámetros de consulta

| Parámetro | Obligatorio | Valores / Formato | Descripción |
| :--- | :---: | :--- | :--- |
| `channel` | No | `ALL` (default), `FIELD`, `WORKSHOP` | Selecciona el canal incluido en el reporte. Devuelve `400 Bad Request` si recibe un valor distinto. |
| `date_from` | No | `YYYY-MM-DD` | Límite inferior timezone-aware aplicado sobre `ServiceLog.started_at` y `WorkshopOrder.created_at`. |
| `date_to` | No | `YYYY-MM-DD` | Límite superior inclusivo (rango sargable `< date_to + 1 día`) en `tz`. |
| `tz` | No | Zona horaria IANA (ej. `America/Guatemala`) | Zona horaria para límites de fecha y formateo de exportación. |
| `client` | No | UUID | Filtra simultáneamente `ServiceLog.client_id` y `WorkshopOrder.client_id`. |
| `technician` | No | UUID | Filtra simultáneamente `ServiceLog.technician_id` y `WorkshopOrder.assigned_technician_id`. |
| `status` | No | Estado de `ServiceLog` o `WorkshopOrder` | Filtra por estado específico del canal correspondiente. |
| `service_type` | No | `PREVENTIVE`, `CORRECTIVE`, `INSTALLATION`, `SURVEY` | Aplica sobre `ServiceLog` (excluye órdenes de taller en el corte filtrado). |
| `export` | No | `json` (default), `csv`, `pdf` | Formato de salida. Devuelve `400` ante valores inválidos. |

### Seguridad y aislamiento

- **Permisos:** Exclusivo para `ADMIN` (`IsAuthenticated`, `HasOrganization`, `IsOrganizationAdmin`). Los roles `TECHNICIAN` y `RECEPTION` reciben `403 Forbidden` en todos los canales y formatos (`json`, `csv`, `pdf`).
- **Multi-tenant:** Todas las consultas a `ServiceLog` y `WorkshopOrder` están estrictamente aisladas por `organization=request.user.organization`.

### Ejemplo de respuesta JSON (`channel=ALL`)

```json
{
  "organization": {
    "id": "8e1e2f90-4a80-4e3f-8b1a-77a5c8a1f001",
    "name": "Servicios Industriales Demo S.A.",
    "tax_id": "SID250101XYZ"
  },
  "generated_at": "2026-12-18T06:10:00.123456+00:00",
  "filters": {
    "channel": "ALL",
    "date_from": "2026-12-01",
    "date_to": "2026-12-18",
    "technician": null,
    "client": null,
    "status": null,
    "service_type": null
  },
  "summary": {
    "total_logs": 1,
    "closed_or_signed": 1,
    "open_or_pending": 0,
    "signed_count": 1,
    "closed_count": 0,
    "draft_count": 0,
    "synced_count": 0,
    "completion_rate": 50.0,
    "active_clients_count": 2,
    "clients_served_count": 2,
    "technicians_active_count": 2,
    "total_services": 4,
    "field_logs_count": 1,
    "workshop_orders_count": 3,
    "workshop_delivered_count": 1,
    "workshop_open_count": 2,
    "workshop_urgent_count": 1,
    "workshop_total_amount": "1220.50",
    "workshop_delivered_amount": "750.50"
  },
  "by_client": [
    {
      "client_id": "1d4c9a11-7e55-4b10-91a3-01b2c3d4e5f6",
      "client_name": "Planta Norte S.A.",
      "is_active": true,
      "total_count": 3,
      "field_count": 1,
      "workshop_count": 2,
      "workshop_delivered_count": 1,
      "workshop_amount": "1070.50",
      "last_service_at": "2026-12-18T06:08:12+00:00",
      "total_logs": 1,
      "closed_or_signed": 1,
      "open_or_pending": 0,
      "last_activity": "2026-12-18T06:08:12+00:00",
      "last_activity_display": "18/12/2026 00:08"
    }
  ],
  "by_technician": [
    {
      "technician_id": "a7f20b9e-2f44-4201-9a11-9c8d7e6f5a4b",
      "username": "tech_reports",
      "technician_name": "Carlos Ramírez",
      "total_count": 3,
      "field_count": 1,
      "workshop_count": 2,
      "workshop_delivered_count": 1,
      "total_logs": 1,
      "closed_or_signed": 1,
      "open_or_pending": 0,
      "completion_rate": 66.7,
      "last_service_at": "2026-12-18T06:08:12+00:00",
      "last_activity": "2026-12-18T06:08:12+00:00",
      "last_activity_display": "18/12/2026 00:08"
    }
  ],
  "by_service_type": [
    {
      "service_type": "PREVENTIVE",
      "label": "Preventivo",
      "count": 1,
      "closed_or_signed": 1,
      "open_or_pending": 0,
      "percentage": 100.0
    }
  ],
  "by_status": [
    {
      "status": "SIGNED",
      "label": "Firmada",
      "count": 1,
      "percentage": 100.0
    }
  ],
  "by_workshop_status": [
    { "status": "NEW", "label": "Nuevo", "count": 1, "amount": "150.00", "percentage": 33.3 },
    { "status": "IN_PROGRESS", "label": "En progreso", "count": 1, "amount": "320.00", "percentage": 33.3 },
    { "status": "PENDING_APPROVAL", "label": "Pendiente confirmación", "count": 0, "amount": "0.00", "percentage": 0.0 },
    { "status": "READY_FOR_DELIVERY", "label": "Lista para entrega", "count": 0, "amount": "0.00", "percentage": 0.0 },
    { "status": "DELIVERED", "label": "Entregado", "count": 1, "amount": "750.50", "percentage": 33.3 },
    { "status": "CANCELLED", "label": "Cancelado", "count": 0, "amount": "0.00", "percentage": 0.0 }
  ]
}
```

---

## 3. Cambios en Exportaciones PDF, CSV e Interfaz

### Exportación PDF (`?export=pdf`)
- **Subtítulo, resumen de filtros y pie de página dinámicos:** Reflejan el canal seleccionado (`Todos (Sitio + Taller)`, `Servicio en Sitio` o `Taller Interno`).
- **KPIs adaptativos por canal:** En `ALL` y `WORKSHOP` se muestran órdenes totales, entregadas, urgentes y facturación acumulada/entregada en `Q` junto a las métricas de Servicio en Sitio.
- **Tablas unificadas:**
  - **Por Técnico:** `Técnico`, `En sitio`, `En taller`, `Total`, `Entregadas Taller` y `Última Actividad`.
  - **Por Cliente:** `Cliente`, `En sitio`, `En taller`, `Total`, `Facturación Taller (Q)` y `Última Actividad`.
  - **Detalle de Registros (hasta 200 más recientes):** Incluye columna `Canal` (`En sitio` / `Taller`), folios (`#0001` para campo, `#A1001` para taller), servicio o modelo del equipo, estado y monto (`Q`).

### Exportación CSV (`?export=csv`)
- Se añadieron las columnas **`Canal`** (`En sitio` / `Taller`) y **`Monto Taller (Q)`** junto a columnas unificadas (`Tipo de Servicio / Equipo`, `Firmado / Entregado A`, `Hallazgos / Falla Reportada`, `Trabajo Realizado / Resolución`).
- Todos los campos textuales de ambos canales pasan por `_sanitize_csv_cell` para neutralizar prefijos de fórmula (`=`, `+`, `-`, `@`, `\t`, `\r`).

### Interfaz Frontend (Sistema Console)
- **Selector segmentado de canal (`ReportsFiltersBar.tsx`):** `Todos` | `En sitio` | `Taller`, sincronizado bidireccionalmente con `?channel=ALL|FIELD|WORKSHOP`. Al elegir `Taller`, limpia y deshabilita los selectores exclusivos de bitácoras (`Estado (En sitio)` y `Tipo de servicio`).
- **Banda KPI (`ReportsKpiStrip.tsx`):** Presenta `total_services`, desglose visual **En sitio** (`--color-cool`) vs **En taller** (`--color-accent`), tasa de cierre/entrega y **Facturación Taller (`Q`)** con subtotal entregado cuando `channel !== 'FIELD'`.
- **Estados de Taller (`WorkshopStatusBreakdownBar.tsx`):** Banda proporcional con los 6 estados de `WorkshopOrder`, conteo, porcentaje y monto `Q`.
- **Tablas Cliente y Técnico (`ClientBreakdownSection.tsx`, `TechnicianBreakdownSection.tsx`):** Muestran badges tabulares (`.measured`) de **En sitio** vs **En taller**, **Total** y **Taller (Q)**; el clic para filtrar preserva el canal activo y permite drill-down directo hacia bitácoras en sitio o al tablero de Taller.
- **Comportamiento Offline (`ReportsStatusBanners.tsx` + `offlineReportAggregator.ts`):** Mantiene el cálculo local de bitácoras en sitio desde IndexedDB y despliega un aviso accesible (`role="status"`) indicando explícitamente que los datos de **Taller Interno** requieren conexión a internet.

---

## 4. Evidencia de Validación

### 4.1 Suite de Tests Backend (`logs`, `reports`, `workshop`)

Comando ejecutado:
```bash
docker compose exec -T backend python manage.py test logs reports workshop -v 2
```

Resultado:
```text
Found 40 test(s).
...
test_executive_report_datetime_tz_and_pdf_labels_phase2 (reports.tests.ReportsModuleTests) ... ok
test_executive_report_permissions_and_exports (reports.tests.ReportsModuleTests) ... ok
test_executive_report_phase10_pdf_and_csv_include_workshop_and_sanitize (reports.tests.ReportsModuleTests) ... ok
test_executive_report_phase10_unifies_field_and_workshop_channels (reports.tests.ReportsModuleTests) ... ok
test_executive_report_reception_forbidden_and_query_validation_phase3 (reports.tests.ReportsModuleTests) ... ok
...
Ran 40 tests in 78.646s

OK
```

### 4.2 Build de Frontend (TypeScript + Vite)

Comando ejecutado:
```bash
docker compose build frontend
```

Resultado:
```text
 => [builder 6/6] RUN npm run build                                       19.8s
 => => # > bitacora-pwa-frontend@1.0.0 build
 => => # > tsc -b && vite build
 => [stage-1 3/3] COPY --from=builder /app/dist /usr/share/nginx/html      0.0s
[+] build 1/1
 ✔ Image bitacora-pwa-frontend Built                                       20.6s
```
0 errores de TypeScript (`tsc -b`) y 0 errores de empaquetado (`vite build`).

### 4.3 Resumen de cambios (`git diff --stat`)

```text
 backend/reports/tasks.py                           |  11 +-
 .../templates/reports/executive_report_pdf.html    | 200 +++++--
 backend/reports/tests.py                           | 279 +++++++++-
 backend/reports/views.py                           | 572 +++++++++++++++++----
 .../features/reports/ClientBreakdownSection.tsx    | 230 ++++++---
 .../features/reports/ReportsEmptyOrErrorState.tsx  |  15 +-
 .../src/features/reports/ReportsFiltersBar.tsx     | 106 ++--
 frontend/src/features/reports/ReportsHeader.tsx    |  27 +-
 frontend/src/features/reports/ReportsKpiStrip.tsx  | 190 +++++--
 .../src/features/reports/ReportsStatusBanners.tsx  |  25 +-
 .../src/features/reports/ServiceTypeBreakdown.tsx  |   2 +-
 .../src/features/reports/StatusBreakdownBar.tsx    |   2 +-
 .../reports/TechnicianBreakdownSection.tsx         | 207 +++++---
 .../features/reports/offlineReportAggregator.ts    |  90 +++-
 frontend/src/features/reports/types.ts             |  12 +-
 .../src/features/reports/useExecutiveExport.ts     |  10 +-
 .../src/features/reports/useExecutiveReport.ts     |  50 +-
 frontend/src/pages/ExecutiveReportsPage.tsx        |  60 ++-
 frontend/src/services/api.ts                       |   2 +
 frontend/src/types/index.ts                        |  39 ++
 20 files changed, 1699 insertions(+), 430 deletions(-)

Archivos nuevos (untracked):
 - frontend/src/features/reports/WorkshopStatusBreakdownBar.tsx
 - docs/07-reportes-ejecutivos-integracion-taller.md
```
