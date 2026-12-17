# Fase 4 — Auditoría UX/UI, Refactorización Visual y Validación Zero-Impact

Documento de cierre de la Fase 4 del módulo de **Taller Interno (`/workshop`)** en TRAZIX. Resume los hallazgos detectados mediante la skill `ux-heuristics-audit`, las mejoras implementadas aplicando `pbakaus/impeccable` sobre el sistema de diseño `Console` (`frontend/src/tokens.css`) y la evidencia de validación **Zero-Impact** sobre el resto del sistema.

---

## 1. Resumen de Hallazgos Críticos y Altos (`ux-heuristics-audit`)

La auditoría completa sobre `WorkshopBoardPage.tsx`, `NewWorkshopOrderModal.tsx`, `WorkshopOrderDetailPage.tsx` y sus subcomponentes quedó documentada en [workshop_module_ux_audit.md](file:///home/david/workspace/python/bitacora-pwa/docs/audits/workshop_module_ux_audit.md).

### Hallazgos Críticos (5)

| ID | Vista / Componente | Heurística de Nielsen | Problema detectado |
| :--- | :--- | :--- | :--- |
| **C-01** | `WorkshopBoardPage.tsx` / `useWorkshopBoard.ts` / `WorkshopKanbanBoard.tsx` | #5 Prevención de errores · #4 Consistencia | Arrastrar una tarjeta a `Listo` o elegir `Listo` en el selector rápido ejecutaba `DELIVERED` de inmediato, bloqueando la edición posterior y omitiendo la captura de firma de entrega. |
| **C-02** | `NewWorkshopOrderModal.tsx` | #9 Diagnóstico de errores · #1 Visibilidad | El banner de error global y el aviso offline se renderizaban dentro del `<form>` desplazable, quedando fuera de pantalla al pulsar **«Registrar orden»** al final del formulario. |
| **C-03** | `NewWorkshopOrderModal.tsx` | #5 Prevención de errores (pérdida de datos) | El nombre capturado en `SignaturePad` (`signedByName`) durante la recepción se descartaba silenciosamente al crear la orden si difería del contacto del cliente. |
| **C-04** | `WorkshopItemsTable.tsx` | #5 Prevención de errores · #3 Control y libertad | Eliminar trabajos o piezas de repuesto se ejecutaba en 1 clic sin confirmación ni deshacer, con botones de `32×32px` pegados al botón de editar. |
| **C-05** | `WorkshopOrderSidebar.tsx` / `WorkshopEquipmentCard.tsx` | #5 Prevención de errores · #3 Control y libertad | Cambiar una orden a `Cancelado` carecía de confirmación destructiva y cerrar la edición inline de la ficha descartaba cambios sin comprobar `isDirty`. |

### Hallazgos Altos / Major (7)

| ID | Vista / Componente | Heurística de Nielsen | Problema detectado |
| :--- | :--- | :--- | :--- |
| **M-01** | `WorkshopKanbanBoard.tsx` | #1 Visibilidad · #6 Reconocimiento | Las órdenes con estado `CANCELLED` desaparecían silenciosamente en vista Kanban pero seguían sumando en el contador `Mostrando X de Y órdenes`. |
| **M-02** | `WorkshopOrderCard.tsx` / `WorkshopFiltersBar.tsx` / `WorkshopOrderList.tsx` | #4 Consistencia · #7 Ergonomía móvil | El selector de estado en tarjetas usaba `field-input ... text-xs` rompiendo la protección anti-zoom `16px` de iOS Safari; chips de filtro, limpiar filtros y chevrones de lista quedaban `< 44px` en móvil. |
| **M-03** | `WorkshopOrderCard.tsx` / `types/workshop.ts` / `utils.ts` | #8 Minimalismo · #4 Consistencia | `NEW` y `PENDING_APPROVAL` compartían el mismo color `accent`; accesorios en `10px text-muted` sobre `paper-3` reducían legibilidad; tarjetas con alta densidad vertical y `group-hover` engañoso sobre todo el `<article>`. |
| **M-04** | `NewWorkshopOrderModal.tsx` | #2 Mundo real · #1 Visibilidad | El buscador de clientes tenía `field-input ... text-xs` (auto-zoom iOS); el pie de fotos mostraba jerga interna `INTAKE`; no había contador de progreso foto a foto ni guía cuando el catálogo de clientes está vacío. |
| **M-05** | `WorkshopItemsTable.tsx` / `WorkshopOrderSidebar.tsx` | #7 Eficiencia · #4 Consistencia | Inputs de edición inline y nota de estado usaban `field-input ... text-xs` en móvil; la tabla de 6 columnas obligaba a scroll horizontal en móvil y carecía de atajos `Enter` / `Escape`. |
| **M-06** | `WorkshopPhotoGallerySection.tsx` / `WorkshopOrderDetailPage.tsx` | #3 Control y libertad · #9 Errores | Confirmación de borrado de fotos dependía de `onBlur` (frágil en táctil), pestañas `< 44px`, cierre del cargador con fotos pendientes sin aviso y errores reales de subida de fotos silenciados en `catch`. |
| **M-07** | `WorkshopSignaturesSection.tsx` / `WorkshopOrderDetailPage.tsx` / `WorkshopEquipmentCard.tsx` | #1 Visibilidad · #6 Reconocimiento · #5 Prevención | El panel de entrega no resumía total ni accesorios a devolver ni advertía el bloqueo definitivo; `blobToDataUrl` carecía de `try/catch`; **«Actualizar»** no mostraba spinner; teléfono/correo no eran clicables (`tel:` / `mailto:`); cierre de feedback en `28×28px`. |

---

## 2. Mejoras y Refactorizaciones Aplicadas (`pbakaus/impeccable`)

Todas las intervenciones preservaron el sistema visual **Console** (modo claro `paper` + oscuro `graphite`, exclusivamente tokens de `frontend/src/tokens.css`, sin sombras artificiales ni cambios fuera de alcance) y mantuvieron coherencia total con `DashboardPage.tsx`, `AssignmentsPage.tsx` y `LogDetailPage.tsx`.

### Tablero Kanban, Lista, Filtros y KPIs
- **Confirmación segura al entregar desde el tablero ([WorkshopDeliveryConfirmModal.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopDeliveryConfirmModal.tsx), [useWorkshopBoard.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/useWorkshopBoard.ts), [WorkshopBoardPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/WorkshopBoardPage.tsx)):** Intercepta cualquier drag-and-drop o cambio por dropdown a `DELIVERED`, muestra un modal en portal `z-modal` con resumen de equipo, importe (`Q`) y accesorios a devolver (`Cargador`/`Maletín`), ofreciendo como CTA primario **«Ir al detalle para entregar y firmar»** (`/workshop/:id?deliver=1`) y como alternativa explícita **«Marcar entregado sin firma»**.
- **Visibilidad de órdenes canceladas en Kanban ([WorkshopKanbanBoard.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopKanbanBoard.tsx)):** Cuando existen órdenes `CANCELLED` en el conjunto filtrado, se muestra una franja informativa con conteo exacto y botón **«Ver en vista Lista»**.
- **Diferenciación cromática y limpieza de densidad ([types/workshop.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/types/workshop.ts), [utils.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/utils.ts), [WorkshopKpiStrip.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopKpiStrip.tsx), [WorkshopOrderCard.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopOrderCard.tsx), [WorkshopOrderList.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopOrderList.tsx)):**
  - `NEW` ahora usa neutral de alto contraste (`border-rule-2 bg-paper-3 text-ink`, dot `bg-ink-2`), reservando el ámbar `accent` exclusivamente para `PENDING_APPROVAL`.
  - Tarjetas Kanban compactadas (`h-24` con pill de conteo de fotos integrado, accesorios legibles en `11px text-ink-2`, hover acotado al `<Link>` real, icono de candado `Solo lectura` cuando `!canModify` y micro-highlight temporal en `ok-soft` al mover una tarjeta o fila).
  - Selector rápido móvil de `44px` / `16px` anti-zoom y objetivos táctiles `≥ 44px` en filtros ([WorkshopFiltersBar.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopFiltersBar.tsx)) y chevrones de vista lista.

### Modal de Recepción (`NewWorkshopOrderModal.tsx`)
- **Alertas siempre visibles ([NewWorkshopOrderModal.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/NewWorkshopOrderModal.tsx)):** Los banners `!isOnline` y `error` se movieron fuera del cuerpo con scroll hacia una franja fija justo encima del pie de acciones; los errores por campo hacen `scrollIntoView({ block: 'center' })` + foco; la confirmación de descarte enfoca automáticamente **«Seguir editando»**.
- **Integridad de datos y claridad operativa:** Se precarga `signedByName` con el contacto/nombre del cliente y, si firma otra persona, se conserva en `general_notes` (`Firma de recepción: ...`). Se eliminó `text-xs` en el buscador de clientes en móvil, se sustituyó `INTAKE` por lenguaje natural («evidencia de ingreso»), se añadió progreso foto a foto (`Subiendo foto X de Y…`) y guía cuando no hay clientes registrados.

### Detalle de Orden, Repuestos, Galería, Firmas y PDF
- **Confirmación de borrado y vista móvil en repuestos ([WorkshopItemsTable.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/detail/WorkshopItemsTable.tsx)):** Confirmación explícita de 2 pasos (`Cancelar` / `Eliminar`, soporte `Escape`) antes de borrar ítems, vista responsiva en tarjetas apiladas para `< md` (eliminando scroll horizontal en móvil/tablet), tabla tabular en `md+`, atajos `Enter` / `Escape` en edición inline, anti-zoom `16px`, corrección del par semántico `hover:bg-ok hover:text-ok-ink` y micro-highlight al guardar un ítem.
- **Protección de cambios, contacto accionable y toggles unificados ([WorkshopEquipmentCard.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/detail/WorkshopEquipmentCard.tsx)):** Guardia `isDirty` con confirmación inline al cancelar edición, toggles `role="switch"` idénticos a los de recepción (`Celeridad`, `Cargador`, `Maletín`, `Backup`), enlaces directos `tel:` y `mailto:`, y objetivos táctiles ampliados.
- **Galería táctil robusta ([WorkshopPhotoGallerySection.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/detail/WorkshopPhotoGallerySection.tsx)):** Sustitución del patrón `onBlur` por overlay explícito `Cancelar` / `Eliminar` + `Escape`, pestañas de `44px` en móvil, confirmación al cerrar el cargador con fotos pendientes y propagación del mensaje real de error de la API al fallar una subida.
- **Cierre de entrega y PDF pulidos ([WorkshopSignaturesSection.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/detail/WorkshopSignaturesSection.tsx), [WorkshopOrderSidebar.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/detail/WorkshopOrderSidebar.tsx), [WorkshopOrderDetailPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/WorkshopOrderDetailPage.tsx)):**
  - Soporte de deep-link `?deliver=1` desde el tablero para abrir el panel de entrega y firma directamente.
  - Resumen de entrega (total `Q`, accesorios a devolver y aviso de bloqueo de edición) + `try/catch` en conversión de firma.
  - Confirmación destructiva explícita antes de cambiar estado a `CANCELLED`, estado de carga independiente `pdfLoadingMode: 'print' | 'download' | null`, acceso rápido **«Boleta PDF»** en la cabecera móvil (`lg:hidden`), spinner y confirmación en **«Actualizar»**, eliminación del badge de estado duplicado en sidebar, feedback de error al copiar código de barras y unificación del banner offline (`border-accent bg-accent-soft text-ink`).

---

## 3. Evidencia de Validación Zero-Impact

### 3.1 Build de Producción de Frontend (`npm run build`)

Ejecutado mediante `docker compose build frontend` (etapa `builder`: `npm run build` → `tsc -b && vite build`):

```text
> bitacora-pwa-frontend@1.0.0 build
> tsc -b && vite build

vite v6.4.6 building for production...
✓ built in 5.65s

PWA v0.21.2
precache  13 entries (1143.48 KiB)
  dist/sw.js
  dist/workbox-e5929aca.js

✔ Image bitacora-pwa-frontend Built (17.0s)
```

- **Resultado:** `exit code 0` · 0 errores de TypeScript (`tsc -b`), 0 errores ni warnings críticos en Vite/PWA.
- **Verificación anti-zoom móvil:** `grep` sobre `field-input` en todo el módulo de Taller confirmó 0 ocurrencias de `text-xs` sin prefijo `sm:`.

### 3.2 Suite Completa de Pruebas de Backend (`python manage.py test`)

Ejecutado mediante `docker compose exec -T backend python manage.py test -v 2`:

```text
Found 22 test(s).
System check identified no issues (0 silenced).
...
Ran 22 tests in 32.796s

OK
```

| App | Tests ejecutados | Resultado | Observaciones |
| :--- | :---: | :---: | :--- |
| `logs` | 10 | `OK` | Sin regresiones (auth, multi-tenant, clientes, asignaciones, bitácoras, fotos/firmas, seed). |
| `reports` | 4 | `OK` | Sin regresiones (reportes ejecutivos, PDFs de bitácoras, permisos y webhooks). |
| `workshop` | 8 | `OK` | Sin regresiones (correlativos, Code128 SVG, PDF carta, CRUD ítems/fotos, estados y multi-tenant). |
| **Total** | **22** | **OK** | **0 fallos, 0 errores.** |

### 3.3 Confirmación de Integridad con Git (`git status` y `git diff --stat`)

#### Cambios introducidos en Fase 4 (`git diff --stat` respecto a `HEAD`)
Todos los archivos modificados/creados pertenecen exclusivamente al módulo de Taller y a su documentación:

```text
 frontend/src/features/workshop/NewWorkshopOrderModal.tsx                | 128 +++++--
 frontend/src/features/workshop/WorkshopDeliveryConfirmModal.tsx         | (nuevo)
 frontend/src/features/workshop/WorkshopFiltersBar.tsx                   |   6 +-
 frontend/src/features/workshop/WorkshopKanbanBoard.tsx                  | 183 +++++----
 frontend/src/features/workshop/WorkshopKpiStrip.tsx                     |   4 +-
 frontend/src/features/workshop/WorkshopOrderCard.tsx                    | 108 +++---
 frontend/src/features/workshop/WorkshopOrderList.tsx                    |  35 +-
 frontend/src/features/workshop/detail/WorkshopEquipmentCard.tsx         | 245 ++++++++----
 frontend/src/features/workshop/detail/WorkshopItemsTable.tsx            | 416 +++++++++++++++++----
 frontend/src/features/workshop/detail/WorkshopOrderSidebar.tsx          | 153 +++++---
 frontend/src/features/workshop/detail/WorkshopPhotoGallerySection.tsx   | 149 ++++++--
 frontend/src/features/workshop/detail/WorkshopSignaturesSection.tsx     |  63 +++-
 frontend/src/features/workshop/useWorkshopBoard.ts                      |  75 +++-
 frontend/src/features/workshop/utils.ts                                 |   9 +-
 frontend/src/pages/WorkshopBoardPage.tsx                                |  46 ++-
 frontend/src/pages/WorkshopOrderDetailPage.tsx                          | 110 ++++--
 frontend/src/types/workshop.ts                                          |  12 +-
 16 files changed, 1280 insertions(+), 462 deletions(-) (+1 componente nuevo y 2 documentos)
```

#### Verificación acumulada de la rama `feat/workshop-module` frente a `main` (módulos previos)
```text
 backend/core/settings.py                           |  1 +
 backend/core/urls.py                               |  1 +
 frontend/src/App.tsx                               | 10 ++++
 frontend/src/components/Layout.tsx                 | 68 ++++++++++++++++------
 frontend/src/components/log-detail/PhotoLightboxModal.tsx | 22 +++++--
 5 files changed, 81 insertions(+), 21 deletions(-)
```

**Confirmación Zero-Impact:** Ningún archivo de `backend/logs/`, `backend/reports/`, `frontend/src/db/indexedDb.ts`, `frontend/src/pages/DashboardPage.tsx`, `frontend/src/pages/AssignmentsPage.tsx`, `frontend/src/pages/LogDetailPage.tsx` ni `frontend/src/tokens.css` fue alterado indebidamente.
