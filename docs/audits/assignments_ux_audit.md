# Auditoría UX/UI Heurística — Módulo de Asignaciones de Servicio (`/assignments`)

**Fecha:** 2026-12-09  
**Alcance (solo lectura):** Vista `/assignments` ([AssignmentsPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx), 1,129 líneas / ~43.5 KB), badges de estado ([StatusBadges.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/StatusBadges.tsx)), sistema de diseño y layout ([design.md](file:///home/david/workspace/python/bitacora-pwa/design.md), [tokens.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css), [base.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/base.css), [index.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/index.css), [Layout.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx)), capa Offline-First ([useSyncQueue.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts), [indexedDb.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/db/indexedDb.ts)) y capa API ([api.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts)).  
**Contexto operativo:** PWA Offline-First con dos personas de uso claramente diferenciadas:
- **Técnico en campo (`360px`–`430px`, red intermitente):** necesita saber en segundos qué servicios tiene vencidos o programados para hoy, ver dirección/contacto/equipo e iniciar o continuar su bitácora (`/new?assignment=<id>`) en un toque, incluso sin señal.
- **Administrador / Supervisor (escritorio y móvil):** necesita despachar órdenes sin errores de captura, filtrar rápidamente por técnico, cliente, estado, tipo de servicio o fecha, reasignar/editar y cancelar órdenes con seguridad.

**Marco de evaluación:** 10 Heurísticas de Usabilidad de Jakob Nielsen + 4 ejes críticos del módulo de Asignaciones.  
**Estado:** Solo lectura (auditoría diagnóstica previa a aprobación de Fase 1).

---

## 1. Resumen Ejecutivo

### Diagnóstico general (y experiencia por rol)

El módulo de Asignaciones cuenta con una base funcional sólida en el sistema visual `Console` (`tokens.css` OKLCH claro/oscuro, superficies hairline `.surface-card` y `.panels`, tipografía tabular `.measured` en contadores y fechas) y ya persiste las órdenes en IndexedDB (`db.serviceAssignments`) con lectura reactiva (`useLiveQuery`) y actualización optimista del estado operativo en campo.

No obstante, la auditoría del código real revela **fallas críticas de confiabilidad operativa, integridad de datos, jerarquía de capas (`z-index`) y resiliencia Offline-First** que afectan a ambos roles:

- **Experiencia del Técnico en campo:** Aunque puede consultar asignaciones cacheadas offline e ir en 1 clic a `/new?assignment=<id>`, **no dispone de señales visuales de urgencia ("Vencida" / "Hoy")**, sus KPIs son estáticos e idénticos a los del administrador, los borradores locales en curso (`db.serviceLogDrafts`) no se reflejan en las tarjetas, el teléfono y la dirección no son accionables (`tel:` / mapa) y **cualquier error real de sincronización (`syncStatus === 'ERROR'`) se oculta tras un badge ámbar genérico `"Sync pendiente"`** acompañado de falsos banners verdes de éxito.
- **Experiencia del Administrador / Supervisor:** Puede crear, editar y cancelar asignaciones, pero el modal de despacho usa **`z-50` y queda cubierto por el header (`z-sticky: 200`) y la navegación (`z-sticky-nav: 300`)**, **cancelar una orden ejecuta el cambio en un solo clic sin confirmación**, el modal carece de protección `isDirty` y cierre por `Escape`, preselecciona automáticamente el primer cliente/técnico alfabético (riesgo de despacho equivocado), pierde silenciosamente `equipmentInfo.asset_tag` y opciones de clientes/técnicos inactivos al editar, y carece de filtros por fecha o tipo de servicio pese a que el backend ya los soporta.

### Puntaje por eje crítico (escala 1–10)

| Eje crítico de evaluación | Puntaje | Estado | Principal cuello de botella |
| :--- | :---: | :---: | :--- |
| **1. Diferenciación por rol y velocidad operativa (Admin/Supervisor vs Técnico)** | **5.5 / 10** | Mejorable | Sin indicadores de "Hoy" / "Vencida", KPIs no interactivos ni adaptados al técnico, sin filtros de fecha/tipo de servicio ni `"Limpiar filtros"`, borradores locales invisibles y datos de contacto/ubicación no accionables en campo. |
| **2. Integridad de datos, validaciones y acciones sensibles** | **4.0 / 10** | Crítico | Cancelación en 1 clic sin confirmación, sin `isDirty` ni `Escape` en modal, `new Date(formScheduledFor).toISOString()` sin validar fuera de `try/catch`, auto-selección de primer cliente/técnico, borrado silencioso de `asset_tag`, sin guardia de doble envío ni bloqueo offline en submit. |
| **3. Jerarquía visual, modularización, temas y ergonomía móvil (`360px`–`430px` / escritorio)** | **5.0 / 10** | Mejorable | Modal en `z-50` tapado por header/nav (`z-200`/`z-300`), 6 inputs con `field-input text-xs` rompiendo `16px` anti-zoom iOS, 4 tipos de targets `< 44px`, `base.css:9` recortando títulos `h1`/`h2`, backdrop claro de bajo contraste y monolito de 1,129 líneas (~43.5 KB). |
| **4. Estados de carga, vacíos, errores y resiliencia Offline-First** | **4.5 / 10** | Crítico | Sin `AbortController`, errores de red y `/users/` silenciados (falsos vacíos sin `Reintentar`), flash de estado vacío en carga inicial, `syncStatus === 'ERROR'` disfrazado de `"Sync pendiente"`, falsos éxitos con `syncNow()` y riesgo de purga de caché > 20 páginas. |
| **Promedio global** | **4.8 / 10** | **Requiere Fase 1 antes de despliegue** | Priorizar seguridad de acciones (confirmación + `isDirty` + `z-modal`), veracidad de sync/errores con `AbortController`, y validación segura de fechas/formulario. |

### Top 3 prioridades inmediatas (Mayor frecuencia × impacto)

1. **Corregir capas del modal (`z-modal`), añadir confirmación a acciones sensibles y blindar el formulario (`isDirty`, validación de fechas locales, guardia `savingForm` y preservación de datos)** ([AssignmentsPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx), [api.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts)) — Elimina el solapamiento visual que tapa controles del modal, evita cancelaciones accidentales en 1 clic, previene despachos al cliente/técnico equivocado y evita errores no capturados por fecha inválida.
2. **Reparar la resiliencia Offline-First: `AbortController`, máquina de estados (carga inicial, vacío, sin resultados con `"Limpiar filtros"`, error de red con `"Reintentar"`) y visibilidad real de errores de sincronización** ([AssignmentsPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx), [useSyncQueue.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts), [StatusBadges.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/StatusBadges.tsx)) — Termina con los falsos banners verdes, expone `syncError` con acción de reintento y elimina los falsos estados vacíos cuando falla la red.
3. **Modularizar `AssignmentsPage.tsx` (1,129 líneas) y diferenciar la ergonomía por rol + móvil (`16px` anti-zoom, targets `≥ 44px`, urgencia "Vencida/Hoy", filtros de fecha/tipo y continuidad de borradores)** ([AssignmentsPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx)) — Acelera la operación en campo del técnico y el despacho del supervisor mientras elimina re-renders masivos y fricciones táctiles en `360px`–`430px`.

### Qué funciona bien ✓

- **Lectura reactiva desde IndexedDB para operación sin señal** ([AssignmentsPage.tsx:74-86](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L74-L86), [indexedDb.ts:148-149](file:///home/david/workspace/python/bitacora-pwa/frontend/src/db/indexedDb.ts#L148-L149)): El técnico accede a su agenda desde `db.serviceAssignments` con filtro estricto por `technicianId === user.id`, permitiendo consultar qué atender y dónde ir offline *(Heurística #1 y #7)*.
- **Preservación de mutaciones locales pendientes al refrescar desde el servidor** ([useSyncQueue.ts:125-131](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L125-L131)): `refreshAssignments()` respeta registros con `syncStatus !== 'SYNCED'`, evitando sobrescribir estados `IN_PROGRESS`/`COMPLETED` tomados en campo sin señal *(Heurística #5: Prevención de errores)*.
- **Badges de tipo de servicio y estado de negocio claros e icónicos** ([StatusBadges.tsx:180-248](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/StatusBadges.tsx#L180-L248)): `ServiceTypeBadge` y `AssignmentStatusBadge` combinan icono, texto en español y tokens semánticos (`accent`, `cool`, `ok`, `bad`, `paper-3`) sin depender únicamente del color *(Heurística #2 y #4)*.
- **Prellenado fluido hacia la captura de bitácora y retorno vinculado** ([AssignmentsPage.tsx:377](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L377), [useServiceLogWizard.ts:852-860](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/service-log-wizard/useServiceLogWizard.ts#L852-L860)): Pasar `/new?assignment=<id>` precarga cliente, equipo y servicio, y al finalizar actualiza localmente `status: 'COMPLETED'` y `latestServiceLogId` *(Heurística #6: Reconocimiento antes que recuerdo y #7: Eficiencia)*.
- **Uso consistente de `.measured` en KPIs, fechas, teléfonos y números de serie** ([AssignmentsPage.tsx:499-518, 721, 747, 764](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L499-L518)): Emplea `Atkinson Hyperlegible Mono` con `tabular-nums slashed-zero` para escaneo rápido de datos técnicos *(Heurística #4 y #8)*.

---

## 2. Hallazgos Priorizados por Severidad

> **Criterio de severidad (Nielsen: frecuencia × impacto × persistencia):**  
> **Crítico:** Bloquea la tarea, provoca pérdida de datos/acciones irreversibles o reporta estados falsos al usuario.  
> **Alto:** Fricción frecuente o falla visual/ergonómica grave; el usuario puede recuperarse pero pierde tiempo o confianza.  
> **Medio:** Fricción moderada, inconsistencia con `design.md`/`tokens.css` o brecha de resiliencia.  
> **Bajo:** Mejora ergonómica o de eficiencia secundaria.

---

### Crítico

#### C-01 · Modal de creación/edición usa `z-50` (queda cubierto por el header `z-200` y la navegación `z-300`) y carece de `isDirty`, `Escape` y bloqueo de scroll
- **Ubicación:** [AssignmentsPage.tsx:844-886](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L844-L886), [1100-1108](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L1100-L1108); [Layout.tsx:131, 277, 373](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L131); [tokens.css:9](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css#L9)
- **Rol afectado:** Administrador / Supervisor
- **Heurística / Eje:** Heurística #3 (Control y libertad del usuario), #4 (Consistencia y estándares) y #5 (Prevención de errores) · **Eje 2 y Eje 3**
- **Qué ocurre:**
  1. El contenedor del modal usa `className="fixed inset-0 z-50 ..."` (`z-index: 50`), violando la escala semántica de [tokens.css:9](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css#L9) (`--z-sticky: 200`, `--z-sticky-nav: 300`, `--z-modal: 400`). Como resultado, el `<header>` (`z-sticky`), el sidebar de escritorio (`z-sticky-nav`) y la barra inferior móvil (`z-sticky-nav`) se renderizan **encima** del modal y de su backdrop.
  2. Hacer clic en el backdrop (`L849-851`), en el botón `X` (`L878`) o en `"Cancelar"` (`L1103`) cierra el modal **inmediatamente sin comprobar `isDirty`**, descartando sin aviso hasta 11 campos llenados.
  3. A diferencia de [ClientFormModal.tsx:69-133](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/ClientFormModal.tsx#L69-L133), el modal no soporta cierre con tecla `Escape`, no bloquea el scroll del `body` (`document.body.style.overflow = 'hidden'`), no implementa focus trap ni restaura el foco al cerrar *(nota de solapamiento a11y: los detalles de ARIA/focus-trap completos corresponden a auditoría de accesibilidad)*.
- **Impacto real:** En pantallas móviles (`360px`–`430px`) y laptops de baja altura, la barra inferior o superior tapa la cabecera y el botón `"Crear asignación"`; además, un toque accidental fuera del recuadro borra todo el despacho capturado.
- **Solución técnica concreta:**
  1. Reemplazar `z-50` por `z-modal` y renderizar el modal con `createPortal(..., document.body)` o sobre el árbol raíz con `bg-ink/40 backdrop-blur-[1px]` (paridad con `Layout.tsx:462`).
  2. Calcular `isDirty` comparando el estado del formulario contra el snapshot inicial al abrir; si `isDirty === true`, interceptar cierre (backdrop, `X`, `"Cancelar"`, `Escape`) pidiendo confirmación explícita (*"Tienes cambios sin guardar. ¿Descartar cambios?"*).
  3. Bloquear scroll del `body`, escuchar `Escape` (cuando `!savingForm`) y restaurar foco al botón disparador siguiendo el patrón ya existente en `ClientFormModal.tsx`.

#### C-02 · Cancelación de asignación en un solo clic sin confirmación y cambios manuales de estado sin contexto de impacto
- **Ubicación:** [AssignmentsPage.tsx:380-396](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L380-L396), [821-831](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L821-L831), [1078-1098](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L1078-L1098); [serializers.py:415-418](file:///home/david/workspace/python/bitacora-pwa/backend/logs/serializers.py#L415-L418)
- **Rol afectado:** Administrador / Supervisor (con impacto directo sobre el Técnico asignado)
- **Heurística / Eje:** Heurística #5 (Prevención de errores) y #3 (Control y libertad del usuario) · **Eje 2 (Acciones sensibles)**
- **Qué ocurre:**
  1. El botón `"Cancelar"` (`L822-830`, `btn-danger`) invoca `handleCancelAssignment(item)` directamente en `onClick` sin diálogo de confirmación. En la tarjeta aparece inmediatamente debajo de `"Editar / Reasignar"`, facilitando un toque accidental en móvil o escritorio.
  2. Una vez cancelada, el técnico pierde el botón `"Iniciar Bitácora"` (`L673`) y el backend bloquea cualquier actualización de estado del técnico con HTTP 400 (`"No se puede modificar una asignación cancelada"`). Si el técnico estaba atendiendo `IN_PROGRESS` offline, su sincronización posterior fallará.
  3. Dentro del modal de edición (`L1078-1098`), el selector `Estado de la asignación` permite pasar manualmente a `CANCELLED`, marcar `COMPLETED` aunque no exista ninguna bitácora vinculada (`!editing.latestServiceLogId`), o reabrir una asignación `COMPLETED`/`CANCELLED` sin ningún aviso contextual ni confirmación.
- **Impacto real:** Un toque accidental cancela una orden activa mientras el técnico ya se encuentra en sitio o en traslado, desincronizando la operación y generando errores de sincronización difíciles de diagnosticar en campo.
- **Solución técnica concreta:**
  1. Crear un modal de confirmación dedicado (`CancelAssignmentModal`, con `z-modal` y cierre por `Escape`) que muestre: título de la orden, cliente, técnico asignado, estado actual y advertencia explícita si `item.status === 'IN_PROGRESS'` (*"El técnico ya marcó esta orden en progreso; cancelarla impedirá que registre avances desde su agenda."*).
  2. En el modal de edición, mostrar una advertencia inline (`role="alert"`) y requerir confirmación explícita cuando el estado cambie a `CANCELLED`, a `COMPLETED` sin `latestServiceLogId`, o al reabrir una orden `COMPLETED`.

#### C-03 · Errores de sincronización (`syncStatus === 'ERROR'`) ocultados como `"Sync pendiente"` y falsos banners verdes al actualizar estado
- **Ubicación:** [AssignmentsPage.tsx:327-360](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L327-L360), [689-694](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L689-L694); [useSyncQueue.ts:149-169](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L149-L169), [364-369](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L364-L369), [473-498](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L473-L498); [StatusBadges.tsx:87-121](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/StatusBadges.tsx#L87-L121)
- **Rol afectado:** Técnico en campo (principal) y Administrador
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #9 (Reconocer, diagnosticar y recuperar errores) · **Eje 4 (Resiliencia Offline-First)**
- **Qué ocurre:**
  1. En `AssignmentsPage.tsx:689-694`, cualquier registro con `item.syncStatus !== 'SYNCED'` renderiza un único chip ámbar `"Sync pendiente"`. Si `syncStatus === 'ERROR'` (ej. orden cancelada o reasignada por admin mientras el técnico estaba offline), **se oculta el estado de error, nunca se muestra `item.syncError` y no hay botón para reintentar o descartar el cambio local**. Tampoco diferencia `'SYNCING'`.
  2. En `handleUpdateStatusOfflineFirst` (`L343-345`), si `navigator.onLine` es verdadero, ejecuta `await syncNow()` y acto seguido muestra incondicionalmente el banner verde `"Estado de asignación actualizado."`. Sin embargo, `syncNow()` (`useSyncQueue.ts:365-369`) **traga todos los errores por asignación** (dejándolas en `syncStatus: 'ERROR'`) y además retorna inmediatamente si `syncingRef.current` ya estaba activo.
  3. `handleUpdateStatusOfflineFirst` dispara un `syncNow()` global completo (bitácoras, fotos, clientes y 4 páginas de logs) en lugar de usar `syncSingleAssignment(item.id)`. Por su parte, `syncSingleAssignment` (`useSyncQueue.ts:473-498`) todavía retorna `Promise<void>` en vez de un resultado tipado (`'synced' | 'queued' | 'offline' | 'not_found'`) como ya hace `syncSingleLog` (`useSyncQueue.ts:32, 442`).
  4. `L343` y `L373` leen `navigator.onLine` directamente en vez del estado reactivo `isOnline` de `useSync()`.
- **Impacto real:** El técnico ve un mensaje verde de éxito mientras su cambio falló en el servidor; luego su tarjeta queda eternamente con `"Sync pendiente"` sin explicar por qué ni ofrecer forma de resolverlo desde la propia agenda.
- **Solución técnica concreta:**
  1. Actualizar `syncSingleAssignment(assignmentId)` en `useSyncQueue.ts` para devolver `SyncSingleAssignmentResult` (`'synced' | 'queued' | 'offline' | 'not_found'`) y lanzar error real si el `PATCH` falla, alineándolo con `syncSingleLog`.
  2. En `handleUpdateStatusOfflineFirst`, usar `isOnline` + `syncSingleAssignment(item.id)` separando el `try/catch` de Dexie del `try/catch` de red: si Dexie guardó pero falló el servidor, informar *"Estado guardado en este dispositivo; no se pudo sincronizar: [motivo]"*; si devolvió `'queued'`, mostrar mensaje informativo de cola, nunca éxito verde.
  3. Crear `AssignmentSyncStateBadge` en `StatusBadges.tsx` (distinguiendo `SYNCING`, `PENDING` y `ERROR` con tokens `cool`/`accent`/`bad`) y renderizar en la tarjeta una alerta inline con `item.syncError` + botón `"Reintentar sync"` cuando `item.syncStatus === 'ERROR'`.

#### C-04 · Carga inicial y refresco sin `AbortController`, errores de red/usuarios silenciados (falsos vacíos sin `Reintentar`) y destello de estado vacío
- **Ubicación:** [AssignmentsPage.tsx:74-81](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L74-L81), [115-130](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L115-L130), [212-231](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L212-L231), [622-657](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L622-L657)
- **Rol afectado:** Ambos (Técnico y Administrador)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #9 (Reconocer, diagnosticar y recuperar errores) · **Eje 4 (Estados de carga, vacíos, errores)**
- **Qué ocurre:**
  1. Aunque `refreshAssignments(signal?)`, `refreshClients({ signal })` y `fetchOrganizationUsers(signal?)` ya aceptan `AbortSignal`, el `useEffect` inicial (`L115-130`) **no instancia un `AbortController`** ni aborta en cleanup. Navegar fuera de `/assignments` deja corriendo hasta 20+50+1 peticiones GET en segundo plano y ejecuta `setOrgUsers`/`setRefreshing` tras el desmontaje.
  2. `Promise.allSettled(tasks)` (`L129`) y `.catch(() => {})` en `fetchOrganizationUsers()` (`L124-126`) **silencian completamente los errores de red o HTTP 500**. Si un usuario abre `/assignments` con caché vacío y falla la API, ve `"Aún no hay servicios asignados"` / `"No tienes servicios asignados"` en lugar de un estado de error con botón **`Reintentar`**.
  3. Para el Administrador, si `fetchOrganizationUsers()` falla silenciosamente, tanto el filtro de técnicos como el selector obligatorio `"Técnico asignado"` del modal quedan **vacíos sin aviso ni forma de recargar usuarios**.
  4. `isLoading` (`L81`) solo verifica `rawAssignments === undefined`. En una primera carga con caché local vacío, Dexie resuelve `[]` en pocos milisegundos mientras `refreshAssignments()` sigue en vuelo (`refreshing === true`), provocando un **destello del estado vacío** antes de pintar las asignaciones reales.
- **Impacto real:** Un técnico en campo que abre por primera vez su agenda con señal débil puede creer erróneamente que "no tiene servicios asignados" y dejar de atender clientes; el admin ve un modal inutilizable sin técnicos disponibles ni mensaje de error.
- **Solución técnica concreta:**
  1. Encapsular la carga en un hook dedicado (`useAssignmentsData`) usando `AbortController` en `useEffect` (abortando en cleanup) y en `handleRefresh` (abortando refrescos previos concurrentes).
  2. Capturar por separado los errores de `refreshAssignments` (`loadError`) y de `fetchOrganizationUsers` (`usersError`), ignorando solo `isAbortError(err)`.
  3. Modelar explícitamente 4 estados en la vista principal:
     - `loading` (skeleton fiel cuando `rawAssignments === undefined` o cuando `allAssignments.length === 0 && refreshing`),
     - `error` (cuando `allAssignments.length === 0 && loadError`, con mensaje real y botón **`Reintentar`**; si ya hay caché local, mostrar banner no bloqueante con **`Reintentar`** conservando la lista cacheada),
     - `empty` (realmente 0 asignaciones),
     - `filtered_empty` (hay asignaciones, pero los filtros devolvieron 0 resultados, con botón **`Limpiar filtros`**).
  4. En el modal y filtro de técnicos, mostrar estado explícito si `usersError` ocurrió con botón `"Reintentar carga de técnicos"`.

#### C-05 · Brechas de integridad en el formulario: fecha inválida lanza `RangeError` no capturado, auto-selección riesgosa, sin guardia `savingForm`/offline y pérdida silenciosa de datos al editar
- **Ubicación:** [AssignmentsPage.tsx:132-144](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L132-L144), [233-325](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L233-L325), [908-945](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L908-L945), [1109](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L1109); [serializers.py:376, 389-391](file:///home/david/workspace/python/bitacora-pwa/backend/logs/serializers.py#L376)
- **Rol afectado:** Administrador / Supervisor
- **Heurística / Eje:** Heurística #5 (Prevención de errores) y #9 (Recuperación de errores) · **Eje 2 (Integridad de datos y validaciones)**
- **Qué ocurre:**
  1. **Excepción no capturada en fecha (`L292`):** `const scheduledIso = formScheduledFor ? new Date(formScheduledFor).toISOString() : null;` se ejecuta **fuera del `try/catch`** (que inicia en `L295`) y sin comprobar `Number.isNaN(d.getTime())` ni parsear explícitamente los componentes locales (`YYYY`, `MM`, `DD`, `HH`, `mm`). Una fecha incompleta o mal formada dispara `RangeError: Invalid time value` sin feedback visual. Tampoco advierte si al crear se elige una fecha/hora ya vencida.
  2. **Auto-selección peligrosa en creación (`L235-236`):** `openCreateModal()` preselecciona `activeClients[0]?.id` y `activeTechnicians[0]?.id`. Si el supervisor llena el título y olvida cambiar alguno de los desplegables, la validación pasa silenciosamente y despacha la orden al primer cliente/técnico alfabético.
  3. **Doble envío y pérdida de red con modal abierto (`L269-294`, `L1109`):** `handleSubmitForm` carece de guardia inicial `if (savingForm) return;` (un doble `Enter` rápido puede disparar dos `POST /assignments/` duplicados porque `createAssignment` no es idempotente) y no valida `!isOnline` antes de enviar ni deshabilita el submit si la conexión cayó tras abrir el modal.
  4. **Pérdida silenciosa de `equipmentInfo.asset_tag` al editar (`L286-290`):** Al editar una asignación que contenía `equipmentInfo.asset_tag` (definido en `types/index.ts:216`), el payload reconstruye `equipmentInfo` desde cero omitiendo `asset_tag` y lo borra en el servidor.
  5. **Cliente o técnico inactivo desaparece en edición (`L251-267`, `908-944`):** Si se edita una orden asignada originalmente a un cliente o técnico que luego fue desactivado (`is_active === false`), `activeClients` y `activeTechnicians` lo excluyen del `<select>`. El navegador deja el selector sin opción coincidente aunque el backend (`serializers.py:376, 389-391`) explícitamente permite conservarlo en ediciones.
- **Impacto real:** Despachos enviados al técnico o cliente equivocado, órdenes duplicadas por doble `Enter`, pérdida silenciosa de etiquetas de activo y formularios rotos al editar órdenes históricas o fechas mal formadas.
- **Solución técnica concreta:**
  1. Crear utilidades de fecha local segura (`parseLocalDateTimeInput(value)` validando formato `YYYY-MM-DDTHH:mm` con `new Date(y, m - 1, d, hh, mm)` y comprobando `Number.isNaN`) dentro de la validación antes del submit, además de una advertencia no bloqueante si la fecha programada está en el pasado al crear.
  2. Iniciar `formClientId` y `formTechId` en `''` en `openCreateModal()` (obligando elección consciente) y preservar en `openEditModal()` una opción extra marcada como `"(Inactivo)"` si `editing.clientId` o `editing.technicianId` no está en las listas activas.
  3. Agregar `if (savingForm) return;` y chequeo `if (!isOnline)` (con banner inline y botón submit deshabilitado cuando `!isOnline`) en `handleSubmitForm`, más soporte de `AbortSignal` en `createAssignment`/`updateAssignment`.
  4. Preservar `...(editing?.equipmentInfo?.asset_tag ? { asset_tag: editing.equipmentInfo.asset_tag } : {})` (o incluir campo editable `asset_tag`) al construir `equipmentInfo`.

---

### Alto

#### A-01 · Sin indicadores visuales de urgencia temporal ("Vencida" / "Hoy" / "Mañana") y ordenamiento por comparación de strings ISO que distorsiona prioridades
- **Ubicación:** [AssignmentsPage.tsx:49-59](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L49-L59), [195-209](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L195-L209), [745-748](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L745-L748)
- **Rol afectado:** Técnico en campo (principal) y Administrador / Supervisor
- **Heurística / Eje:** Heurística #6 (Reconocimiento antes que recuerdo), #1 (Visibilidad del estado) y #2 (Correspondencia con el mundo real) · **Eje 1 (Velocidad operativa)**
- **Qué ocurre:**
  1. Cada tarjeta imprime únicamente la fecha formateada (`"9 dic 2026, 09:00"`), sin resaltar si una asignación `PENDING`/`IN_PROGRESS` está **Vencida** (`scheduledFor < now`), programada para **Hoy** (en zona horaria local) o **Mañana**.
  2. El ordenamiento (`L206-208`) ejecuta `aTime.localeCompare(bTime)` con `a.scheduledFor || a.createdAt`. Comparar strings ISO lexicográficamente falla si los offsets difieren (`Z` vs `-06:00`), y usar `createdAt` como fallback mezcla asignaciones **sin fecha programada** creadas días atrás por delante de asignaciones urgentes programadas para hoy.
- **Impacto real:** El técnico en campo pierde segundos valiosos comparando mentalmente cada fecha contra el día y hora actuales en una lista móvil de 10–20 órdenes, arriesgando atender tarde un servicio vencido o de hoy.
- **Solución técnica concreta:**
  1. Implementar helpers en zona horaria local (`getScheduleUrgency(item, now)`): clasificar órdenes activas en `OVERDUE` (*"Vencida · hace X h/d"* en token `bad`), `TODAY` (*"Hoy · HH:mm"* en token `accent`), `TOMORROW` (*"Mañana · HH:mm"* en token `cool`), `UPCOMING` o `UNSCHEDULED`.
  2. Mostrar un badge/indicador de urgencia prominente junto al estado y un borde lateral o encabezado sutil para órdenes vencidas.
  3. Ordenar numéricamente por timestamp (`Date.parse`): primero `IN_PROGRESS`, luego `PENDING` (vencidas → hoy → futuras con fecha ascendente → sin fecha al final), luego `COMPLETED` (más recientes primero) y `CANCELLED`.

#### A-02 · Faltan filtros por fecha y tipo de servicio para Admin/Supervisor, el filtro de técnicos queda vacío offline y el estado vacío filtrado carece de `"Limpiar filtros"`
- **Ubicación:** [AssignmentsPage.tsx:88-93](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L88-L93), [523-619](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L523-L619), [632-657](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L632-L657); [views.py:246-256](file:///home/david/workspace/python/bitacora-pwa/backend/logs/views.py#L246-L256)
- **Rol afectado:** Administrador / Supervisor (principal) y Técnico (al filtrar/buscar)
- **Heurística / Eje:** Heurística #7 (Flexibilidad y eficiencia de uso) y #3 (Control y libertad del usuario) · **Eje 1 y Eje 4**
- **Qué ocurre:**
  1. No existe filtro por **ventana temporal** (`Todas las fechas`, `Vencidas`, `Hoy`, `Próximos 7 días`, `Sin fecha`) ni por **tipo de servicio** (`Preventivo`, `Correctivo`, `Instalación`, `Levantamiento`), obligando al supervisor a recorrer manualmente todo el historial para controlar el despacho diario.
  2. `orgUsers` solo vive en `useState` (`L88`) sin caché local ni fallback. Si el admin consulta `/assignments` sin conexión, el `<select id="assign-filter-tech">` (`L582-594`) queda vacío aunque las asignaciones cacheadas en Dexie ya contienen `technicianId` y `technicianName`.
  3. Cuando hay filtros activos que devuelven 0 resultados (`L632-657`), el subtítulo sigue mostrando el mensaje de primera vez (*"Crea una asignación indicando cliente, técnico…"*) y **no existe botón `"Limpiar filtros"`** ni en la barra de filtros ni en el estado vacío.
- **Impacto real:** Despacho lento con alto volumen de órdenes, imposibilidad de filtrar por técnico estando offline y callejón sin salida visual cuando se combinan 2 o 3 filtros sin resultados.
- **Solución técnica concreta:**
  1. Agregar chips/selectores compactos de **Ventana de fecha** (`Todas`, `Vencidas`, `Hoy`, `Esta semana`, `Sin fecha` — útil también para técnicos en modo simplificado) y **Tipo de servicio** (para Admin), más un contador de resultados (`"Mostrando X de Y"`) y botón `"Limpiar filtros"` cuando exista cualquier filtro activo.
  2. Derivar opciones de respaldo para el filtro de técnicos desde `allAssignments` (`technicianId` + `technicianName`) cuando `orgUsers` esté vacío (offline o error de red).
  3. Mostrar un botón prominente **`Limpiar filtros`** y mensaje específico en el estado `filtered_empty`.

#### A-03 · Fricción en la acción de campo del técnico: botones duplicados, borradores locales (`serviceLogDrafts`) invisibles, doble toque sin bloqueo y contacto/dirección no accionables
- **Ubicación:** [AssignmentsPage.tsx:362-378](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L362-L378), [717-743](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L717-L743), [774-807](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L774-L807); [indexedDb.ts:102-121](file:///home/david/workspace/python/bitacora-pwa/frontend/src/db/indexedDb.ts#L102-L121)
- **Rol afectado:** Técnico en campo
- **Heurística / Eje:** Heurística #7 (Flexibilidad y eficiencia de uso), #6 (Reconocimiento antes que recuerdo) y #8 (Diseño minimalista) · **Eje 1 (Velocidad operativa)**
- **Qué ocurre:**
  1. En una orden `PENDING`, el técnico ve dos botones consecutivos: `"Iniciar Bitácora"` (`L776`) —que ya cambia el estado a `IN_PROGRESS`— y `"Marcar en progreso"` (`L788`), generando ambigüedad sobre cuál tocar primero. Cuando la orden ya está `IN_PROGRESS`, el CTA sigue diciendo `"Iniciar Bitácora"` en vez de `"Continuar / Registrar Bitácora"`.
  2. `db.serviceLogDrafts` guarda borradores por asignación (`key = assignment:${id}`), pero `AssignmentsPage` nunca los consulta: si el técnico dejó una bitácora a medias (ej. paso 2 de 3), su tarjeta no indica que tiene un borrador guardado ni cambia el CTA a `"Continuar borrador"`.
  3. `handleStartServiceLog` (`L362-378`) no establece `busyId`, no envuelve la escritura en `try/catch` y pasa el objeto `item` anterior (`status: 'PENDING'`) en `navigate(..., { state: { assignment: item } })`.
  4. En la ficha de cliente y ubicación (`L717-743`), el teléfono `item.clientPhone` es texto plano (no `<a href="tel:...">`) y la dirección no ofrece enlace rápido a mapas o botón copiar, obligando al técnico a transcribir datos en su móvil en pleno traslado.
- **Impacto real:** Más toques y confusión operativa con una sola mano en `360px`–`430px`; riesgo de abandonar borradores sin notar que existen y pérdida de tiempo al llamar o navegar al sitio del cliente.
- **Solución técnica concreta:**
  1. Consultar `db.serviceLogDrafts` con `useLiveQuery` (mapa por `assignmentId`) para mostrar un pill discreto `"Borrador · Paso X/3"` y adaptar el CTA principal a `"Continuar borrador"` (o `"Registrar Bitácora"` si está `IN_PROGRESS` sin borrador, y `"Iniciar Bitácora"` si está `PENDING`).
  2. Dar jerarquía clara en móvil: CTA primario de ancho completo (`min-h-[48px] w-full sm:w-auto`) y dejar `"Marcar en camino / En progreso"` como acción secundaria claramente diferenciada solo cuando el técnico quiera avisar inicio sin abrir aún el formulario; proteger `handleStartServiceLog` con `busyId`, `try/catch` y pasar el objeto actualizado en `location.state`.
  3. Convertir `clientPhone` en enlace `tel:` tocable (sanitizado) y añadir acción rápida de mapa (`https://www.google.com/maps/search/?api=1&query=...`) o copiar dirección cuando haya dirección/referencia.

#### A-04 · Violación de `16px` anti-zoom iOS en 6 campos (`field-input text-xs`) y 4 tipos de controles táctiles `< 44px` en móvil
- **Ubicación:** [AssignmentsPage.tsx:484-491](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L484-L491), [535-542](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L535-L542), [550-568](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L550-L568), [586, 607](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L586), [876-884](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L876-L884), [1052, 1059, 1066, 1073](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L1052); [index.css:195-206](file:///home/david/workspace/python/bitacora-pwa/frontend/src/index.css#L195-L206); [design.md:33-35](file:///home/david/workspace/python/bitacora-pwa/design.md#L33-L35)
- **Rol afectado:** Ambos (usuarios en dispositivos móviles `360px`–`430px`, especialmente iOS Safari)
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #7 (Eficiencia de uso) · **Eje 3 (Ergonomía móvil y tokens)**
- **Qué ocurre:**
  1. [index.css:195-199](file:///home/david/workspace/python/bitacora-pwa/frontend/src/index.css#L195-L199) define `.field-input { min-height: 44px; font-size: 1rem; }` dentro de `@layer components` para evitar el auto-zoom en iOS Safari. Sin embargo, 6 controles en `AssignmentsPage.tsx` añaden la utilidad `text-xs` (`12px`) de `@layer utilities` —que **sobreescribe** `@layer components`— anulando la protección anti-zoom en móvil:
     - `<select id="assign-filter-tech">` (`L586`) y `<select id="assign-filter-client">` (`L607`),
     - Los 4 `<input>` de equipo dentro del modal (`L1052`, `L1059`, `L1066`, `L1073`).
  2. Cuatro controles interactivos quedan muy por debajo del estándar táctil mínimo de `44×44px` en `< 640px`:
     - Cerrar banner feedback (`L484-491`, `p-1` + icono `14px` ≈ **22×22px**),
     - Limpiar búsqueda (`L535-542`, `p-1` + icono `14px` ≈ **22×22px**),
     - Pills de filtro de estado (`L550-568`, `py-1.5 text-xs` ≈ **30px** de alto),
     - Cerrar modal `X` (`L876-884`, `p-1.5` + icono `16px` ≈ **28×28px**, frente a `h-11 w-11 sm:h-9 sm:w-9` usado en `Layout.tsx:487`).
- **Impacto real:** Al tocar filtros o campos de equipo en iPhone, Safari hace zoom forzado y desplaza el viewport; cerrar alertas, limpiar búsquedas o cambiar pestañas de estado con el pulgar provoca toques fallidos constantes.
- **Solución técnica concreta:**
  1. Sustituir `field-input text-xs` por `field-input sm:text-xs` (o mantener `field-input` puro, `16px` en `< 640px` y `14px` en escritorio).
  2. Aplicar `flex h-11 w-11 items-center justify-center sm:h-8 sm:w-8` a los botones `X` de feedback, búsqueda y modal, y `min-h-[44px] sm:min-h-[34px]` a los tabs de filtro de estado (con scroll horizontal limpio `overflow-x-auto no-scrollbar` o wrap espaciado en `360px`).

#### A-05 · Monolito `AssignmentsPage.tsx` (1,129 líneas / ~43.5 KB) acopla estado de filtros, listado, sincronización y modal de 11 campos
- **Ubicación:** [AssignmentsPage.tsx:1-1129](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L1-L1129)
- **Rol afectado:** Ambos (impacto en rendimiento en móviles de gama media y mantenibilidad)
- **Heurística / Eje:** Heurística #4 (Consistencia arquitectónica) y #8 (Claridad estructural) · **Eje 3 (Modularización)**
- **Qué ocurre:** Un único componente de 1,129 líneas gestiona 25 estados locales (`useState`), 4 cálculos `useMemo`, efectos de red, 7 handlers de negocio/offline, KPIs, barra de filtros, tarjetas responsivas y el modal completo de creación/edición. Cada pulsación de tecla dentro del modal (por ejemplo al escribir `formSummary` o `formTitle`) re-renderiza el árbol completo de `AssignmentsPage` incluyendo los KPIs y toda la lista de tarjetas de fondo.
- **Impacto real:** Degradación perceptible de fluidez al teclear en dispositivos Android/iOS modestos cuando hay decenas de órdenes y alto riesgo de regresiones al implementar confirmaciones, filtros de fecha y diferenciación por rol.
- **Solución técnica concreta:** Dividir el módulo siguiendo la arquitectura ya probada en `LogDetailPage` (`hooks/useLogDetail*.ts` + `components/log-detail/*`):
  - `frontend/src/hooks/useAssignments.ts` (consultas Dexie + drafts + `AbortController` + filtros/ordenamiento + métricas por rol + acciones offline/online),
  - `frontend/src/components/assignments/AssignmentsKpiStrip.tsx` (KPIs clicables adaptados por rol),
  - `frontend/src/components/assignments/AssignmentsFilterBar.tsx` (buscador, tabs de estado, filtros de fecha/tipo/técnico/cliente + `"Limpiar filtros"`),
  - `frontend/src/components/assignments/AssignmentCard.tsx` (tarjeta optimizada por rol con urgencia, contacto/mapa accionables y `AssignmentSyncStateBadge`),
  - `frontend/src/components/assignments/AssignmentFormModal.tsx` (modal autónomo con `z-modal`, `isDirty`, `Escape`, validaciones locales y estado aislado),
  - `frontend/src/components/assignments/CancelAssignmentModal.tsx` (confirmación contextual de cancelación).

#### A-06 · Regla global `base.css:9` recorta artificialmente `<h1>` (`20ch`) y títulos de tarjetas `<h2>` (`30ch`), y el modal esconde su error y botones dentro del scroll
- **Ubicación:** [base.css:9](file:///home/david/workspace/python/bitacora-pwa/frontend/src/base.css#L9); [AssignmentsPage.tsx:420](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L420), [637](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L637), [699](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L699), [865](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L865), [887-898](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L887-L898), [1100-1123](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L1100-L1123)
- **Rol afectado:** Ambos
- **Heurística / Eje:** Heurística #8 (Diseño estético y minimalista) y #9 (Reconocer y diagnosticar errores) · **Eje 3 (Jerarquía visual)**
- **Qué ocurre:**
  1. [base.css:9](file:///home/david/workspace/python/bitacora-pwa/frontend/src/base.css#L9) impone `h1 { max-width: 20ch; }` y `h2 { max-width: 30ch; }` sin excepción. En `AssignmentsPage.tsx`, `"Asignación de Servicios"` (`L420`, 23 caracteres) se parte forzadamente en dos líneas en escritorio, y **todos los títulos de órdenes (`L699`, `<h2>`) se cortan a 30 caracteres** dejando la mitad derecha de la tarjeta vacía incluso en pantallas de `1280px+`. Lo mismo ocurre en el título del estado vacío (`L637`, 44 caracteres) y en el título del modal (`L865`).
  2. En el modal (`L887-1123`), el `<form>` es el contenedor desplazable (`max-h-[78vh] overflow-y-auto`) y contiene tanto el banner `formError` arriba (`L891`) como los botones `"Cancelar"` / `"Crear asignación"` abajo (`L1100`). En móvil, el admin debe hacer scroll hasta el final para ver el botón de envío y, si ocurre un error de validación o API, el banner `formError` aparece arriba **fuera del viewport visible**.
- **Impacto real:** Títulos técnicos largos ("Mantenimiento preventivo de servidor y UPS principal") se fragmentan en 3–4 líneas estrechas dificultando el escaneo; en el modal móvil, el usuario pulsa guardar y cree que no pasó nada porque el mensaje de error quedó arriba fuera de pantalla.
- **Solución técnica concreta:**
  1. Aplicar `max-w-none` a los `<h1>` y `<h2>` de encabezados de app, tarjetas, estado vacío y modal (o relajar la restricción global de `base.css` para encabezados de aplicación).
  2. Reestructurar el modal en contenedor flex vertical (`flex max-h-[88dvh] flex-col`) con cabecera fija arriba, cuerpo de campos con `overflow-y-auto` en medio y barra de acciones fija (`shrink-0 border-t`) abajo — mostrando `formError` en zona visible fija sobre los botones o haciendo `scrollIntoView` al primer error.

---

### Medio

#### M-01 · KPIs estáticos e idénticos para ambos roles y ruido de metadatos repetidos para el técnico
- **Ubicación:** [AssignmentsPage.tsx:423-427](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L423-L427), [495-521](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L495-L521), [531](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L531), [750-756](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L750-L756)
- **Rol afectado:** Técnico en campo (principal) y Administrador
- **Heurística / Eje:** Heurística #8 (Diseño estético y minimalista) y #7 (Eficiencia de uso) · **Eje 1 y Eje 3**
- **Qué ocurre:**
  1. Los 4 bloques KPI (`Pendientes`, `En progreso`, `Completadas`, `Total`) son `<div>` estáticos que no actúan como atajos de filtro y no se adaptan al técnico (para quien `Vencidas` / `Hoy` / `En progreso` / `Por sincronizar` son mucho más accionables que `Total`).
  2. Para el técnico, el buscador dice `"Buscar por servicio, cliente, ubicación o técnico…"` (`L531`) aunque solo ve sus propias órdenes, y cada tarjeta repite `"Técnico: [su propio nombre]"` (`L750-756`) consumiendo una fila completa en móvil sin aportar valor.
  3. El badge `"Admin"` junto al `<h1>` (`L423-427`) duplica el badge de rol que ya muestra permanentemente `Layout.tsx:299-307` en escritorio y `Layout.tsx:290` en móvil.
- **Impacto real:** Desperdicio de espacio vertical valioso en pantallas de `360px`–`430px` y oportunidad perdida de filtrar en 1 toque desde los indicadores principales.
- **Solución técnica concreta:**
  1. Convertir los KPIs en botones interactivos (`aria-pressed`) que filtren directamente la agenda, mostrando `Vencidas · Hoy · En progreso · Completadas` para Técnico y `Pendientes · En progreso · Vencidas · Completadas` para Administrador.
  2. Ajustar el placeholder del buscador para Técnico (`"Buscar por servicio, cliente, ubicación o equipo…"`), ocultar la fila `"Técnico:"` en tarjetas de Técnico (mostrando en su lugar `"Asignado por: [createdByName]"` solo si aporta contexto, o nada para mantener limpieza) y retirar el badge `"Admin"` redundante del `<h1>`.

#### M-02 · Campos de asignaciones ausentes en `API_FIELD_LABELS` y ausencia de `maxLength={200}` en el título
- **Ubicación:** [api.ts:129-143](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts#L129-L143); [AssignmentsPage.tsx:996-1005](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L996-L1005); [models.py:287](file:///home/david/workspace/python/bitacora-pwa/backend/logs/models.py#L287)
- **Rol afectado:** Administrador / Supervisor
- **Heurística / Eje:** Heurística #2 (Correspondencia con el mundo real) y #5 (Prevención de errores) · **Eje 2**
- **Qué ocurre:**
  1. `API_FIELD_LABELS` en `api.ts` mapea campos de clientes y bitácoras, pero omite todos los campos propios de asignaciones: `technician`, `title`, `summary`, `location_notes`, `scheduled_for`, `equipment_info`, `status`. Si el backend devuelve HTTP 400, la UI despliega jerga técnica como `"scheduled_for: Formato de fecha y hora incorrecto"` o `"technician: ..."`.
  2. El campo `title` en Django tiene `max_length=200`, pero el input en el frontend carece de `maxLength={200}` y validación previa de longitud.
- **Impacto real:** Mensajes de error técnicos en inglés/snake_case que desconciertan al supervisor y rechazos evitables tras enviar un título largo.
- **Solución técnica concreta:** Añadir las etiquetas en español de asignaciones a `API_FIELD_LABELS` en `api.ts` y establecer `maxLength={200}` con validación inline en `assign-title`.

#### M-03 · Acciones deshabilitadas offline sin explicación contextual tras hacer scroll y refresco manual incompleto de clientes
- **Ubicación:** [AssignmentsPage.tsx:212-231](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L212-L231), [440, 453, 814, 825](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L814)
- **Rol afectado:** Administrador / Supervisor
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #10 (Ayuda contextual) · **Eje 4 (Offline-First)**
- **Qué ocurre:**
  1. Al perder conexión y desplazarse hacia abajo en la lista, el banner offline (`L463-472`) sale del viewport. En las tarjetas, los botones `"Editar / Reasignar"` y `"Cancelar"` aparecen deshabilitados sin ninguna pista visible en móvil ni `aria-describedby` que explique que requieren internet.
  2. El botón manual `"Actualizar"` (`handleRefresh`, `L212-231`) recarga asignaciones y usuarios, pero **no llama a `refreshClients({ force: true })`**. Si otro administrador acaba de crear o activar un cliente, pulsar `"Actualizar"` en `/assignments` no refresca el catálogo de clientes hasta que expire el TTL de 5 minutos.
- **Impacto real:** En móvil, el supervisor ve botones en gris sin saber si la orden está bloqueada o si cayó la señal; y al dar de alta un cliente nuevo no aparece inmediatamente al asignar un servicio tras refrescar.
- **Solución técnica concreta:**
  1. Mostrar una nota compacta inline (`"Requiere conexión para editar o cancelar"`) o etiqueta de estado en la barra de acciones del admin cuando `!isOnline` (o hacer compacto/pegajoso el aviso offline).
  2. Incluir `refreshClients({ force: true, signal })` dentro de `handleRefresh` cuando `isAdmin === true`.

#### M-04 · Inconsistencias en modo claro/oscuro y tokens: backdrop `paper-3`, `opacity-65` sobre tarjetas canceladas y badge de sync fuera de estándar
- **Ubicación:** [AssignmentsPage.tsx:679-681](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L679-L681), [689-694](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L689-L694), [852](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L852); [StatusBadges.tsx:207, 242](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/StatusBadges.tsx#L207); [tokens.css:12-17, 57-62](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css#L12-L17)
- **Rol afectado:** Ambos
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #8 (Jerarquía visual) · **Eje 3 (Temas claro/oscuro y tokens)**
- **Qué ocurre:**
  1. `L852` usa un estilo inline `backgroundColor: 'color-mix(in oklch, var(--color-paper-3) 82%, transparent)'`. En modo claro (`--color-paper-3` = `oklch(94.2%)`), el backdrop es casi blanco y se funde con el fondo `paper` (`97.2%`) y el modal `paper-2` (`99.1%`), perdiendo separación figura-fondo.
  2. `L680` aplica `opacity-65` a toda la tarjeta `<article>` cancelada, reduciendo el contraste de los textos `text-muted` y de los controles activos (`"Editar / Reasignar"`, `"Ver Bitácora"`) *(solapamiento de contraste a11y)*.
  3. El chip `"Sync pendiente"` (`L690`) usa `rounded-pill border-accent` (borde sólido, 6px), desentonando con `ServiceTypeBadge` y `AssignmentStatusBadge` (`rounded border-*/30`, 4px).
- **Impacto real:** Menor claridad visual en exteriores bajo luz solar (modo claro) y lectura forzada en órdenes canceladas.
- **Solución técnica concreta:**
  1. Estandarizar el backdrop del modal con `bg-ink/40 backdrop-blur-[1px]` (consistente con `Layout.tsx:462` y ambos modos).
  2. Sustituir `opacity-65` global en tarjetas canceladas por superficie diferenciada `bg-paper-3/50` + `line-through text-muted` únicamente en el título, manteniendo contraste completo en badges y botones interactivos.
  3. Unificar el chip de sincronización en `StatusBadges.tsx` (`AssignmentSyncStateBadge`) usando el mismo patrón `rounded border border-*/30 bg-*-soft`.

#### M-05 · Riesgo de purga de caché en `refreshAssignments()` al superar 20 páginas y desalineación de `statusFilter` inicial
- **Ubicación:** [api.ts:337-358](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts#L337-L358); [useSyncQueue.ts:116-147](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L116-L147); [AssignmentsPage.tsx:91](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L91)
- **Rol afectado:** Administrador / Supervisor (organizaciones con alto volumen) y Técnico
- **Heurística / Eje:** Heurística #5 (Prevención de errores) y #4 (Consistencia) · **Eje 4**
- **Qué ocurre:**
  1. `fetchAllAssignments()` corta el ciclo en `page <= 20` (`api.ts:344`), pero devuelve solo `items` sin indicar si quedaron páginas pendientes (`hasMore`). A diferencia de `pullRemoteLogs()` (`useSyncQueue.ts:226`), `refreshAssignments()` (`useSyncQueue.ts:134-143`) borra incondicionalmente todas las asignaciones `SYNCED` que no estén en `remoteIds`, pudiendo eliminar registros válidos del caché si la organización supera 20 páginas.
  2. `useState<FilterTab>(isAdmin ? 'ALL' : 'ACTIVE')` (`AssignmentsPage.tsx:91`) solo lee `isAdmin` en el primer render; si el contexto de usuario se resuelve tras el montaje o cambia de sesión sin desmontar, el filtro activo puede quedar en un tab inexistente para ese rol (ej. `'ACTIVE'` no está en `filterTabs` de Admin y `'CANCELLED'` no está en `filterTabs` de Técnico).
- **Impacto real:** Desaparición silenciosa de órdenes antiguas del caché en organizaciones grandes y posibilidad de quedar en una pestaña de filtro invisible sin resaltado activo.
- **Solución técnica concreta:**
  1. Hacer que `fetchAllAssignments` retorne `{ items, complete: !hasNext }` y ejecutar la purga de `staleIds` en `refreshAssignments()` solo cuando `complete === true`.
  2. Sincronizar `statusFilter` si el tab actual no pertenece a los tabs válidos del rol activo.

---

### Bajo

#### B-01 · Campos de equipo sin `<label>` visible/accesible y falta de atajo para limpiar fecha programada en móvil
- **Ubicación:** [AssignmentsPage.tsx:979-985](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L979-L985), [1046-1075](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L1046-L1075)
- **Rol afectado:** Administrador / Supervisor
- **Heurística / Eje:** Heurística #6 (Reconocimiento antes que recuerdo) y #7 (Eficiencia de uso) · **Eje 2 y Eje 3**
- **Qué ocurre:** Los 4 campos de equipo (`Marca`, `Modelo`, `Número de serie`, `Ubicación`) dependen únicamente de `placeholder` (al llenarse desaparece qué dato representa cada campo, especialmente en edición) y carecen de `id`/`<label>`. Además, al editar una orden con `scheduled_for`, limpiar un `<input type="datetime-local">` en algunos navegadores móviles requiere múltiples pasos.
- **Impacto real:** Menor legibilidad al revisar equipos ya cargados y fricción menor al quitar una fecha programada en móvil.
- **Solución técnica concreta:** Añadir `<label>` compactos (`htmlFor`/`id`) a los 4 campos de equipo (incluyendo opcionalmente `Etiqueta de activo`) y un botón discreto `"Sin fecha"` junto a `assign-scheduled` cuando `formScheduledFor` tenga valor.

#### B-02 · Inconsistencia menor de etiqueta entre navegación móvil (`"Agenda"`) y vistas (`"Asignaciones"` / `"Asignación de Servicios"`), y metadato `createdByName` desaprovechado
- **Ubicación:** [Layout.tsx:107-110, 162, 402](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L402); [AssignmentsPage.tsx:421](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx#L421); [indexedDb.ts:78](file:///home/david/workspace/python/bitacora-pwa/frontend/src/db/indexedDb.ts#L78)
- **Rol afectado:** Ambos
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #6 (Reconocimiento antes que recuerdo) · **Eje 1**
- **Qué ocurre:** El módulo aparece con tres variantes (`"Agenda"` en bottom nav móvil, `"Asignaciones"` en sidebar y `"Asignación de Servicios"` en `<h1>`). Adicionalmente, `LocalServiceAssignment.createdByName` ya se almacena en Dexie pero nunca se muestra al supervisor para rastrear qué administrador despachó cada orden.
- **Impacto real:** Leve fricción de orientación para usuarios nuevos y falta de trazabilidad rápida en equipos con múltiples supervisores.
- **Solución técnica concreta:** Mantener `"Agenda"` como etiqueta corta móvil solo si el subtítulo refuerza el concepto o alinear en `"Agenda"` / `"Asignaciones"`, y mostrar `"Asignada por {item.createdByName}"` de forma discreta en el pie de tarjeta para el rol Administrador.

---

## 3. Plan de Refactorización por Fases

> **Nota:** Ningún archivo de código fuente ha sido modificado. Este plan está estructurado para ejecutarse progresivamente una vez aprobada cada fase.

### Fase 1 — Estabilidad offline, validaciones, fechas locales y acciones sensibles *(Crítico · Prioridad inmediata)*

Objetivo: Eliminar todos los riesgos de pérdida de datos, acciones irreversibles sin confirmación, falsos éxitos de sincronización y solapamiento del modal.

1. **Capa API y sincronización ([api.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts), [useSyncQueue.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts)):**
   - Añadir campos de asignaciones a `API_FIELD_LABELS` (`technician`, `title`, `summary`, `location_notes`, `scheduled_for`, `equipment_info`, `status`).
   - Soportar `AbortSignal` en `createAssignment` y `updateAssignment`.
   - Devolver `{ items, complete }` en `fetchAllAssignments` y condicionar la purga de `staleIds` en `refreshAssignments()` a `complete === true`.
   - Actualizar `syncSingleAssignment(id)` para retornar `'synced' | 'queued' | 'offline' | 'not_found'` (paridad con `syncSingleLog`) y propagar errores reales.
2. **Carga segura con `AbortController` y máquina de estados ([AssignmentsPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/AssignmentsPage.tsx)):**
   - Implementar `AbortController` en el efecto de carga inicial y en `handleRefresh` (incluyendo `refreshClients({ force: true, signal })` para Admin).
   - Capturar `loadError` y `usersError` explícitamente (eliminando `.catch(() => {})` y rechazos descartados).
   - Corregir `handleUpdateStatusOfflineFirst` para usar `isOnline` + `syncSingleAssignment(item.id)` con `try/catch` separado (Dexie vs servidor) y mensajes veraces.
   - Proteger `handleStartServiceLog` con `busyId`, `try/catch` y paso de `assignment` actualizado en `location.state`.
3. **Acciones sensibles, modal `z-modal` y validación robusta:**
   - Migrar modal de creación/edición a `z-modal` (`createPortal` o capa raíz), bloqueo de scroll, cierre con `Escape` y protección `isDirty` al descartar cambios.
   - Crear confirmación explícita con contexto de impacto antes de ejecutar `CANCELLED` (y advertencia/confirmación en cambios manuales de estado críticos dentro del modal).
   - Implementar utilidades de fecha local seguras (`parseLocalDateTimeInput`, `toDateTimeLocalValue`, ordenamiento por timestamp numérico, advertencia por fecha pasada al crear).
   - Eliminar auto-selección de `activeClients[0]`/`activeTechnicians[0]` en creación, agregar guardia `if (savingForm) return` + validación `!isOnline` en submit, agregar `maxLength={200}` al título, preservar `equipmentInfo.asset_tag` y mantener opciones `(Inactivo)` al editar órdenes con cliente/técnico inactivo.
4. **Visibilidad real de `syncStatus === 'ERROR'` ([StatusBadges.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/StatusBadges.tsx)):**
   - Crear `AssignmentSyncStateBadge` (`SYNCING`, `PENDING`, `ERROR`) y mostrar `item.syncError` + botón `"Reintentar sync"` en la tarjeta afectada.

### Fase 2 — Modularización, ergonomía por rol y jerarquía visual *(Alto)*

Objetivo: Descomponer el monolito de 1,129 líneas y optimizar radicalmente la velocidad operativa del Técnico en campo y del Administrador en despacho.

1. **Modularización arquitectónica:**
   - Extraer `frontend/src/hooks/useAssignments.ts` y `frontend/src/utils/assignmentSchedule.ts` (helpers de fecha local, urgencia y ordenamiento).
   - Extraer componentes dedicados en `frontend/src/components/assignments/`: `AssignmentsKpiStrip.tsx`, `AssignmentsFilterBar.tsx`, `AssignmentCard.tsx`, `AssignmentFormModal.tsx`, `CancelAssignmentModal.tsx`.
2. **Velocidad operativa para el Técnico en campo:**
   - Añadir clasificación y badges de urgencia en zona horaria local (`Vencida`, `Hoy`, `Mañana`, `Sin fecha`) y ordenamiento priorizado.
   - Integrar lectura de `db.serviceLogDrafts` para mostrar `"Borrador · Paso X/3"` y CTA `"Continuar borrador"`.
   - Simplificar acciones de tarjeta: CTA primario full-width en móvil (`min-h-[48px]`) y separar semánticamente `"Marcar en progreso"` sin redundancia; hacer accionables teléfono (`tel:`) y dirección (mapa/copiar).
   - Adaptar KPIs clicables y buscador al rol Técnico y ocultar la fila redundante `"Técnico: [yo mismo]"`.
3. **Velocidad operativa para el Administrador / Supervisor:**
   - Añadir filtros por **ventana de fecha** (`Todas`, `Vencidas`, `Hoy`, `Esta semana`, `Sin fecha`) y **tipo de servicio** (`Preventivo`, `Correctivo`, `Instalación`, `Levantamiento`), contador `"Mostrando X de Y"` y botón global **`Limpiar filtros`**.
   - Derivar opciones de respaldo para el filtro de técnicos desde el caché local de asignaciones cuando no haya red.
   - Mostrar metadato discreto `Asignada por` y retirar badge `"Admin"` duplicado del `<h1>`.

### Fase 3 — Skeletons, estados vacíos/error, temas y pulido táctil *(Medio / Bajo)*

Objetivo: Pulir los 4 estados de pantalla, asegurar cumplimiento estricto de `design.md`/`tokens.css` en claro/oscuro y perfección táctil en `360px`–`430px`.

1. **Estados de pantalla diferenciados:**
   - Skeleton estructurado fiel a la tarjeta real durante `rawAssignments === undefined` o carga inicial sin caché (`allAssignments.length === 0 && refreshing`), eliminando el destello de estado vacío.
   - Pantalla dedicada de error de red con botón **`Reintentar`** (cuando no hay caché) y banner no bloqueante con **`Reintentar`** (cuando sí hay caché).
   - Estado `filtered_empty` con texto contextual y botón **`Limpiar filtros`**, y notas contextuales visibles en móvil para acciones bloqueadas offline.
2. **Pulido visual, temas claro/oscuro y ergonomía móvil:**
   - Eliminar `field-input text-xs` en los 6 campos afectados para restablecer `16px` anti-zoom iOS en `< 640px`.
   - Elevar todos los controles táctiles a `≥ 44px` en móvil (`X` de feedback, limpiar búsqueda, cerrar modal, tabs de estado).
   - Corregir `max-w-none` en `<h1>`/`<h2>` de encabezados y títulos de tarjetas afectados por `base.css:9`.
   - Reestructurar el modal con cabecera y footer fijos (scroll solo en el cuerpo de campos y errores visibles sin scroll), añadir `<label>` explícitos a los 4 campos de equipo y atajo `"Sin fecha"` en `datetime-local`.
   - Reemplazar backdrop `paper-3` por `bg-ink/40 backdrop-blur-[1px]` y sustituir `opacity-65` global en canceladas por superficie semántica `bg-paper-3/50` preservando contraste WCAG AA en claro y oscuro.
