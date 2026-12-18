# Remediación Fase 2 — Flujos Core de UX, Ergonomía Móvil y Consistencia Inter-módulo (TRAZIX)

**Fecha de ejecución:** 17 de diciembre de 2026  
**Rama:** `feat/workshop-module`  
**Documento fuente:** `docs/audits/trazix_full_ux_functional_audit.md` (Plan de Remediación — Fase 2)  
**Alcance cubierto:** **24 / 24 hallazgos** (`7` Altos, `12` Medios, `5` Bajos).

---

## 1. Resumen Ejecutivo de Remediación

Se completaron las 24 remediaciones asignadas a la **Fase 2**, cerrando brechas de accesibilidad global y gestión de foco/diálogos (`useDialogA11y`, Skip Link, navegación de menú WAI-ARIA, objetivos táctiles `≥ 44px` en tableta), mejorando la ergonomía móvil y consistencia entre roles (`ADMIN`, `TECHNICIAN`, `RECEPTION`), endureciendo los flujos de Taller y formularios con protección ante cambios sin guardar (`useBlocker` + `beforeunload`), y alineando la consistencia temporal y de reportes ejecutivos entre backend y modo offline.

- **Migraciones aplicadas:** `logs.0006_alter_serviceassignment_service_type_and_more` y `workshop.0004_workshoporder_intake_signed_by_name`.
- **Suite de pruebas Backend:** `37 / 37` pruebas aprobadas en `logs`, `reports` y `workshop` (**100% verde**, `0` fallos, `0` errores).
- **Build de producción Frontend:** `docker compose build frontend` (`tsc -b && vite build`) → **0 errores** (`17.1s`).
- **Ajustes visuales (`pbakaus/impeccable`):** Aplicados en `HIGH-15`, `HIGH-20`, `MED-02`, `MED-11`, `MED-13` y `MED-20`, preservando el sistema de diseño Console (tokens OKLCH de `frontend/src/tokens.css`, sin colores Tailwind crudos ni `z-index` arbitrarios).

---

## 2. Tabla de Archivos Modificados y Creados (Fase 2)

### Backend

| Archivo | Acción | IDs Cubiertos | Resumen de cambios |
| :--- | :---: | :--- | :--- |
| `backend/logs/models.py` | Modificado | `MED-16` | Alineación de etiquetas en español: `ServiceType.SURVEY` → `"Levantamiento"` y `Status` → `"Sincronizada"`, `"Firmada"`, `"Cerrada"`. |
| `backend/logs/migrations/0006_alter_serviceassignment_service_type_and_more.py` | **Creado** | `MED-16` | Migración de etiquetas `choices` en `ServiceAssignment` y `ServiceLog`. |
| `backend/logs/serializers.py` | Modificado | `LOW-01` | Exposición de `is_superuser` (read-only) en `UserMeSerializer` (`/api/v1/auth/me/`). |
| `backend/logs/tests.py` | Modificado | `LOW-01`, `MED-16` | Nueva prueba `test_auth_me_exposes_is_superuser_and_unified_labels_phase2`. |
| `backend/reports/views.py` | Modificado | `MED-15`, `MED-16` | Filtro por rango `datetime` indexable (`started_at__gte`, `started_at__lt`) con soporte de parámetro IANA `tz` (`ZoneInfo`) y resolución de nombres reales / etiquetas en español en `_build_filters_summary_text`. |
| `backend/reports/tasks.py` | Modificado | `MED-16` | Aclaración de alcance `"Servicio en Sitio (Bitácoras)"` y contexto `detail_truncated` cuando las filas superan 200. |
| `backend/reports/templates/reports/executive_report_pdf.html` | Modificado | `MED-16` | Eliminación de enums crudos (`({{ item.service_type }})`), `"cliente(s)"` y `"sinc."`; nota explícita de truncamiento (> 200 bitácoras) y subtítulo de alcance `"Servicio en Sitio"`. |
| `backend/reports/tests.py` | Modificado | `MED-15`, `MED-16` | Nueva prueba `test_executive_report_datetime_tz_and_pdf_labels_phase2` (límites `tz`, etiquetas limpias y resolución de filtros). |
| `backend/workshop/models.py` | Modificado | `HIGH-13` | Nuevo campo `intake_signed_by_name = models.CharField("Firmado en recepción por", max_length=150, blank=True)`. |
| `backend/workshop/migrations/0004_workshoporder_intake_signed_by_name.py` | **Creado** | `HIGH-13` | Migración que agrega `intake_signed_by_name` a `WorkshopOrder`. |
| `backend/workshop/serializers.py` | Modificado | `HIGH-13` | Exposición de `intake_signed_by_name` en `WorkshopOrderDetailSerializer` (inmutable en `PATCH`, sanitizado con `.strip()` en `POST`). |
| `backend/workshop/pdf.py` | Modificado | `HIGH-13`, `LOW-04` | Priorización de `intake_signed_by_name` en el bloque de firma de recepción y ensamblado de `company_contact_line` sin separador `·` huérfano. |
| `backend/workshop/pdf_config.py` | Modificado | `LOW-04` | Parametrización dinámica de cláusulas legales mediante `_build_default_clauses(terms)` respetando `settings.WORKSHOP_PDF_TERMS`. |
| `backend/workshop/templates/workshop/workshop_order_pdf.html` | Modificado | `HIGH-13`, `LOW-04` | Uso de `company_contact_line` y limpieza de rama redundante en `backup_notes`. |
| `backend/workshop/tests.py` | Modificado | `HIGH-13`, `LOW-04` | Nueva prueba `test_intake_signed_by_name_and_pdf_cleanups_phase2`. |

### Frontend

| Archivo | Acción | IDs Cubiertos | Resumen de cambios |
| :--- | :---: | :--- | :--- |
| `frontend/src/hooks/useDialogA11y.ts` | **Creado** | `HIGH-10`, `HIGH-17`, `MED-08`, `MED-12`, `HIGH-21` | Hook compartido de accesibilidad de diálogos: contador de scroll-lock anidado, pila de diálogo superior, focus trap (`Tab`/`Shift+Tab`), captura de `Escape` sin colisión (`stopImmediatePropagation`) y restauración de foco. |
| `frontend/src/utils/clipboard.ts` | **Creado** | `MED-11`, `LOW-04`, `LOW-06` | Helper compartido `copyTextWithFallback` con `navigator.clipboard` y fallback `textarea` + `execCommand('copy')`. |
| `frontend/src/hooks/useDynamicFavicon.ts` | Modificado | `MED-03` | Título por ruta WCAG 2.4.2 (`${routeTitle} · ${orgName} — TRAZIX`), `apple-touch-icon` exclusivamente raster (nunca SVG), precarga cancelable con `new Image()` y fallback automático + reemplazo de nodo `<link>` para Safari. |
| `frontend/src/components/Layout.tsx` | Modificado | `MED-02`, `MED-03`, `MED-05`, `HIGH-17` | Skip Link (`#main-content`), `id="main-content" tabIndex={-1}`, rebalanceo de bottom bar móvil `ADMIN` (incluyendo `Taller` y moviendo `Usuarios`/`Reportes`/`Empresa` al menú), menú WAI-ARIA (`pointerdown`, flechas, `Home`/`End`, `Escape` con foco), objetivos `≥ 44px` en tableta (`lg:`), `useDialogA11y` en modal de cierre de sesión y `useDynamicFavicon` por ruta. |
| `frontend/src/components/ThemeSwitcher.tsx` | Modificado | `MED-05` | Ajuste de umbral compacto `sm:` → `lg:` para garantizar `≥ 44px` en tableta (`640–1023px`). |
| `frontend/src/components/SyncStatusBadge.tsx` | Modificado | `MED-05`, `HIGH-17` | Umbral `lg:` en tableta y aplicación de `useDialogA11y` al drawer de sincronización. |
| `frontend/src/context/AuthContext.tsx` | Modificado | `LOW-01`, `MED-03` | `isAdmin` incluye `Boolean(user?.is_superuser)`, `login()` retorna `Promise<User | null>` para redirección inmediata y se elimina la llamada duplicada a `useDynamicFavicon`. |
| `frontend/src/context/SyncContext.tsx` | Modificado | `LOW-02` | Reseteo automático de `syncDrawerOpen` a `false` cuando `!isAuthenticated`. |
| `frontend/src/pages/LoginPage.tsx` | Modificado | `LOW-01`, `MED-03`, `MED-05` | Redirección directa de `RECEPTION` a `/workshop` sin flash de Dashboard, `useDynamicFavicon(null, 'Iniciar sesión')` y botón de visibilidad de contraseña `≥ 44px` en tableta. |
| `frontend/src/types/index.ts` | Modificado | `LOW-01` | Campo `is_superuser?: boolean` en `User`. |
| `frontend/src/types/workshop.ts` | Modificado | `HIGH-13` | Campo `intake_signed_by_name?: string` en `WorkshopOrder` y `WorkshopOrderCreatePayload`. |
| `frontend/src/services/api.ts` | Modificado | `MED-15` | Envío automático de la zona horaria IANA del navegador (`tz`) en `cleanReportParams` para reportes ejecutivos. |
| `frontend/src/components/CameraCapture.tsx` | Modificado | `HIGH-10`, `HIGH-17`, `MED-13` | Reemplazo de lightbox propio por `PhotoLightboxModal` (evitando fuga de `Escape` al modal padre) y `aria-label` explícito en el input de pie de foto. |
| `frontend/src/components/log-detail/PhotoLightboxModal.tsx` | Modificado | `HIGH-17`, `MED-13` | Integración de `useDialogA11y` + control de zoom `100%`/`200%` (`ZoomIn`/`ZoomOut`, doble clic, teclas `+`/`-`/`0`) con contenedor desplazable y flechas de navegación fijas. |
| `frontend/src/components/log-detail/CloseLogConfirmModal.tsx` | Modificado | `HIGH-17` | Portal + `useDialogA11y` (focus trap, scroll-lock, `Escape` y restauración de foco). |
| `frontend/src/components/log-detail/NotifyReportModal.tsx` | Modificado | `HIGH-17`, `LOW-06` | Portal + `useDialogA11y`, prop `isOnline`, aviso offline y deshabilitado de envío sin conexión. |
| `frontend/src/components/log-detail/LogAuditSidebar.tsx` | Modificado | `LOW-06` | Reutilización de `copyTextWithFallback`. |
| `frontend/src/components/log-detail/LogEditPanel.tsx` | Modificado | `LOW-06` | `maxLength` y contadores `.measured` en hallazgos y trabajo realizado. |
| `frontend/src/components/SignaturePad.tsx` | Modificado | `MED-12`, `LOW-06` | `handleClear()` preserva ancho real del contenedor al rotar/redimensionar; uso de `useId()` para IDs únicos en múltiples instancias. |
| `frontend/src/pages/LogDetailPage.tsx` | Modificado | `MED-12`, `LOW-06` | Protección `useBlocker` + `beforeunload` + diálogo accesible (`useDialogA11y`) cuando hay edición o firma sin guardar; paso de `isOnline` a `NotifyReportModal`. |
| `frontend/src/pages/NewServiceLogPage.tsx` | Modificado | `HIGH-17`, `MED-13` | Modal de confirmación de `useBlocker` en `createPortal` con `useDialogA11y` y `max-w-none` en encabezados de paso. |
| `frontend/src/features/service-log-wizard/WizardHeader.tsx` | Modificado | `MED-13` | `<h1 className="sr-only">Nueva Bitácora de Servicio</h1>` para jerarquía WCAG. |
| `frontend/src/features/service-log-wizard/ClientEquipmentStep.tsx` | Modificado | `MED-13` | `aria-label` en buscador de clientes y `max-w-none` en `<h2>`. |
| `frontend/src/features/service-log-wizard/ServiceChecklistStep.tsx` | Modificado | `MED-13` | `aria-label` en input de nueva tarea de checklist y `max-w-none` en `<h2>`. |
| `frontend/src/features/service-log-wizard/useServiceLogWizard.ts` | Modificado | `MED-14` | Comparación temporal con `Date.parse()` en ordenamiento/resolución de asignaciones. |
| `frontend/src/features/dashboard/DraftsBanner.tsx` | Modificado | `HIGH-17` | Modal de confirmación de descarte de borrador con `createPortal` y `useDialogA11y`. |
| `frontend/src/features/dashboard/SyncQueueAlert.tsx` | Modificado | `LOW-05` | Concordancia singular/plural (`"resguardada"` vs `"resguardadas"`). |
| `frontend/src/features/dashboard/useDashboardData.ts` | Modificado | `MED-14`, `LOW-05` | Temporizador `nowTick` (60s + `visibilitychange`), comparaciones `Date.parse()`, `isInitialLoading` considera `!hasCompletedInitialSync` y priorización con `compareAssignmentsPriority`. |
| `frontend/src/features/dashboard/WorkshopSummaryWidget.tsx` | Modificado | `HIGH-15` | 4 tarjetas de métrica clicables (`<Link>` hacia `/workshop`, `/workshop?urgent=1` con patrón stretched-link sin enlaces anidados, `/workshop?status=READY_FOR_DELIVERY`, `/workshop?status=DELIVERED`), aviso de error en recarga y layout `flex-wrap` en 360px. |
| `frontend/src/features/workshop/useWorkshopBoard.ts` | Modificado | `HIGH-09`, `HIGH-13`, `HIGH-15` | Sincronización bidireccional de `search`, `technician`, `urgent`, `status` con `useSearchParams()`, omisión de fetch inicial offline con auto-recarga al reconectar y `await executeStatusChange(...)` antes de limpiar `pendingDeliveryOrder`. |
| `frontend/src/pages/WorkshopBoardPage.tsx` | Modificado | `HIGH-09`, `HIGH-15` | Estado offline limpio y sincronizado con filtros por URL. |
| `frontend/src/pages/WorkshopOrderDetailPage.tsx` | Modificado | `HIGH-09`, `HIGH-13`, `MED-08`, `LOW-04` | Ventana pre-abierta síncrona para imprimir PDF (sin bloqueo de popups, TTL 10 min + limpieza en unmount), estado offline limpio + auto-recarga al reconectar, `delivery_signature: string | null`, `useBlocker` + `beforeunload` + modal `useDialogA11y` sobre `equipmentDirty || diagnosisDirty`, prop `canReassignTechnician` y sincronización de `showDeliveryPanel`. |
| `frontend/src/features/workshop/WorkshopDeliveryConfirmModal.tsx` | Modificado | `HIGH-10`, `MED-05` | Integración con `useDialogA11y` y botón de cierre `≥ 44px` en tableta (`lg:h-9 lg:w-9`). |
| `frontend/src/features/workshop/NewWorkshopOrderModal.tsx` | Modificado | `HIGH-13`, `LOW-04` | Envío dedicado de `intake_signed_by_name` sin contaminar `general_notes` y reseteo exclusivo en transición `open: false → true` (`prevOpenRef`). |
| `frontend/src/features/workshop/detail/WorkshopSignaturesSection.tsx` | Modificado | `HIGH-13` | Visualización de `intake_signed_by_name` y botón unificado `"Entregar sin firma"` exigiendo `delivered_to_name`. |
| `frontend/src/features/workshop/detail/WorkshopOrderSidebar.tsx` | Modificado | `HIGH-13`, `LOW-04` | Reseteo automático de `selectedStatus` al cerrar panel de entrega sin confirmar y reutilización de `copyTextWithFallback`. |
| `frontend/src/features/workshop/detail/WorkshopDiagnosisSection.tsx` | Modificado | `MED-08`, `MED-10` | Confirmación en 2 pasos en `"Descartar"` con foco en `"Seguir editando"`, notificación `onDirtyChange` y `noValidate`. |
| `frontend/src/features/workshop/detail/WorkshopEquipmentCard.tsx` | Modificado | `MED-08`, `MED-10`, `LOW-04` | Prop renombrada `canReassignTechnician`, foco en `"Seguir editando"` al confirmar descarte, `onDirtyChange` y `noValidate`. |
| `frontend/src/features/workshop/detail/WorkshopItemsTable.tsx` | Modificado | `MED-10`, `LOW-04` | Aritmética exacta en centavos enteros (`multiplyExactCents`/`amountToCents`), `inputMode="decimal"` y pares `htmlFor`/`id` únicos en formularios móviles. |
| `frontend/src/pages/OrganizationSettingsPage.tsx` | Modificado | `HIGH-21`, `MED-20` | Preservación de cambios locales al reconectar (`hasChangesRef` + aviso `reconnectNotice`), protección `useBlocker` + `beforeunload` + modal `useDialogA11y`, `tracking-[-0.03em]`, `lg:hidden` en badge `Admin`, `max-w-none` en `<h2>` y `motion-reduce:animate-none` en skeletons. |
| `frontend/src/pages/ClientsPage.tsx` | Modificado | `HIGH-20`, `MED-20` | Propagación de `isAdmin` a cabecera/KPIs/filtros/estados vacíos y `role="status"` en banner offline. |
| `frontend/src/features/clients/ClientsHeader.tsx` | Modificado | `HIGH-20`, `MED-20` | Ocultación del badge `"Admin"` para `RECEPTION` (`lg:hidden` en `ADMIN`), `tracking-[-0.03em]` y subtítulo adaptado para Taller y Campo. |
| `frontend/src/features/clients/ClientsKpiStrip.tsx` | Modificado | `HIGH-20` | Rebalanceo visual para `RECEPTION` (panel único compacto de clientes activos en lugar de 3 tarjetas con `Inactivos: 0` muerto). |
| `frontend/src/features/clients/ClientsFiltersBar.tsx` | Modificado | `HIGH-20` | Ocultación de pestañas `Todos / Activos / Inactivos` para `RECEPTION` manteniendo buscador limpio y accesible. |
| `frontend/src/features/clients/ClientsEmptyOrErrorState.tsx` | Modificado | `HIGH-20` | Copy adaptado para cubrir tanto Bitácoras de Campo como Órdenes de Taller. |
| `frontend/src/components/ClientFormModal.tsx` | Modificado | `MED-11`, `HIGH-20` | Banner `{error}` anclado en el footer fijo sobre los botones de acción y copy actualizado para Taller + Campo. |
| `frontend/src/components/assignments/AssignmentsFilterBar.tsx` | Modificado | `MED-13` | `aria-label` en el input de búsqueda de asignaciones. |
| `frontend/src/components/assignments/AssignmentCard.tsx` | Modificado | `MED-11` | Controles táctiles `min-h-[44px]` (`lg:min-h-[30px]` en escritorio) con `gap-2` en teléfono, `"Abrir en Maps"`, `"Copiar"` y `"Sin fecha"`, y reutilización de `copyTextWithFallback`. |
| `frontend/src/components/assignments/AssignmentFormModal.tsx` | Modificado | `LOW-05` | Guard síncrono `submittingLockRef` anti doble envío. |
| `frontend/src/hooks/useAssignments.ts` | Modificado | `LOW-05` | Conteo del chip `"Hoy"` alineado al `statusFilter` activo y guards síncronos `busyIdRef`/`cancellingTargetRef`. |
| `frontend/src/features/reports/ReportsHeader.tsx` | Modificado | `MED-16` | Aclaración visible `"Servicio en Sitio (Bitácoras) · No incluye Taller Interno"`. |
| `frontend/src/features/reports/ReportsStatusBanners.tsx` | Modificado | `MED-20` | `role="status"` en el banner offline. |
| `frontend/src/features/reports/offlineReportAggregator.ts` | Modificado | `MED-15` | Alineación del filtro por fecha local con límites `datetime` exactos vía `Date.parse()`. |
| `frontend/src/features/users/UserFormModal.tsx` | Modificado | `MED-20` | `aria-describedby` condicional en `#user-username` solo en creación (`!isEdit`). |
| `frontend/src/features/users/UsersHeader.tsx` | Modificado | `MED-20` | `tracking-[-0.03em]` y `lg:hidden` en badge `Admin`. |
| `frontend/src/pages/UsersPage.tsx` | Modificado | `MED-20` | `role="status"` en el banner offline. |

---

## 3. Detalle de Solución por Hallazgo (24 / 24 IDs)

### Altos (7 / 7)

1. **`HIGH-09` — Impresión PDF sin bloqueo de popups y resiliencia offline en Taller:**
   - En `WorkshopOrderDetailPage.tsx`, `handleOpenPdf('print')` abre síncronamente la ventana `window.open('', '_blank')` antes de ejecutar `await downloadWorkshopOrderPdf(...)` para que navegadores móviles/Safari no bloqueen el popup, revoca el `ObjectURL` con TTL de 10 minutos y limpia al desmontar.
   - Tanto en `useWorkshopBoard.ts` como en `WorkshopOrderDetailPage.tsx` se omite la llamada de red cuando `!isOnline`, mostrando un estado offline honesto (deshabilitando el reintento manual sin red) y disparando recarga automática al volver `isOnline`.

2. **`HIGH-10` — Colisión de `Escape` y accesibilidad de modales anidados en Taller:**
   - Se creó `frontend/src/hooks/useDialogA11y.ts` con pila de diálogos activos (`dialogStack`), contador de `body` scroll-lock, focus trap `Tab`/`Shift+Tab` y listener `Escape` en fase de captura con `stopImmediatePropagation()` restringido al diálogo superior.
   - Se aplicó a `WorkshopDeliveryConfirmModal.tsx` y se migró el visor ampliado de `CameraCapture.tsx` hacia `PhotoLightboxModal.tsx`, eliminando el cierre accidental de `NewWorkshopOrderModal` al cerrar una foto con `Escape`.

3. **`HIGH-13` — `intake_signed_by_name`, regla unificada de entrega y reseteo de estado en Taller:**
   - Se añadió el campo dedicado `intake_signed_by_name` en `WorkshopOrder` (migración `0004`), serializado en `WorkshopOrderDetailSerializer` (read-only en `PATCH`), enviado limpiamente desde `NewWorkshopOrderModal.tsx` (sin contaminar `general_notes`), mostrado en `WorkshopSignaturesSection.tsx` y priorizado en `workshop/pdf.py`.
   - En `WorkshopSignaturesSection.tsx` se unificó el flujo agregando `"Entregar sin firma"` (exigiendo `delivered_to_name`, permitiendo `delivery_signature: null`).
   - En `WorkshopOrderSidebar.tsx`, al cerrar `showDeliveryPanel` sin completar entrega se resetea `selectedStatus` al estado actual; en `useWorkshopBoard.ts`, `pendingDeliveryOrder` espera `await executeStatusChange(...)` antes de limpiarse.

4. **`HIGH-15` — Tarjetas clicables en `WorkshopSummaryWidget` y sincronización de filtros URL en Taller:**
   - `useWorkshopBoard.ts` sincroniza `search`, `technician`, `urgent` y `status` con `useSearchParams()`.
   - `WorkshopSummaryWidget.tsx` convierte las 4 métricas en enlaces navegables (`/workshop`, `/workshop?urgent=1` mediante stretched-link sin enlaces anidados inválidos, `/workshop?status=READY_FOR_DELIVERY` y `/workshop?status=DELIVERED`), agrega banner de error en recarga sobre datos existentes y hace `flex-wrap` del desglose en `360px`.

5. **`HIGH-17` — Hook compartido `useDialogA11y` aplicado en todos los diálogos de la app:**
   - Aplicado con portal, scroll-lock compartido, focus trap, `Escape` y restauración de foco en: `WorkshopDeliveryConfirmModal`, `DraftsBanner`, `PhotoLightboxModal`, `CloseLogConfirmModal`, `NotifyReportModal`, diálogo `useBlocker` de `NewServiceLogPage`, `CameraCapture` (vía `PhotoLightboxModal`), modal de logout en `Layout` y drawer en `SyncStatusBadge`.

6. **`HIGH-20` — Rebalanceo de `ClientsPage` para el rol `RECEPTION`:**
   - Se propagó `isAdmin` desde `ClientsPage.tsx` hacia `ClientsHeader`, `ClientsKpiStrip`, `ClientsFiltersBar` y `ClientsEmptyOrErrorState`.
   - Para `RECEPTION` se oculta la insignia `"Admin"`, se reemplaza la tira de 3 KPIs con `Inactivos: 0` inoperante por un panel único limpio de clientes activos, se ocultan las pestañas de filtro de estado y se actualiza el copy de vacíos/modal para reflejar tanto Órdenes de Taller como Bitácoras de Campo.

7. **`HIGH-21` — Protección de cambios sin guardar y reconexión segura en `OrganizationSettingsPage`:**
   - Al reconectar (`isOnline: false → true`), si `hasChangesRef.current` es `true` se preservan las ediciones locales del formulario y se muestra `reconnectNotice` en lugar de sobrescribir silenciosamente desde el servidor.
   - Se añadió bloqueo de navegación `useBlocker` con diálogo `useDialogA11y` y listener `beforeunload` ante cambios pendientes.

---

### Medios (12 / 12)

8. **`MED-02` — Menú móvil y bottom bar de `Layout` por rol + navegación WAI-ARIA:**
   - En móvil para `ADMIN`, la barra inferior prioriza `Taller` en lugar de `Usuarios` y agrupa `Usuarios`, `Reportes Ejecutivos` y `Empresa` dentro del menú secundario con `ChevronDown` como señal visual clara.
   - Se eliminaron enlaces/indicadores duplicados para `TECHNICIAN` y `RECEPTION`, se reemplazó `mousedown` por `pointerdown` y se implementó navegación completa por teclado (`ArrowDown`, `ArrowUp`, `Home`, `End`, `Escape` con restauración de foco).

9. **`MED-03` — `useDynamicFavicon` con título por ruta (WCAG 2.4.2), icono Apple raster y precarga con fallback:**
   - `document.title` se actualiza por ruta en formato `${routeTitle} · ${orgName} — TRAZIX` (incluyendo `"Iniciar sesión"` en `/login`).
   - Se prohíbe inyectar SVG en `apple-touch-icon`, se precarga el logotipo con `new Image()` cancelable con fallback a `/favicon.svg` + `/apple-touch-icon.png` y se reemplaza el nodo `<link>` para forzar refresco en Safari.

10. **`MED-05` — Skip Link (`#main-content`) y objetivos táctiles `≥ 44px` en tableta (`640–1023px`):**
    - Se agregó Skip Link enfocable en `Layout.tsx` apuntando a `<main id="main-content" tabIndex={-1}>`.
    - Se desplazaron los umbrales compactos de `sm:` a `lg:` en `Layout.tsx`, `ThemeSwitcher.tsx`, `SyncStatusBadge.tsx`, `LoginPage.tsx` y `WorkshopDeliveryConfirmModal.tsx` para asegurar áreas táctiles `≥ 44×44px` en todo el rango móvil y tableta.

11. **`MED-08` — Protección contra pérdida de cambios y confirmación en `"Descartar"` en Taller:**
    - `WorkshopEquipmentCard.tsx` y `WorkshopDiagnosisSection.tsx` notifican `onDirtyChange` a `WorkshopOrderDetailPage.tsx` e implementan confirmación inline en 2 pasos al pulsar `"Descartar"` (enfocando `"Seguir editando"`).
    - `WorkshopOrderDetailPage.tsx` bloquea salidas con `useBlocker` + `beforeunload` + diálogo accesible cuando `equipmentDirty || diagnosisDirty`.

12. **`MED-10` — `noValidate`, `inputMode="decimal"` y labels únicos en formularios de Taller:**
    - `WorkshopEquipmentCard.tsx` y `WorkshopDiagnosisSection.tsx` incorporan `noValidate` evitando tooltips nativos inconsistentes.
    - `WorkshopItemsTable.tsx` agrega `inputMode="decimal"` en todos los campos numéricos y asocia `htmlFor`/`id` únicos en las tarjetas móviles de edición.

13. **`MED-11` — Ergonomía táctil en `AssignmentCard` y error visible en `ClientFormModal`:**
    - `AssignmentCard.tsx` eleva los botones/enlaces `tel:`, `"Abrir en Maps"`, `"Copiar"` y `"Sin fecha"` a `min-h-[44px]` (`lg:min-h-[30px]` en escritorio) con `gap-2` y reutiliza `copyTextWithFallback`.
    - `ClientFormModal.tsx` ancla el banner `{error}` dentro del footer fijo justo encima de los botones de guardar/cancelar para que siempre permanezca visible sin scroll.

14. **`MED-12` — Protección contra cambios sin guardar en `LogDetailPage` y `SignaturePad.handleClear()`:**
    - `LogDetailPage.tsx` protege cambios sin guardar en edición o firma (`isEditDirty || hasUnsavedSignature`) mediante `useBlocker`, `beforeunload` y modal `useDialogA11y`.
    - `SignaturePad.tsx` corrige `handleClear()` para preservar `containerRef.current.clientWidth` cuando no está en vista previa, evitando colapso del canvas al rotar/limpiar.

15. **`MED-13` — Inputs accesibles, `<h1>` en `/new` y zoom `100%`/`200%` en `PhotoLightboxModal`:**
    - Se añadieron `aria-label` explícitos a los 4 inputs detectados (`AssignmentsFilterBar`, `ClientEquipmentStep`, `ServiceChecklistStep`, `CameraCapture`).
    - Se añadió `<h1 className="sr-only">Nueva Bitácora de Servicio</h1>` en `WizardHeader.tsx` y `max-w-none` en los `<h2>` del wizard.
    - `PhotoLightboxModal.tsx` incorpora zoom `100%` / `200%` (botón `ZoomIn`/`ZoomOut`, doble clic sobre la imagen y atajos `+`/`-`/`0`) con contenedor desplazable y controles fijos.

16. **`MED-14` — Consistencia temporal en Dashboard (`nowTick` + `Date.parse()`):**
    - `useDashboardData.ts` agrega `nowTick` refrescado cada 60 segundos y en `visibilitychange` para mantener vigentes atrasos y agenda de hoy, reemplaza comparaciones lexicográficas por `Date.parse()` (también en `useServiceLogWizard.ts`) e integra `!hasCompletedInitialSync` en `isInitialLoading`.

17. **`MED-15` — Rango `datetime` indexable y zona horaria en Reportes Ejecutivos:**
    - `ExecutiveReportView` (`backend/reports/views.py`) convierte `date_from`/`date_to` a límites `datetime` timezone-aware (`started_at__gte`, `started_at__lt`) respetando el parámetro IANA `tz` enviado automáticamente por `frontend/src/services/api.ts`, permitiendo uso de índices y coincidencia exacta con `offlineReportAggregator.ts`.

18. **`MED-16` — Alcance `"Servicio en Sitio"` y etiquetas legibles en Reportes y PDF:**
    - `ReportsHeader.tsx`, `reports/tasks.py` y `executive_report_pdf.html` aclaran explícitamente el alcance `"Servicio en Sitio (Bitácoras) · No incluye Taller Interno"`.
    - Se alinearon los labels de `ServiceType.SURVEY` (`"Levantamiento"`) y `Status` (`"Sincronizada"`, `"Firmada"`, `"Cerrada"`) en `backend/logs/models.py` (migración `0006`).
    - `_build_filters_summary_text` resuelve nombres reales de técnicos/clientes y etiquetas en español; el PDF elimina enums crudos (`({{ item.service_type }})`), `"cliente(s)"` y `"sinc."`, añadiendo aviso cuando el detalle se trunca a 200 filas.

19. **`MED-20` — Consistencia en cabeceras administrativas, `aria-describedby` y banners offline:**
    - `UserFormModal.tsx` aplica `aria-describedby` a `#user-username` solo cuando `!isEdit`.
    - `UsersHeader.tsx`, `OrganizationSettingsPage.tsx` y `ClientsHeader.tsx` unifican `tracking-[-0.03em]` y ocultan el badge redundante `Admin` en escritorio (`lg:hidden`).
    - `OrganizationSettingsPage.tsx` agrega `max-w-none` en `<h2>` y `motion-reduce:animate-none` en skeletons; `UsersPage.tsx`, `ClientsPage.tsx` y `ReportsStatusBanners.tsx` añaden `role="status"` a banners offline.

---

### Bajos (5 / 5)

20. **`LOW-01` — `is_superuser` en `/auth/me/` y redirección directa de `RECEPTION`:**
    - `UserMeSerializer` expone `is_superuser`; `AuthContext.isAdmin` considera `user?.role === 'ADMIN' || Boolean(user?.is_superuser)`.
    - `LoginPage.tsx` usa el usuario devuelto por `login()` para redirigir directamente a `/workshop` cuando `role === 'RECEPTION'`.

21. **`LOW-02` — Reseteo de `syncDrawerOpen` al cerrar sesión:**
    - `SyncContext.tsx` restablece `syncDrawerOpen` a `false` en un `useEffect` cuando `!isAuthenticated`, impidiendo que el drawer reaparezca abierto al iniciar otra sesión.

22. **`LOW-04` — Detalles menores de Taller (aritmética, PDF, props y reseteo de modal):**
    - `WorkshopItemsTable.tsx` calcula subtotales y totales en centavos enteros exactos (`amountToCents`/`multiplyExactCents`).
    - `WorkshopEquipmentCard.tsx` y `WorkshopOrderDetailPage.tsx` renombran `isAdmin` → `canReassignTechnician` para reflejar el permiso real (`ADMIN` y `RECEPTION`).
    - `NewWorkshopOrderModal.tsx` resetea su formulario únicamente en la transición `open: false → true` (`prevOpenRef`).
    - `workshop/pdf_config.py` parametriza las cláusulas legales con `WORKSHOP_PDF_TERMS`; `workshop/pdf.py` y `workshop_order_pdf.html` eliminan `·` huérfanos y ramas redundantes.

23. **`LOW-05` — Detalles de Dashboard y Asignaciones:**
    - `SyncQueueAlert.tsx` corrige singular/plural (`"resguardada"` vs `"resguardadas"`).
    - `useDashboardData.ts` reutiliza `compareAssignmentsPriority` para elegir la próxima asignación de forma consistente con `/assignments`.
    - `useAssignments.ts` alinea el contador del chip `"Hoy"` con el `statusFilter` activo y agrega guards síncronos (`busyIdRef`, `cancellingTargetRef`); `AssignmentFormModal.tsx` agrega `submittingLockRef`.

24. **`LOW-06` — Detalles de Bitácoras y Firmas:**
    - `SignaturePad.tsx` usa `useId()` para evitar colisiones de IDs en múltiples pads simultáneos.
    - `LogEditPanel.tsx` agrega límites `maxLength` y contadores `.measured` en hallazgos y trabajo realizado.
    - `NotifyReportModal.tsx` recibe `isOnline` y deshabilita envíos offline con aviso claro; `LogAuditSidebar.tsx` adopta `copyTextWithFallback`.

---

## 4. Mejoras Visuales Aplicadas con `pbakaus/impeccable`

> **Nota técnica:** El binario `scripts/impeccable` no está disponible en el entorno aislado sin red, por lo que las pautas de `pbakaus/impeccable` se aplicaron consultando directamente `SKILL.md`, `reference/craft-floor.md`, `reference/operate.md`, `design.md` y `frontend/src/tokens.css`, garantizando estricto apego a tokens OKLCH y cero estilos ad-hoc.

| ID | Componente | Mejora visual y de interacción aplicada |
| :--- | :--- | :--- |
| **`HIGH-15`** | `WorkshopSummaryWidget.tsx` | 4 tarjetas con affordance táctil y visual clara (`hover:border-[var(--color-border-strong)]`, transición de elevación sutil y flecha direccional), patrón *stretched-link* accesible en `"Urgentes"` sin enlaces anidados, y `flex-wrap` ordenado en `360px` con cifras `tabular-nums`. |
| **`HIGH-20`** | `ClientsPage` / `ClientsKpiStrip.tsx` / `ClientsFiltersBar.tsx` / `ClientsHeader.tsx` | Eliminación del ruido visual para `RECEPTION` (sin badge `Admin`, sin tarjetas/pestañas de `Inactivos` vacías), reemplazado por una banda compacta de clientes activos equilibrada con el buscador. |
| **`MED-02`** | `Layout.tsx` | Barra inferior móvil balanceada para `ADMIN` priorizando flujos operativos diarios (`Inicio`, `Bitácoras`, `Taller`, `Clientes`) y elevando módulos administrativos al menú de perfil con indicador `ChevronDown` y estados activos coherentes. |
| **`MED-11`** | `AssignmentCard.tsx` | Controles de acción (`tel:`, `"Abrir en Maps"`, `"Copiar"`, `"Sin fecha"`) promovidos a `min-h-[44px]` en móvil/tableta (`lg:min-h-[30px]` en escritorio) con ritmo uniforme `gap-2` y bordes `1px` sobre superficies semánticas. |
| **`MED-13`** | `PhotoLightboxModal.tsx` | Barra superior consolidada con control explícito de zoom `100%`/`200%` (`ZoomIn`/`ZoomOut`), soporte táctil/doble clic y viewport desplazable manteniendo flechas `Anterior`/`Siguiente` ancladas sin obstruir la evidencia fotográfica. |
| **`MED-20`** | `UsersHeader.tsx`, `OrganizationSettingsPage.tsx`, `ClientsHeader.tsx` | Tipografía de encabezados unificada (`tracking-[-0.03em]`), eliminación de insignias `Admin` redundantes en escritorio (`lg:hidden`), títulos sin corte artificial (`max-w-none`) y skeletons respetuosos de `motion-reduce:animate-none`. |

---

## 5. Evidencia de Validación

### 5.1 Migraciones Django

```text
Migrations for 'logs':
  logs/migrations/0006_alter_serviceassignment_service_type_and_more.py
    ~ Alter field service_type on serviceassignment
    ~ Alter field service_type on servicelog
    ~ Alter field status on servicelog
Migrations for 'workshop':
  workshop/migrations/0004_workshoporder_intake_signed_by_name.py
    + Add field intake_signed_by_name to workshoporder

Running migrations:
  Applying logs.0006_alter_serviceassignment_service_type_and_more... OK
  Applying workshop.0004_workshoporder_intake_signed_by_name... OK
```

### 5.2 Pruebas de Backend (`logs`, `reports`, `workshop`)

Comando ejecutado:
```bash
docker compose exec -T backend python manage.py test logs reports workshop -v 2
```

Resultado:
```text
Found 37 test(s).
...
test_auth_me_exposes_is_superuser_and_unified_labels_phase2 (logs.tests.BitacoraAPITests.test_auth_me_exposes_is_superuser_and_unified_labels_phase2) ... ok
test_executive_report_datetime_tz_and_pdf_labels_phase2 (reports.tests.ReportsModuleTests.test_executive_report_datetime_tz_and_pdf_labels_phase2) ... ok
test_intake_signed_by_name_and_pdf_cleanups_phase2 (workshop.tests.WorkshopAPITests.test_intake_signed_by_name_and_pdf_cleanups_phase2) ... ok
...
----------------------------------------------------------------------
Ran 37 tests in 66.313s

OK
```

### 5.3 Build de Producción Frontend (TypeScript + Vite)

Comando ejecutado:
```bash
docker compose build frontend
```

Resultado:
```text
 => [builder 6/6] RUN npm run build                                       16.5s
 => [stage-1 3/3] COPY --from=builder /app/dist /usr/share/nginx/html      0.0s
[+] Building 17.1s (17/17) FINISHED
 ✔ Image bitacora-pwa-frontend Built                                       17.1s
```
*(0 errores de TypeScript en `tsc -b` y 0 errores de empaquetado en `vite build`.)*

### 5.4 Resumen `git diff --stat`

*(Nota: el árbol de trabajo actual en `feat/workshop-module` acumula los cambios sin commitear de Fase 1 + Fase 2.)*

```text
 backend/core/auth.py                               |  51 ++
 backend/core/settings.py                           |   3 +-
 backend/core/urls.py                               |   6 +-
 backend/logs/models.py                             |   8 +-
 backend/logs/serializers.py                        | 196 +++++++-
 backend/logs/tests.py                              | 518 ++++++++++++++++++++-
 backend/logs/urls.py                               |   2 +
 backend/logs/views.py                              | 101 +++-
 backend/reports/tasks.py                           |  40 +-
 .../templates/reports/executive_report_pdf.html    |  40 +-
 .../reports/templates/reports/service_log_pdf.html |   4 +-
 backend/reports/tests.py                           | 103 ++++
 backend/reports/views.py                           | 114 +++--
 backend/workshop/models.py                         |  64 ++-
 backend/workshop/pdf.py                            |  51 +-
 backend/workshop/pdf_config.py                     |  68 +--
 backend/workshop/serializers.py                    | 145 +++++-
 .../templates/workshop/workshop_order_pdf.html     |  25 +-
 backend/workshop/tests.py                          | 350 ++++++++++++++
 backend/workshop/views.py                          | 204 ++++++--
 frontend/index.html                                |   4 +-
 frontend/src/App.tsx                               |   9 +
 frontend/src/components/CameraCapture.tsx          | 173 ++++---
 frontend/src/components/ClientFormModal.tsx        |  79 ++--
 frontend/src/components/Layout.tsx                 | 408 +++++++++-------
 frontend/src/components/SignaturePad.tsx           |  26 +-
 frontend/src/components/SyncStatusBadge.tsx        | 239 ++++++----
 frontend/src/components/ThemeSwitcher.tsx          |   4 +-
 .../src/components/assignments/AssignmentCard.tsx  |  29 +-
 .../components/assignments/AssignmentFormModal.tsx |  21 +-
 .../assignments/AssignmentsFilterBar.tsx           |   5 +
 .../components/log-detail/CloseLogConfirmModal.tsx |  44 +-
 .../src/components/log-detail/LogAuditSidebar.tsx  |  32 +-
 .../src/components/log-detail/LogEditPanel.tsx     |  52 ++-
 .../components/log-detail/NotifyReportModal.tsx    |  59 +--
 .../components/log-detail/PhotoLightboxModal.tsx   | 169 ++++---
 frontend/src/context/AuthContext.tsx               | 105 ++++-
 frontend/src/context/SyncContext.tsx               |   9 +-
 frontend/src/db/indexedDb.ts                       |  69 +++
 .../features/clients/ClientsEmptyOrErrorState.tsx  |  12 +-
 .../src/features/clients/ClientsFiltersBar.tsx     |  74 +--
 frontend/src/features/clients/ClientsHeader.tsx    |  17 +-
 frontend/src/features/clients/ClientsKpiStrip.tsx  |  28 ++
 frontend/src/features/dashboard/DraftsBanner.tsx   |  29 +-
 .../src/features/dashboard/NextAssignmentCard.tsx  |  40 +-
 frontend/src/features/dashboard/SyncQueueAlert.tsx |   4 +-
 .../features/dashboard/WorkshopSummaryWidget.tsx   | 156 +++++--
 .../src/features/dashboard/useDashboardData.ts     |  57 ++-
 frontend/src/features/reports/ReportsHeader.tsx    |   4 +-
 .../src/features/reports/ReportsStatusBanners.tsx  |   5 +-
 .../features/reports/offlineReportAggregator.ts    |  15 +-
 .../service-log-wizard/ClientEquipmentStep.tsx     |   5 +-
 .../service-log-wizard/ServiceChecklistStep.tsx    |   5 +-
 .../features/service-log-wizard/WizardHeader.tsx   |   1 +
 .../service-log-wizard/useServiceLogWizard.ts      | 137 +++++-
 frontend/src/features/users/UserFormModal.tsx      |   6 +-
 frontend/src/features/users/UsersHeader.tsx        |   4 +-
 .../features/workshop/NewWorkshopOrderModal.tsx    |  22 +-
 .../workshop/WorkshopDeliveryConfirmModal.tsx      |  40 +-
 .../workshop/detail/WorkshopDiagnosisSection.tsx   |  66 ++-
 .../workshop/detail/WorkshopEquipmentCard.tsx      |  62 ++-
 .../workshop/detail/WorkshopItemsTable.tsx         | 142 ++++--
 .../workshop/detail/WorkshopOrderSidebar.tsx       |  84 +++-
 .../detail/WorkshopPhotoGallerySection.tsx         |  21 +-
 .../detail/WorkshopSignaturesSection.tsx           |  69 ++-
 frontend/src/features/workshop/useWorkshopBoard.ts | 100 +++-
 frontend/src/hooks/useAssignments.ts               | 106 +++--
 frontend/src/hooks/useSyncQueue.ts                 |  43 +-
 frontend/src/pages/ClientsPage.tsx                 |  14 +-
 frontend/src/pages/LogDetailPage.tsx               |  90 +++-
 frontend/src/pages/LoginPage.tsx                   |  21 +-
 frontend/src/pages/NewServiceLogPage.tsx           | 100 ++--
 frontend/src/pages/UsersPage.tsx                   |   5 +-
 frontend/src/pages/WorkshopBoardPage.tsx           |  46 +-
 frontend/src/pages/WorkshopOrderDetailPage.tsx     | 330 +++++++++++--
 frontend/src/services/api.ts                       |  95 +++-
 frontend/src/services/workshopApi.ts               |  20 +-
 frontend/src/types/index.ts                        |  11 +
 frontend/src/types/workshop.ts                     |   3 +
 frontend/vite.config.ts                            |   6 +-
 nginx/default.conf                                 |  22 +-
 81 files changed, 4568 insertions(+), 1178 deletions(-)
```

**Nuevos archivos de Fase 2 (sin seguimiento aún en git):**
- `backend/logs/migrations/0006_alter_serviceassignment_service_type_and_more.py`
- `backend/workshop/migrations/0004_workshoporder_intake_signed_by_name.py`
- `frontend/src/hooks/useDialogA11y.ts`
- `frontend/src/utils/clipboard.ts`
- `docs/audits/remediacion-fase2-ux-flujos.md`
