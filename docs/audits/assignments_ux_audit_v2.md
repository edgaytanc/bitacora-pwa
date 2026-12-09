# Re-Auditoría UX/UI Heurística de Verificación (v2) — Módulo de Asignaciones de Servicio (`/assignments`)

**Fecha:** 2026-12-09  
**Línea base:** [assignments_ux_audit.md](file:///home/david/workspace/python/bitacora-pwa/docs/audits/assignments_ux_audit.md) (puntaje inicial: **4.8 / 10**)  
**Alcance verificado (solo lectura):** Fases 1, 2 y 3 implementadas sobre sistema de diseño y layout ([design.md](file:///home/david/workspace/python/bitacora-pwa/design.md), [tokens.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css), [base.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/base.css), [index.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/index.css), [Layout.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx)), módulo modularizado ([AssignmentsPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx), [useAssignments.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useAssignments.ts), [assignmentSchedule.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/utils/assignmentSchedule.ts), `frontend/src/components/assignments/*`, [StatusBadges.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/StatusBadges.tsx)) y capa Offline-First/API ([useSyncQueue.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts), [indexedDb.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/db/indexedDb.ts), [api.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts)).  
**Modalidad:** Solo lectura (sin modificaciones al código fuente).

---

## 1. Resumen Ejecutivo — Antes vs. Después

Tras completar las Fases 1, 2 y 3, el módulo de **Asignaciones de Servicio (`/assignments`)** ascendió de un puntaje global de **4.8 / 10** a **9.4 / 10** (**+4.6 puntos**): **los 18 hallazgos originales fueron cerrados** (**5/5 Críticos**, **6/6 Altos**, **5/5 Medios** y **2/2 Bajos**) y **no se introdujeron regresiones críticas ni altas**.

- **Experiencia del Técnico en campo (`360px`–`430px`):** Identifica en segundos qué órdenes están vencidas o programadas para hoy mediante badges temporales y KPIs clicables (`Vencidas · Hoy · En progreso · Completadas`), ve si tiene un borrador local en curso (`Borrador · Paso X/3`) con CTA primario `48px` (`Continuar borrador` / `Registrar Bitácora` / `Iniciar Bitácora`), puede llamar o abrir ubicación en Google Maps/copiar dirección desde la tarjeta, y recibe feedback veraz sobre sincronización offline y errores reales con botón **`Reintentar sync`**.
- **Experiencia del Administrador / Supervisor (escritorio y móvil):** Despacha sin fricción en un modal `z-modal` con cabecera/footer fijos, `isDirty`, `Escape`, validaciones locales estrictas y preservación de `asset_tag` y clientes/técnicos inactivos; confirma acciones destructivas o sensibles mediante `CancelAssignmentModal` y checkbox de impacto; filtra por estado, ventana de fecha, tipo de servicio, cliente y técnico (con respaldo offline) y restablece filtros en 1 clic.

### Tabla comparativa de puntajes (1–10)

| Eje crítico de evaluación | Antes (v1) | Después (v2) | Variación | Estado actual |
| :--- | :---: | :---: | :---: | :--- |
| **1. Diferenciación por rol y velocidad operativa (Admin/Supervisor vs Técnico)** | 5.5 / 10 | **9.4 / 10** | **+3.9** | Sobresaliente: urgencia local (`Vencida`/`Hoy`/`Mañana`), orden priorizado, `serviceLogDrafts` (`Continuar borrador`), `tel:`/Maps/Copiar, KPIs clicables por rol, filtros de fecha y tipo de servicio con respaldo offline de técnicos y trazabilidad `Asignada por`. Detalle menor en `N-02`. |
| **2. Integridad de datos, validaciones y acciones sensibles** | 4.0 / 10 | **9.4 / 10** | **+5.4** | Sobresaliente: `CancelAssignmentModal` con alerta `IN_PROGRESS`, alerta + checkbox en cambios manuales sensibles, `isDirty`/`Escape`/focus trap, `parseLocalDateTimeInput` + aviso de fecha pasada, fin de auto-selección, preservación `asset_tag`/`(Inactivo)`, `maxLength={200}` y `API_FIELD_LABELS`. Detalle menor en `N-03`. |
| **3. Jerarquía visual, modularización, temas y ergonomía móvil (`360px`–`430px` / escritorio)** | 5.0 / 10 | **9.2 / 10** | **+4.2** | Muy sólido: `AssignmentsPage` -68% (365 líneas), 6 subcomponentes + hook + utilidades, `z-modal` portal, `bg-ink/40`, tarjetas canceladas `bg-paper-3/50` sin `opacity-65`, `max-w-none` en los 7 encabezados, modal con header/footer fijos, `16px` anti-zoom en los 7 selects/inputs y `≥ 44px` en controles principales. Detalle en `N-01`. |
| **4. Estados de carga, vacíos, errores y resiliencia Offline-First** | 4.5 / 10 | **9.5 / 10** | **+5.0** | Sobresaliente: `AbortController` end-to-end, `loadError`/`usersError` con `Reintentar`, `AssignmentsSkeleton` sin CLS ni flash vacío, vistas dedicadas `error` y `filtered_empty` con `Limpiar filtros`, `syncSingleAssignment` tipado + `try/catch` separado, `AssignmentSyncStateBadge` + `syncError` inline, nota offline en tarjetas Admin y purga condicionada `complete === true`. |
| **Promedio global** | **4.8 / 10** | **9.4 / 10** | **+4.6** | **Listo para uso diario en campo y oficina (0 críticos, 0 altos abiertos).** |

---

## 2. Matriz de Estado de los 18 Hallazgos Originales

| ID | Severidad original | Estado v2 | Evidencia verificada (`archivo:línea`) | Observaciones |
| :---: | :---: | :---: | :--- | :--- |
| **C-01** | Crítico | **Resuelto** | `AssignmentFormModal.tsx:237-355, 458-527` | Modal portado a `document.body` con `z-modal`, `bg-ink/40 backdrop-blur-[1px]`, bloqueo de scroll del `body`, focus trap + restauración de foco, cierre por `Escape` y protección `isFormDirty` con confirmación inline `discardConfirmOpen`. |
| **C-02** | Crítico | **Resuelto** | `CancelAssignmentModal.tsx:19-232`; `AssignmentFormModal.tsx:212-235, 398-403, 833-852, 884`; `useAssignments.ts:710-763` | Confirmación contextual `CancelAssignmentModal` (`z-modal`, `Escape`, alerta `IN_PROGRESS`, aviso `!isOnline`) y alerta inline `role="alert"` + checkbox obligatorio en edición para `CANCELLED`, `COMPLETED` sin `latestServiceLogId` y reapertura de `COMPLETED`. |
| **C-03** | Crítico | **Resuelto** | `useSyncQueue.ts:33, 46, 477-506`; `useAssignments.ts:548-662`; `StatusBadges.tsx:250-287`; `AssignmentCard.tsx:174, 184-208` | `syncSingleAssignment` tipado (`'synced' \| 'queued' \| 'offline' \| 'not_found'`), `try/catch` separados Dexie/red con mensajes veraces, `AssignmentSyncStateBadge` (`SYNCING`/`PENDING`/`ERROR`) y alerta inline `syncError` con botón **`Reintentar sync`**. |
| **C-04** | Crítico | **Resuelto** | `useAssignments.ts:141-214, 422-519`; `AssignmentsSkeleton.tsx:1-60`; `AssignmentsPage.tsx:79-84, 140-163, 228-259`; `AssignmentsFilterBar.tsx:184-205`; `AssignmentFormModal.tsx:547-565` | `AbortController` en carga inicial, refresco, reintento de usuarios y mutaciones; `loadError` y `usersError` explícitos sin `.catch(() => {})`; skeleton sin destello vacío; vista dedicada de error + banner con **`Reintentar`** y **`Reintentar carga de técnicos`**. |
| **C-05** | Crítico | **Resuelto** | `assignmentSchedule.ts:53-91, 266-325`; `AssignmentFormModal.tsx:70-86, 175-209, 357-452, 669-681`; `api.ts:372-389` | `parseLocalDateTimeInput` estricto + ordenamiento numérico; sin auto-selección en creación; preservación `(Inactivo)` y `asset_tag` en edición; advertencia no bloqueante por fecha pasada; bloqueo `!isOnline`, guardia `savingForm` y `AbortSignal`. *(Ver nota menor `N-03`).* |
| **A-01** | Alto | **Resuelto** | `assignmentSchedule.ts:130-216, 251-325`; `AssignmentCard.tsx:62-100, 173, 296-315` | Urgencia en hora local (`Vencida · hace …`, `Hoy · HH:mm`, `Mañana · HH:mm`, `Sin fecha`) solo en órdenes activas y ordenamiento `IN_PROGRESS` → `PENDING` vencidas → hoy → futuras → sin fecha → `COMPLETED` recientes → `CANCELLED`. |
| **A-02** | Alto | **Resuelto** | `assignmentSchedule.ts:218-249`; `useAssignments.ts:112-113, 231-247, 356-383`; `AssignmentsFilterBar.tsx:134-179, 250-296`; `AssignmentsPage.tsx:260-280` | Filtros por ventana de fecha y tipo de servicio, respaldo offline de técnicos desde `allAssignments`, contador `"Mostrando X de Y"`, botón **`Limpiar filtros`** en barra y en estado dedicado `showFilteredEmpty`. *(Ver nota menor `N-02`).* |
| **A-03** | Alto | **Resuelto** | `useAssignments.ts:67, 78-91, 664-708`; `AssignmentCard.tsx:51-60, 143-158, 175-180, 235-293, 356-403` | Lectura reactiva de `db.serviceLogDrafts` (`Borrador · Paso X/3`), CTA `min-h-[48px] w-full sm:w-auto` adaptativo (`Continuar borrador` / `Registrar Bitácora` / `Iniciar Bitácora`), `handleStartServiceLog` con `busyId` y `assignment` actualizado, `tel:`, `Abrir en Maps` y `Copiar`. *(Ver mejora `N-01`).* |
| **A-04** | Alto | **Resuelto** | `AssignmentsFilterBar.tsx:91-178, 219, 240, 263, 290`; `AssignmentsPage.tsx:181`; `AssignmentFormModal.tsx:495, 757, 773, 789, 805`; `CancelAssignmentModal.tsx:138` | `field-input sm:text-xs` en los 7 campos afectados (restaurando `16px` en `< 640px`), botones `X` en `h-11 w-11 sm:h-8 sm:w-8`, tabs de estado, chips de fecha y `Limpiar filtros` en `min-h-[44px] sm:min-h-[34px]`. *(Ver `N-01` para micro-pills inline añadidos en Fases 2–3).* |
| **A-05** | Alto | **Resuelto** | `AssignmentsPage.tsx:1-365`; `useAssignments.ts:1-822`; `assignmentSchedule.ts:1-325`; `components/assignments/*` (6 archivos) | Monolito reducido de 1,129 a 365 líneas (-68%); estado del modal aislado en `AssignmentFormModal.tsx` eliminando re-renders del listado al teclear; eliminada copia previa de `CancelAssignmentModal.tsx`. |
| **A-06** | Alto | **Resuelto** | `AssignmentsPage.tsx:91, 235, 265, 286`; `AssignmentCard.tsx:213`; `AssignmentFormModal.tsx:473-534, 858-901`; `CancelAssignmentModal.tsx:124` | `max-w-none` aplicado en los 7 encabezados `<h1>`/`<h2>`; modal con `flex max-h-[88dvh] flex-col`, cabecera fija, cuerpo scrollable y footer fijo con `formError` visible sobre los botones. |
| **M-01** | Medio | **Resuelto** | `AssignmentsKpiStrip.tsx:34-134`; `useAssignments.ts:385-420`; `AssignmentsPage.tsx:91-93`; `AssignmentsFilterBar.tsx:86-90`; `AssignmentCard.tsx:318-326` | 4 KPIs clicables (`aria-pressed`) adaptados por rol, retirado badge `"Admin"` redundante del `<h1>`, placeholder de buscador adaptado y fila `"Técnico:"` oculta para Técnicos. |
| **M-02** | Medio | **Resuelto** | `api.ts:129-150`; `AssignmentFormModal.tsx:68, 381-384, 698` | Etiquetas en español añadidas en `API_FIELD_LABELS` (`technician`, `title`, `summary`, `location_notes`, `scheduled_for`, `equipment_info`, `status`) y `maxLength={200}` en `#assign-title`. |
| **M-03** | Medio | **Resuelto** | `useAssignments.ts:475`; `AssignmentCard.tsx:432-437` | `refreshClients({ force: true, signal })` incluido en `handleRefresh` para Admin y nota contextual inline `"Requiere conexión para editar o cancelar"` en tarjetas cuando `!isOnline`. |
| **M-04** | Medio | **Resuelto** | `AssignmentFormModal.tsx:466`; `CancelAssignmentModal.tsx:108`; `AssignmentCard.tsx:161-165, 213-215`; `StatusBadges.tsx:258-287` | Backdrop unificado `bg-ink/40 backdrop-blur-[1px]`, tarjetas canceladas con `bg-paper-3/50` + `text-muted line-through` solo en título (sin `opacity-65` global) y `AssignmentSyncStateBadge` alineado con `StatusBadges.tsx`. |
| **M-05** | Medio | **Resuelto** | `api.ts:344-370`; `useSyncQueue.ts:120, 136-147`; `useAssignments.ts:53-54, 134-139` | `fetchAllAssignments` devuelve `{ items, complete }`, purga `staleIds` solo si `complete === true` y `statusFilter` se sincroniza automáticamente con los tabs válidos del rol activo. |
| **B-01** | Bajo | **Resuelto** | `AssignmentFormModal.tsx:652-660, 744-807` | `<label htmlFor>` + `id` en los 4 campos de equipo (`Marca`, `Modelo`, `Número de serie`, `Ubicación del equipo`) y botón rápido `"Sin fecha"` junto a `assign-scheduled`. |
| **B-02** | Bajo | **Resuelto** | `AssignmentCard.tsx:348-352` | Trazabilidad `"Asignada por {item.createdByName}"` visible en el pie de tarjeta para Admin. *(La etiqueta compacta `"Agenda"` en `Layout.tsx:402` se conservó intencionalmente para la barra inferior móvil de 5 columnas en `360px`).* |

---

## 3. Nuevos Hallazgos y Regresiones Detectadas (v2)

No se detectaron regresiones **Críticas** ni **Altas**. Se identificaron 3 detalles menores de pulido introducidos durante las Fases 2 y 3:

### Medio

#### N-01 · Micro-controles inline añadidos en Fases 2–3 (`tel:`, `Abrir en Maps`, `Copiar`, `Sin fecha`) quedan en `~22px` de alto en móvil y `handleCopyAddress` carece de fallback sobre HTTP
- **Ubicación:** [AssignmentCard.tsx:143-151, 237-244, 265-290](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/assignments/AssignmentCard.tsx#L237-L290); [AssignmentFormModal.tsx:652-660](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/assignments/AssignmentFormModal.tsx#L652-L660)
- **Rol afectado:** Técnico en campo (`tel:`, `Maps`, `Copiar`) y Administrador (`Sin fecha`) en `360px`–`430px`
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #7 (Eficiencia de uso) · **Eje 3 (Ergonomía móvil)**
- **Qué ocurre:**
  1. Aunque todos los controles primarios y de navegación cumplen `≥ 44px`, los 4 micro-controles secundarios añadidos en Fases 2 y 3 usan `px-2 py-0.5 text-[11px]` (~22–24px de altura táctil en `< 640px`).
  2. `handleCopyAddress` (`AssignmentCard.tsx:143-151`) utiliza únicamente `navigator.clipboard.writeText(...)`; en despliegues internos sin HTTPS (`http://`), esa API falla silenciosamente sin fallback `<textarea>` + `document.execCommand('copy')` (patrón ya usado en `LogAuditSidebar.tsx`).
- **Impacto real:** En pantalla táctil en movimiento, tocar `"Abrir en Maps"`, el teléfono o `"Sin fecha"` requiere precisión extra; y `"Copiar"` no responde si la PWA se prueba en red local sobre HTTP.
- **Solución técnica concreta:** Elevar la altura en `< 640px` a `min-h-[36px] px-2.5 sm:min-h-0 sm:py-0.5` (o `min-h-[44px]` con separación `gap-2`) y añadir fallback `<textarea>` en `handleCopyAddress` cuando `navigator.clipboard` no esté disponible.

---

### Bajo

#### N-02 · Discrepancia menor de conteo en el chip `"Hoy"` cuando se visualiza el tab `"Todas"`
- **Ubicación:** [useAssignments.ts:266-268](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useAssignments.ts#L266-L268); [assignmentSchedule.ts:238-241](file:///home/david/workspace/python/bitacora-pwa/frontend/src/utils/assignmentSchedule.ts#L238-L241); [AssignmentsFilterBar.tsx:143, 163-175](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/assignments/AssignmentsFilterBar.tsx#L143)
- **Rol afectado:** Administrador / Supervisor (y Técnico en tab `"Todas"`)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado) y #4 (Consistencia) · **Eje 1**
- **Qué ocurre:** `counts.today` (`useAssignments.ts:266`) cuenta únicamente asignaciones **activas** (`PENDING`/`IN_PROGRESS`) programadas para hoy, mientras que `matchesDateWindow(item, 'TODAY')` (`assignmentSchedule.ts:238-241`) incluye también órdenes `COMPLETED` o `CANCELLED` programadas hoy. Si un administrador en tab `"Todas"` tiene 2 órdenes activas y 3 completadas hoy, el chip muestra `Hoy 2` pero la lista muestra `"Mostrando 5 de N"`.
- **Solución técnica concreta:** Alinear ambos criterios: o bien calcular el badge del chip `"Hoy"` sobre el conjunto de estados visibles del tab actual (conservando `counts.today` activo para el KPI del técnico), o restringir el KPI `"Hoy"` a `statusFilter = 'ACTIVE'` también para Admin.

#### N-03 · Guardias de doble envío en modal y acciones dependen de estado React (`savingForm`/`busyId`) en vez de `useRef` síncrono
- **Ubicación:** [AssignmentFormModal.tsx:289, 359](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/assignments/AssignmentFormModal.tsx#L359); [useAssignments.ts:550, 618, 666, 728](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useAssignments.ts#L550)
- **Rol afectado:** Ambos
- **Heurística / Eje:** Heurística #5 (Prevención de errores) · **Eje 2**
- **Qué ocurre:** Las guardias `if (savingForm) return;` y `if (busyId === item.id) return;` funcionan correctamente tras el re-render, pero ante dos pulsaciones de `Enter` o doble tap en el mismo tick previo al commit de React existe una micro-ventana antes de que el estado pase a `true`.
- **Solución técnica concreta:** Validar y bloquear usando `savingFormRef.current` / `busyIdRef.current` de forma síncrona al inicio del handler y liberarlo en `finally`.

---

## 4. Veredicto Operativo

- **Puntaje global:** **9.4 / 10** (**+4.6 puntos** respecto al `4.8 / 10` inicial).
- **Cierre de auditoría v1:** **18 / 18 hallazgos cerrados** (5/5 Críticos, 6/6 Altos, 5/5 Medios, 2/2 Bajos), con **0 regresiones críticas ni altas**.
- **Veredicto explícito:** **El módulo de Asignaciones de Servicio (`/assignments`) está LISTO para uso diario en campo y oficina** tanto para **Técnicos en campo** como para **Administradores / Supervisores**. Los tres detalles identificados en v2 (`N-01` Medio, `N-02` y `N-03` Bajos) no bloquean ni comprometen la operación diaria y pueden atenderse opcionalmente en una pasada breve de refinamiento.
