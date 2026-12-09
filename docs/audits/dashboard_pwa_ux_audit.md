# Auditoría UX/UI Heurística — Dashboard Multi-Rol (`/`)

**Fecha:** 2026-12-09  
**Alcance (solo lectura):**
- **Diseño y layout:** [design.md](file:///home/david/workspace/python/bitacora-pwa/design.md), [tokens.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css), [base.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/base.css), [index.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/index.css), [Layout.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx)
- **Dashboard y badges:** [DashboardPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx) (1,066 líneas / ~44.7 KB), [StatusBadges.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/StatusBadges.tsx), [SyncStatusBadge.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/SyncStatusBadge.tsx)
- **Capa offline y API:** [useSyncQueue.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts), [indexedDb.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/db/indexedDb.ts), [api.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts)

**Contexto operativo:** PWA Offline-First de bitácoras técnicas en sitio con dos perfiles de uso principales:
- **Técnico en campo (`360px`–`430px`, red intermitente):** abre `/` entre visitas para revisar su cola local, retomar borradores en curso, ver qué asignación vence hoy y abrir `/new` o `/new?assignment=<id>` en 1 toque.
- **Administrador / Supervisor (escritorio y móvil):** abre `/` para monitorear la operación del día/mes, detectar bitácoras pendientes de firma o cierre, filtrar por técnico/cliente/fechas y detectar incidencias de sincronización o cobertura.

**Marco de evaluación:** 10 Heurísticas de Usabilidad de Jakob Nielsen + 4 ejes críticos del Dashboard Multi-Rol.  
**Estado:** Solo lectura — sin cambios de código hasta revisión y aprobación de la Fase 1.

---

## 1. Resumen Ejecutivo

### Diagnóstico general por rol

El Dashboard parte de un sistema visual sólido (`Console` dual claro/oscuro en OKLCH, paneles hairline `.surface-card` y `.panels`, tipografía tabular `.measured` en KPIs y fechas, y un cajón de sincronización bien resuelto en `SyncStatusBadge.tsx` con portal `z-modal`, trap de foco y reintento individual). Sin embargo, el análisis del código fuente revela **fallas críticas de estabilidad Offline-First, precisión de fechas en zona horaria local, veracidad de contadores/errores y diferenciación operativa por rol**:

- **Experiencia del Técnico en campo (`360px`–`430px`, red intermitente):**
  - **Borradores locales invisibles:** `db.serviceLogDrafts` guarda capturas en progreso (con fotos y firma), pero el Dashboard nunca la consulta; si el técnico regresa a `/` o el SO recarga la PWA, cree que perdió su avance.
  - **Estados ambiguos y errores ocultos:** Las filas usan el badge legado `LogStatusBadge` en lugar de los badges separados `LogBusinessStatusBadge` + `LogSyncStateBadge`; una bitácora pendiente/con error oculta si ya fue firmada, una bitácora subida sin firma se pinta verde como `"Sincronizada"`, en modo Agenda se oculta `syncError` por completo y ninguna tarjeta ofrece `"Reintentar"` en línea.
  - **Baja accionabilidad en 1 toque:** Los 4 KPIs no son interactivos y repiten métricas de escritorio que empujan la lista por debajo del pliegue; el banner de asignaciones no muestra si hay visitas **vencidas o de hoy** ni ofrece abrir directamente `/new?assignment=<id>`; y 6 grupos de botones/chips caen por debajo de `44px`.
- **Experiencia del Administrador / Supervisor (escritorio y móvil):**
  - **Fechas y filtros corruptos por desfase UTC:** Tanto el filtro `"Desde / Hasta"` como la agrupación `"Hoy / Ayer"` recortan `.toISOString().slice(0, 10)` en UTC en lugar de fecha calendario local. En zonas UTC-6 (México), toda visita posterior a las 18:00 local salta al día siguiente, desapareciendo del filtro del día y apareciendo bajo una fecha futura en Agenda.
  - **Datos silenciosamente incompletos y errores maquillados:** `useSyncQueue.ts` silencia fallos de red en `pullRemoteLogs`, `refreshClients` y `refreshAssignments`, nunca pasa `AbortSignal`, trunca silenciosamente a 4 páginas de bitácoras y reporta `"Todo actualizado."` aunque el servidor haya fallado (HTTP 500 o timeout).
  - **Desajuste de métricas y brechas móviles:** KPIs estáticos sin foco en *hoy/mes* ni *pendientes de firma/cierre*; la tarjeta `"Actividad de Técnicos"` filtra por nombre en texto libre en vez de `technicianId` e imputa el `lastSyncedAt` como actividad del admin; en móvil (`< 640px`), los 3 filtros avanzados (`Cliente`, `Desde`, `Hasta`) usan `text-xs` (`12px`) rompiendo el estándar `16px` anti-zoom iOS y el Admin **pierde por completo el acceso a `/reports`**.

### Puntaje por eje crítico (escala 1–10)

| Eje crítico de evaluación | Puntaje | Estado | Principal cuello de botella |
| :--- | :---: | :---: | :--- |
| **1. Relevancia operativa por rol y accionabilidad en 1 clic** | **5.0 / 10** | Mejorable | KPIs estáticos idénticos para ambos roles; técnico sin alertas de asignaciones "Vencidas/Hoy" ni acceso directo a `/new?assignment=<id>`; admin sin KPI de "Pendientes de firma/cierre" ni acceso móvil a `/reports`; filtro por técnico basado en string. |
| **2. Jerarquía visual, densidad, modularización y temas (claro/oscuro)** | **5.5 / 10** | Mejorable | `DashboardPage.tsx` monolítico (1,066 líneas / ~44.7 KB) que re-renderiza todo en cada tecla; 3 inputs admin con `text-xs` rompiendo `16px` anti-zoom iOS; 6 grupos de targets `< 44px`; ~700px de controles antes del primer registro en `360px`; pill de conteo activo con contraste bajo (`bg-paper/15`) y jerga (`IndexedDB`, `Chk`, `(s)`). |
| **3. Visibilidad Offline-First, borradores locales y cola de sincronización** | **4.5 / 10** | Crítico | `db.serviceLogDrafts` totalmente invisible en `/`; `LogStatusBadge` mezcla estado de negocio y red (ocultando firma en pendientes y pintando verde bitácoras sin firma); `pendingCount`/`errorCount` mezclan asignaciones con bitácoras rompiendo pestañas de filtro; sin botón `"Reintentar"` en fila y sin `syncError` en modo Agenda. |
| **4. Estados de carga, vacíos, errores y estabilidad** | **4.0 / 10** | Crítico | Cero uso de `AbortController` en `useSyncQueue.ts`; errores de lectura remota silenciados tras falsos `"Todo actualizado."`; sin estado de error de red con `"Reintentar"` preservando caché; bug UTC en filtros y encabezados `"Hoy/Ayer"`; flash de estado vacío en carga inicial; truncamiento silencioso a 4 páginas. |
| **Promedio global** | **4.8 / 10** | **Requiere Fase 1 antes de despliegue** | Priorizar integridad de fechas locales, `AbortController` y manejo veraz de errores/contadores antes de refactorizar UI y modularizar. |

### Top 3 prioridades inmediatas (Mayor frecuencia × impacto)

1. **Corregir desfase UTC en fechas locales, añadir `AbortController` y erradicar el silenciamiento de errores en `useSyncQueue` + `DashboardPage`** ([useSyncQueue.ts:201-442](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L201-L442), [DashboardPage.tsx:63-84, 243-245, 292](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L63-L84)) — Garantiza filtros y agenda precisos en horario local, cancelación segura al desmontar/cerrar sesión y visibilidad real de errores de red con botón `"Reintentar"` preservando caché.
2. **Separar contadores de bitácoras vs asignaciones, mostrar borradores locales (`db.serviceLogDrafts`) y adoptar los badges desacoplados (`LogBusinessStatusBadge` + `LogSyncStateBadge`) con reintento en línea** ([DashboardPage.tsx:124-138, 307-313, 821, 927](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L307-L313), [StatusBadges.tsx:45-178](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/StatusBadges.tsx#L45-L178)) — Elimina pestañas que marcan `2` y muestran `0` resultados, resuelve la sensación de pérdida de borradores en campo y aclara qué requiere firma vs sincronización.
3. **Modularizar `DashboardPage.tsx` (~44.7 KB) en hook + subcomponentes con vistas diferenciadas por rol, KPIs accionables en 1 clic y cumplimiento móvil (`16px` anti-zoom y targets `≥ 44px`)** ([DashboardPage.tsx:465-734, 948-1062](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L465-L734), [Layout.tsx:375-449](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L375-L449)) — Reduce la densidad vertical en `360px`–`430px`, acelera la operación diaria de técnico y supervisor y corrige todas las regresiones táctiles.

### Qué funciona bien ✓

- **Sistema de tokens OKLCH dual (claro/oscuro) y superficies hairline** ([tokens.css:1-86](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css#L1-L86), [index.css:26-52](file:///home/david/workspace/python/bitacora-pwa/frontend/src/index.css#L26-L52)): Contraste consistente y ausencia de sombras pesadas en ambos temas; los encabezados propios de `DashboardPage.tsx` ya aplican `max-w-none` evitando el recorte `20ch`/`30ch` de `base.css:9` *(Heurística #4 y #8)*.
- **Cajón de cola offline (`SyncStatusBadge.tsx`) bien encapsulado** ([SyncStatusBadge.tsx:75-121, 230-537](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/SyncStatusBadge.tsx#L230-L537)): Renderizado con `createPortal(..., document.body)` en `z-modal`, soporta `Escape`, trampa de foco, restauración de foco, muestra `syncError` por elemento y permite reintento individual *(Heurística #1, #3 y #9)*.
- **Recuperación automática de elementos atascados en `SYNCING` y backoff exponencial** ([useSyncQueue.ts:180-183, 349-352, 544-566](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L349-L352)): Si la PWA se cierra a mitad de una subida, el próximo ciclo recupera los registros en estado `SYNCING` y aplica backoff escalonado (`15s` → `45s` → `120s` → `300s`) *(Heurística #5 y #9)*.
- **Protección de cierre de sesión con advertencia offline y de cola pendiente** ([Layout.tsx:454-554](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L454-L554)): Alerta antes de cerrar sesión sin señal o con registros locales sin subir *(Heurística #5: Prevención de errores)*.
- **Preservación de cambios locales pendientes durante `pullRemoteLogs` y `refreshAssignments`** ([useSyncQueue.ts:129-131, 223-225](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L223-L225)): Nunca sobrescribe registros con `syncStatus !== 'SYNCED'` al descargar datos del servidor *(Heurística #5)*.

---

## 2. Hallazgos Priorizados por Severidad

> **Criterio de severidad (Nielsen: frecuencia × impacto × persistencia):**  
> **Crítico:** Bloquea la tarea, provoca pérdida percibida/real de datos, corrompe resultados o muestra estados falsos.  
> **Alto:** Fricción frecuente o falla visual/táctil seria; el usuario puede recuperarse pero pierde tiempo o confianza.  
> **Medio:** Fricción moderada, inconsistencia con `design.md`/`tokens.css` o brecha de arquitectura/resiliencia.  
> **Bajo:** Pulido de legibilidad, copy o accesibilidad secundaria.

---

### Crítico

#### C-01 · Desfase de zona horaria UTC en filtro de fechas y agrupación cronológica `"Hoy / Ayer"`
- **Ubicación:** [DashboardPage.tsx:63-84](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L63-L84), [243-245](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L243-L245), [292](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L292)
- **Rol afectado:** Administrador / Supervisor y Técnico en campo
- **Heurística / Eje:** Heurística #2 (Relación entre el sistema y el mundo real) y #4 (Consistencia y estándares) · **Eje 4 (Estabilidad y fechas locales)**
- **Qué ocurre:**
  1. `formatDateGroupHeader` calcula `todayKey = today.toISOString().slice(0, 10)` y `yesterdayKey = yesterday.toISOString().slice(0, 10)` en **UTC**.
  2. El filtro por rango (`L243-245`) extrae `logDateKey = (log.startedAt || '').slice(0, 10)` (fecha **UTC** del ISO) y la compara directamente contra `dateFrom`/`dateTo` de `<input type="date">` (fecha **calendario local**).
  3. La agrupación de Agenda (`L292`) también recorta los primeros 10 caracteres en UTC, mientras la hora de cada tarjeta (`formatTimeOnly`, `L919`) se formatea en hora local `es-MX`.
- **Impacto real:** En México (`UTC-6`), cualquier visita realizada después de las **18:00 hora local** se almacena con fecha UTC del día siguiente (`T00:00:00Z`+). A las 19:30 del 9 de diciembre, una bitácora recién creada muestra hora `"19:30"` bajo el grupo **"jueves, 10 de diciembre"**, desaparece si el Admin filtra `Desde: 2026-12-09 / Hasta: 2026-12-09`, y al cruzar las 18:00 todos los registros de la mañana pasan a etiquetarse erróneamente como `"Ayer"`.
- **Solución técnica concreta:**
  - Crear un módulo compartido `frontend/src/utils/dateLocal.ts` con `toLocalDateKey(isoOrDate: string | Date): string` basado en `getFullYear()`, `getMonth() + 1` y `getDate()` en zona horaria local (con validación `!Number.isNaN(date.getTime())`).
  - Usar `toLocalDateKey()` de forma consistente en `formatDateGroupHeader`, en el filtro `dateFrom`/`dateTo` y en la agrupación de `timelineGroups`.

#### C-02 · Errores de red silenciados tras falsos `"Todo actualizado."`, sin `AbortController` ni estado de error con `"Reintentar"`
- **Ubicación:** [useSyncQueue.ts:201-245](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L201-L245), [336-442](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L336-L442), [569-573](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L569-L573); [DashboardPage.tsx:105-145](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L105-L145), [754-783](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L754-L783)
- **Rol afectado:** Ambos roles (crítico con red celular inestable o caídas 5xx del servidor)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #9 (Ayudar a reconocer, diagnosticar y recuperarse de errores) · **Eje 4 (Estados de error y estabilidad)**
- **Qué ocurre:**
  1. `useSyncQueue.ts` **nunca instancia `AbortController`** ni pasa `signal` a `refreshClients` (`L377`), `pullRemoteLogs` (`L386`) ni `refreshAssignments` (`L395`), pese a que [api.ts:265, 349, 406](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts#L406-L415) ya soportan `AbortSignal`. Al cerrar sesión (`enabled` → `false`) o desmontar el proveedor, las peticiones GET siguen corriendo y pueden escribir datos de la sesión anterior en IndexedDB.
  2. Los bloques `catch` en `L378-400` **tragan silenciosamente** cualquier error de red o HTTP 500 de los 3 GET. Inmediatamente después (`L405, L423`), `syncNow()` ejecuta `setLastSyncedAt(new Date().toISOString())` y `setLastSyncMessage('Todo actualizado.')`.
  3. `DashboardPage.tsx` no tiene estado de error de red. Si el primer pull falla y la caché local está vacía, muestra **"Aún no hay bitácoras registradas"** (`L761`) sin ningún aviso de fallo ni botón `"Reintentar"`. Si ya existía caché, muestra datos desactualizados disfrazados de `"Todo actualizado."`.
- **Impacto real:** El usuario confía en que no tiene trabajo pendiente o en que el tablero está al día cuando en realidad el backend falló o el enlace móvil cayó por timeout.
- **Solución técnica concreta:**
  1. Gestionar un `AbortController` por ciclo de `syncNow()` en `useSyncQueue.ts` (abortándolo en cleanup cuando `enabled` cambie a `false` o al desmontar) y propagar `controller.signal` a `refreshClients`, `pullRemoteLogs` y `refreshAssignments`.
  2. Capturar y exponer `lastPullError: string | null` y `hasCompletedInitialSync: boolean` en `SyncQueueState`; solo actualizar `lastSyncedAt` y mostrar `"Todo actualizado."` si los GET remotos completaron sin error.
  3. En `DashboardPage.tsx`:
     - Si `lastPullError` existe y `allLogs.length === 0`, mostrar un estado dedicado de **error de conexión** con mensaje legible (`extractApiError`) y botón `"Reintentar"` (`syncNow`).
     - Si `lastPullError` existe y `allLogs.length > 0`, mostrar un banner de advertencia no bloqueante (*"No se pudo actualizar desde el servidor; mostrando datos guardados en este dispositivo"*) + botón `"Reintentar"`, preservando íntegra la caché local.

#### C-03 · Borradores locales (`db.serviceLogDrafts`) completamente invisibles en el Dashboard
- **Ubicación:** [DashboardPage.tsx:124-138](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L124-L138); [indexedDb.ts:102-121, 150, 248-262](file:///home/david/workspace/python/bitacora-pwa/frontend/src/db/indexedDb.ts#L102-L121); [SyncStatusBadge.tsx:53-73](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/SyncStatusBadge.tsx#L53-L73)
- **Rol afectado:** Técnico en campo (principal) y Administrador cuando captura bitácoras
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema), #6 (Reconocimiento antes que recuerdo) y #3 (Control y libertad del usuario) · **Eje 1 y Eje 3**
- **Qué ocurre:** La base local ya persiste borradores completos en `db.serviceLogDrafts` (clave `'new'` o `'assignment:<id>'`, paso actual `1|2|3`, cliente seleccionado, fotos comprimidas, hallazgos y firma), pero ni `DashboardPage.tsx` ni `SyncStatusBadge.tsx` consultan jamás esta tabla.
- **Impacto real:** Si un técnico interrumpe una bitácora en el Paso 2 (p. ej. esperando al cliente para firmar) y vuelve a `/` o el navegador suspende la pestaña, no ve ningún rastro de su borrador. Piensa que perdió fotos y diagnóstico, o inicia un borrador nuevo sin saber que ya tenía uno ligado a una asignación.
- **Solución técnica concreta:**
  1. Suscribirse reactivamente en el hook del Dashboard a `useLiveQuery(() => db.serviceLogDrafts.orderBy('updatedAt').reverse().toArray(), [], [])`.
  2. Renderizar una tarjeta/franja prioritaria **"Borradores en progreso (N)"** arriba del listado (especialmente prominente para el Técnico) mostrando cliente o título de asignación, paso actual (`Paso 2 de 3`), conteo de fotos, última edición (`.measured`) y acciones en 1 toque: **"Continuar"** (`/new` o `/new?assignment=<id>`) y **"Descartar"** (con confirmación).

#### C-04 · Mezcla de bitácoras y asignaciones en `pendingCount`/`errorCount` rompe pestañas de filtro y falsea alertas
- **Ubicación:** [useSyncQueue.ts:63-79](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L63-L79); [DashboardPage.tsx:108-109, 307-313, 414-447, 478-498](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L307-L313)
- **Rol afectado:** Técnico en campo y Administrador
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema), #4 (Consistencia y estándares) y #5 (Prevención de errores) · **Eje 3 (Cola de sincronización)**
- **Qué ocurre:** `useSyncQueue` suma bitácoras + asignaciones en `pendingCount` y `errorCount`. Sin embargo, `DashboardPage.tsx` usa esos totales combinados como contadores de elementos que **solo operan sobre `allLogs`**:
  - La pestaña `"Pendientes"` (`L309`) muestra `pendingCount`, pero `filteredLogs` (`L234`) solo filtra `allLogs`.
  - La pestaña `"Con error"` (`L312`) muestra `errorCount`, pero `filteredLogs` (`L237`) solo filtra `allLogs`.
  - El banner de alerta (`L433, L438, L443`) dice literalmente `"{pendingCount} bitácora(s) en cola local"` aunque todos los elementos pendientes sean **asignaciones**.
  - Además, `useSyncQueue` cuenta globalmente sin filtrar por usuario si hubiera residuos locales de otra sesión.
- **Impacto real:** Si un técnico actualiza 2 asignaciones offline (0 bitácoras pendientes), el KPI dice `2`, el banner dice `"2 bitácora(s) en cola local"` y la pestaña `"Pendientes [2]"` al presionarse muestra **"Sin coincidencias para los filtros actuales"** (`0` filas).
- **Solución técnica concreta:**
  1. Exponer conteos desglosados en `useSyncQueue.ts`: `pendingLogsCount`, `pendingAssignmentsCount`, `errorLogsCount`, `errorAssignmentsCount` (manteniendo `pendingCount` y `errorCount` como totales globales para el badge del header).
  2. Usar `allLogs.filter(l => l.syncStatus !== 'SYNCED').length` y `allLogs.filter(l => l.syncStatus === 'ERROR').length` en las pestañas `"Pendientes"` y `"Con error"` del listado de bitácoras.
  3. En el banner superior y el KPI de cola, redactar desglosado cuando existan ambos tipos (*"2 bitácoras y 1 asignación pendientes de subir"*).

#### C-05 · Truncamiento silencioso a 4 páginas en `pullRemoteLogs` distorsiona KPIs, filtros y panel de técnicos del Administrador
- **Ubicación:** [useSyncQueue.ts:201-244](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L201-L244); [DashboardPage.tsx:152-181, 677-733, 948-1062](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L152-L181)
- **Rol afectado:** Administrador / Supervisor
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #5 (Prevención de errores) · **Eje 1 y Eje 4**
- **Qué ocurre:** `pullRemoteLogs` se detiene arbitrariamente en `page <= 4` (`L208`). Cuando la organización supera 4 páginas de bitácoras (`hasNext === true`), `DashboardPage.tsx` sigue mostrando `"Total bitácoras"`, `"Firmadas / Cerradas"`, filtros `"Desde / Hasta"` y `"Actividad de Técnicos"` como si abarcaran toda la organización, sin informar jamás que el caché local está truncado a las 4 páginas más recientes.
- **Impacto real:** Un supervisor que filtra el mes pasado o revisa el total de visitas de un técnico obtiene cifras falsamente bajas y concluye erróneamente que faltan registros.
- **Solución técnica concreta:**
  1. Devolver desde `pullRemoteLogs` el metadato `{ totalRemoteCount: number; isTruncated: boolean }` (aprovechando `response.count` de `PaginatedResponse` ya tipado en [types/index.ts:31-36](file:///home/david/workspace/python/bitacora-pwa/frontend/src/types/index.ts#L31-L36)) y exponerlo en `SyncQueueState`.
  2. Cuando `isTruncated === true`, mostrar una nota explícita junto al contador de resultados (*"Mostrando los últimos N registros en caché local de M totales — consulta Reportes para histórico completo"* con enlace directo a `/reports`) o habilitar carga incremental (`"Cargar más bitácoras"`).

---

### Alto

#### A-01 · Conflación del estado de negocio (`DRAFT`/`SIGNED`/`CLOSED`) con el estado de red (`PENDING`/`ERROR`/`SYNCED`) y ausencia de `"Reintentar"` en fila
- **Ubicación:** [DashboardPage.tsx:27, 821, 845-849, 927](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L821); [StatusBadges.tsx:45-178](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/StatusBadges.tsx#L45-L178); [useSyncQueue.ts:264](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L264)
- **Rol afectado:** Técnico en campo y Administrador / Supervisor
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema), #4 (Consistencia y estándares) y #9 (Recuperación de errores) · **Eje 3 (Visibilidad Offline-First)**
- **Qué ocurre:**
  1. `StatusBadges.tsx` ya provee chips desacoplados (`LogBusinessStatusBadge` y `LogSyncStateBadge`), pero `DashboardPage.tsx` sigue usando el chip legado combinado `LogStatusBadge`.
  2. Cuando `syncStatus` es `'PENDING'`, `'SYNCING'` o `'ERROR'`, `LogStatusBadge` retorna temprano y **oculta por completo si la bitácora ya está firmada o sin firma**.
  3. Cuando una bitácora sube sin firma (`useSyncQueue.ts:264` envía `status: 'SYNCED'`), `LogStatusBadge` la pinta verde como `"Sincronizada"` (`L172-177`), confundiéndola visualmente con un trabajo cerrado/firmado en lugar de señalar `"Sin firma"`.
  4. En vista **Lista** (`L845-849`), las filas con `ERROR` muestran `syncError` como texto pasivo dentro del `<Link>` **sin botón `"Reintentar"`** en línea; en vista **Agenda** (`L897-938`), **`syncError` ni siquiera se renderiza**.
- **Impacto real:** Ni el técnico ni el supervisor distinguen de un vistazo qué bitácoras necesitan firma del cliente vs cuáles solo esperan señal; además, reintentar un envío fallido obliga a entrar al detalle o abrir el cajón superior.
- **Solución técnica concreta:**
  1. Sustituir `<LogStatusBadge />` por `<LogBusinessStatusBadge logStatus={log.status} hasSignature={Boolean(log.signedByName || log.signatureUrl || log.signatureBlob)} />` + `<LogSyncStateBadge syncStatus={log.syncStatus} />` (en estado `SYNCED`, puede mostrarse compacto como `"En servidor"` o ícono sutil para no saturar `360px`).
  2. En ambos modos (Lista y Agenda), renderizar la caja `role="alert"` con `log.syncError` cuando `syncStatus === 'ERROR'`, acompañada de un botón independiente `"Reintentar"` (`min-h-[44px]` en móvil, fuera del `<Link>` o con `stopPropagation` + contenedor estructurado) que invoque `syncSingleLog(log.id)`.
  3. Añadir un filtro rápido **"Sin firma"** (`status !== 'SIGNED' && status !== 'CLOSED'`) en la barra de filtros.

#### A-02 · Flash de estado vacío en carga inicial y esqueleto incompleto en la banda de KPIs
- **Ubicación:** [DashboardPage.tsx:124-140, 466-527, 737-783](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L737-L783); [useSyncQueue.ts:53, 569-573](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L569-L573)
- **Rol afectado:** Ambos roles (en cada primer inicio de sesión o caché limpia)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #4 (Consistencia y estándares) · **Eje 4 (Estados de carga y vacíos)**
- **Qué ocurre:** `isLoading` depende exclusivamente de `logs === undefined` (`L140`). Dexie resuelve `[]` en pocos milisegundos antes de que `syncNow()` termine el primer `GET /service-logs/`. Como resultado, durante 0.5–3 segundos aparece el estado vacío `"Aún no hay bitácoras registradas — Crear primera bitácora"` y luego salta abruptamente al listado real. Además, durante `isLoading`, los KPIs mezclan `'—'` con subtextos falsos en cero (`0 sincronizadas`, `0% con conformidad`, `Chk 0%`, `pendingCount: 0 / Cola limpia`).
- **Impacto real:** Parpadeo brusco (layout shift) y alarma innecesaria al abrir la app creyendo que se borraron los registros.
- **Solución técnica concreta:**
  1. Derivar `const isInitialLoading = logs === undefined || (allLogs.length === 0 && isSyncing && !lastSyncedAt && !lastPullError);` (apoyado en `hasCompletedInitialSync` de `useSyncQueue`).
  2. Mostrar skeletons coherentes tanto en la banda de KPIs (barras `animate-pulse motion-reduce:animate-none` en lugar de `'—'` + `0%`) como en el listado hasta completar la primera hidratación.

#### A-03 · 3 inputs de filtro rompen el estándar `16px` anti-zoom iOS y 6 grupos de controles violan targets táctiles `≥ 44px` en móvil
- **Ubicación:** [DashboardPage.tsx:454, 550, 567, 580, 603, 636, 652, 668, 690, 713, 729, 1021](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L686-L731); [index.css:195-206](file:///home/david/workspace/python/bitacora-pwa/frontend/src/index.css#L195-L206); [design.md:33-35](file:///home/david/workspace/python/bitacora-pwa/design.md#L33-L35)
- **Rol afectado:** Técnico en campo (`360px`–`430px`) y Administrador en móvil
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #5 (Prevención de errores) · **Eje 2 (Ergonomía móvil y tokens)**
- **Qué ocurre:**
  - **Regresión anti-zoom iOS (`< 16px`):** En `index.css:196-199`, `.field-input` define `font-size: 1rem` (`16px`) en `@layer components` para `< 640px`. Sin embargo, `#dash-client-filter` (`L690`), `#dash-date-from` (`L713`) y `#dash-date-to` (`L729`) añaden la utilidad `text-xs` (`12px`, en `@layer utilities`), que sobrescribe `1rem` y dispara el auto-zoom forzado en iOS Safari.
  - **Targets táctiles `< 44px` en `< 640px`:**
    1. Botón `"Sincronizar ahora"` del banner (`L454`): `min-h-[34px]` sobrescribe los `44px` de `.btn-secondary`.
    2. Botón `"Limpiar búsqueda"` `X` (`L550`): `p-1` + icono `14px` ≈ **`22px × 22px`**.
    3. Selector `"Lista / Agenda"` (`L567, L580`): `py-1.5 text-xs` ≈ **`28px`**.
    4. Pestañas de filtro (`Todas`, `Pendientes`, etc., `L603`): `py-1.5 text-xs` ≈ **`32px`**.
    5. Chips de tipo de servicio (`L636, L652`) y chip de técnico activo (`L668`): `py-1 text-xs` ≈ **`26px`**.
    6. Botón `"Filtrar"` / `"Activo"` en Actividad de Técnicos (`L1021`): `py-1 text-xs` ≈ **`26px`**.
- **Impacto real:** En campo (una mano, movimiento, guantes o sol directo), los toques fallidos en chips de `26px` o la `X` de `22px` generan frustración continua, y el zoom automático en iOS descoloca el viewport del tablero.
- **Solución técnica concreta:**
  - En los 3 filtros admin (`L690, L713, L729`), sustituir `text-xs` por `text-base sm:text-xs` (o eliminar `text-xs` en móvil dejando el `1rem` de `.field-input`).
  - Aplicar `min-h-[44px] sm:min-h-[34px]` (o `min-h-[36px]` en `sm+`) a los 6 grupos de botones/chips, y ampliar el botón `X` de búsqueda a `h-11 w-11 sm:h-8 sm:w-8` con `right-0.5` y `pr-11` en el input.

#### A-04 · KPIs estáticos (no accionables) e indiferenciados por rol; jerga `"Chk"` y `"100%"` engañoso con 0 registros
- **Ubicación:** [DashboardPage.tsx:152-181, 465-527](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L465-L527)
- **Rol afectado:** Ambos roles
- **Heurística / Eje:** Heurística #7 (Flexibilidad y eficiencia de uso), #2 (Mundo real) y #8 (Diseño minimalista) · **Eje 1 (Relevancia por rol y 1 clic)**
- **Qué ocurre:**
  1. Ninguna de las 4 tarjetas KPI es interactiva (`<div>` pasivos); hacer clic/tocar `"Pendientes local"` o `"Firmadas / Cerradas"` no filtra la tabla ni abre la cola.
  2. Ambos roles ven exactamente las mismas métricas genéricas:
     - Al **Admin** le faltan indicadores críticos de supervisión: **Bitácoras de hoy / mes**, **Pendientes de firma o cierre**, **Asignaciones activas/vencidas** y **Técnicos activos**; en cambio desperdicia 1 de 4 slots en `"Tasa de sincronización"` (que casi siempre es `100%` en oficina).
     - Al **Técnico** las 4 métricas de gestión le roban ~200px de pantalla en `360px` antes de ver sus tareas urgentes (cola offline, borradores, asignaciones de hoy y acceso rápido a `/new`).
  3. La etiqueta `"Chk 0%"` (`L523`) es una abreviatura críptica, `"En cola IndexedDB"` (`L493`) expone jerga técnica del navegador y `syncRate` (`L158`) muestra `100%` cuando `total === 0`.
- **Impacto real:** El Dashboard funciona como un listado con estadísticas decorativas en lugar de una consola de acción inmediata para cada perfil.
- **Solución técnica concreta:**
  - Convertir cada tarjeta KPI en `<button type="button">` con estado activo (`aria-pressed`, borde `border-accent`) que aplique el filtro correspondiente en 1 clic (o abra el cajón de sync / navegue a `/assignments`).
  - **KPIs Admin (4 tarjetas accionables):** (1) *Hoy / Mes* (filtra fecha de hoy), (2) *Pendientes de firma* (filtra `UNSIGNED`), (3) *Firmadas / Cerradas* (filtra `SIGNED`), (4) *Cola local / Errores* (filtra `PENDING`/`ERROR` o abre cajón) — más acceso rápido a asignaciones vencidas.
  - **Resumen Técnico (compacto, 2–3 tarjetas accionables en 1 fila en móvil):** (1) *Mis asignaciones hoy/vencidas* (abre `/assignments` o tarjeta directa), (2) *Cola local / Borradores*, (3) *Sin firma* — más CTA visible `"Nueva Bitácora"` (`min-h-[48px]`) o barra superior ligera sin redundar excesivamente con la bottom nav.
  - Reemplazar `"Chk"` por `"Checklist"`, `"En cola IndexedDB"` por `"Guardadas en este dispositivo"` y mostrar `"—"` en `syncRate` cuando `total === 0`.

#### A-05 · Banner de asignaciones del Técnico sin señales de urgencia ("Vencidas / Hoy") ni inicio directo de bitácora (`/new?assignment=<id>`)
- **Ubicación:** [DashboardPage.tsx:130-138, 391-411](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L391-L411)
- **Rol afectado:** Técnico en campo (y visibilidad nula para Admin en móvil)
- **Heurística / Eje:** Heurística #7 (Flexibilidad y eficiencia de uso) y #6 (Reconocimiento antes que recuerdo) · **Eje 1 (Relevancia operativa y 1 clic)**
- **Qué ocurre:** El Dashboard solo calcula un número entero `activeAssignmentsCount` y enlaza a `/assignments`. No distingue asignaciones **vencidas** (`scheduledFor < ahora`), **para hoy** ni **en progreso**, ni muestra la próxima visita con cliente, hora y botón directo a `/new?assignment=<id>`. Además, el Admin en móvil (`< 640px`) no ve ningún contador de asignaciones porque el botón del header tiene `hidden sm:inline-flex` (`L359`).
- **Impacto real:** El técnico debe hacer múltiples saltos entre `/` → `/assignments` → `/new?assignment=<id>` para arrancar su servicio urgente del día, y puede pasar por alto una orden vencida si solo entra a `/` a revisar sus bitácoras.
- **Solución técnica concreta:**
  - Consultar `db.serviceAssignments` completas (en estado `PENDING`/`IN_PROGRESS`) para clasificar en zona horaria local: `overdueCount`, `todayCount` y `nextAssignment` (ordenada por `scheduledFor` ascendente).
  - Para el **Técnico**, reemplazar el banner genérico por una tarjeta compacta **"Tu próxima visita"** con badge de urgencia (`Vencida` en `bad` o `Hoy HH:MM` en `cool`), nombre del cliente, título del servicio y 2 acciones en 1 toque: **"Iniciar / Continuar bitácora"** (`/new?assignment=<id>`) y **"Ver agenda (N)"** (`/assignments`).

#### A-06 · Monolito `DashboardPage.tsx` (1,066 líneas / ~44.7 KB) sin separación de estado ni subcomponentes
- **Ubicación:** [DashboardPage.tsx:1-1066](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L1-L1066)
- **Rol afectado:** Ambos roles (rendimiento en gama media/baja Android y mantenibilidad)
- **Heurística / Eje:** Heurística #7 (Eficiencia de uso) · **Eje 2 (Modularización)**
- **Qué ocurre:** Un único componente concentra consultas Dexie, cálculo de KPIs, agregación de técnicos, motor de búsqueda/filtros, agrupación de Agenda, cabecera, banners, barra de filtros, tabla/tarjetas, línea de tiempo y sidebar. Cada carácter tecleado en el buscador (`L541`) fuerza la reconciliación de los 1,066 nodos JSX.
- **Impacto real:** Latencia perceptible al escribir búsquedas en teléfonos de campo con > 100 bitácoras locales y alta fragilidad al evolucionar vistas diferenciadas de Admin vs Técnico.
- **Solución técnica concreta:**
  - Extraer a `frontend/src/features/dashboard/`:
    - `useDashboardData.ts` (consultas `useLiveQuery` para logs, clientes, asignaciones y `serviceLogDrafts`, más estados de filtro, métricas por rol y agregación de técnicos),
    - `DashboardHeader.tsx`, `DraftsBanner.tsx`, `NextAssignmentCard.tsx`, `SyncQueueAlert.tsx`,
    - `DashboardKpiStrip.tsx` (variantes Admin / Técnico accionables),
    - `DashboardFiltersBar.tsx` (colapsable en móvil),
    - `ServiceLogList.tsx` y `ServiceLogTimeline.tsx`,
    - `TechnicianActivityPanel.tsx` (solo Admin),
    - `DashboardSkeleton.tsx` y `DashboardEmptyOrErrorState.tsx`.

---

### Medio

#### M-01 · Alta densidad de filtros en `360px`–`430px` (~700px de chrome antes del listado) y ausencia de `"Limpiar filtros"` cuando hay resultados parciales
- **Ubicación:** [DashboardPage.tsx:534-734, 776-780](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L534-L734)
- **Rol afectado:** Técnico y Administrador en móvil (`360px`–`430px`)
- **Heurística / Eje:** Heurística #8 (Diseño estético y minimalista) y #3 (Control y libertad del usuario) · **Eje 2 y Eje 4**
- **Qué ocurre:** En móvil, la tarjeta de herramientas despliega permanentemente buscador, alternador Lista/Agenda, 5 pestañas de estado, 5 chips de servicio y (para Admin) 3 controles de cliente/fechas, ocupando ~360px adicionales bajo los KPIs. Además, el botón `"Limpiar filtros"` solo aparece cuando el resultado es `0` (`L776`); si hay filtros activos devolviendo 2 filas, el usuario debe deshacerlos uno por uno (y no hay aviso si `dateFrom > dateTo`).
- **Impacto real:** En pantallas de `360×740px`, el usuario debe hacer scroll completo solo para ver el primer registro, y desactivar filtros combinados requiere múltiples toques.
- **Solución técnica concreta:**
  - En `< 640px`, mantener visibles solo **Buscador + Pestañas principales** y agrupar filtros secundarios (Tipo de servicio, Cliente, Desde/Hasta) tras un botón `"Filtros"` con badge numérico de filtros activos (`min-h-[44px]`).
  - Mostrar siempre un botón `"Limpiar filtros"` en la cabecera del listado (`L787-793`) cuando `hasActiveFilters === true`, y validar `dateFrom > dateTo` mostrando aviso inline (*"La fecha 'Desde' no puede ser posterior a 'Hasta'"*).

#### M-02 · Administrador en móvil (`< 640px`) no tiene ruta de navegación a Reportes Ejecutivos (`/reports`) y en escritorio se duplican botones del sidebar
- **Ubicación:** [DashboardPage.tsx:358-388](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L358-L388); [Layout.tsx:150-206, 375-449](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L375-L449)
- **Rol afectado:** Administrador / Supervisor
- **Heurística / Eje:** Heurística #7 (Eficiencia), #8 (Minimalismo) y #4 (Consistencia) · **Eje 1 y Eje 2**
- **Qué ocurre:** En escritorio (`lg+`), `DashboardPage.tsx:358-388` duplica 5 enlaces (`Asignaciones`, `Usuarios`, `Clientes`, `Reportes`, `Nueva Bitácora`) que ya son fijos en el sidebar de `Layout.tsx`. Al mismo tiempo, todos esos botones usan `hidden sm:inline-flex`, y la barra inferior móvil de `Layout.tsx:375-449` para Admin contiene `Tablero`, `Agenda`, `Nueva`, `Usuarios`, `Clientes` — **omitiendo `/reports` por completo**.
- **Impacto real:** Un supervisor en teléfono (`< 640px`) literalmente no tiene ningún botón en toda la interfaz para abrir `/reports`, mientras que en escritorio el encabezado del Dashboard se recarga con 5 botones redundantes.
- **Solución técnica concreta:**
  - Dejar en el encabezado del Dashboard solo acciones contextuales primarias (`Nueva Bitácora` + `Reportes` para Admin, visible también en móvil o accesible desde el menú de perfil de `Layout.tsx:334-353`).
  - Eliminar los enlaces redundantes `Usuarios`, `Clientes` y `Asignaciones` del encabezado en `lg+` (ya fijos en el sidebar), manteniéndolos solo si se requieren en `sm–md` o mediante el menú móvil.

#### M-03 · "Actividad de Técnicos" filtra por nombre en texto libre, atribuye actividad falsa al Admin y omite técnicos sin bitácoras recientes
- **Ubicación:** [DashboardPage.tsx:183-228, 247-254, 948-1062](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L183-L228)
- **Rol afectado:** Administrador / Supervisor
- **Heurística / Eje:** Heurística #5 (Prevención de errores) y #2 (Mundo real) · **Eje 1 y Eje 4**
- **Qué ocurre:**
  1. La clave de agregación y filtrado es `rawName.toLowerCase()` (`L201, L253`), cayendo a `currentUserName` si `log.technicianName` falta — atribuyendo bitácoras sin nombre al Administrador logueado y fallando si dos técnicos comparten nombre o se edita un apellido.
  2. Para el usuario actual (`L195`), inicializa `lastActivityAt: lastSyncedAt`, mostrando `"Última actividad: hoy HH:MM"` incluso cuando el Admin tiene `0` visitas.
  3. El subtítulo `L958` dice *"Fuente: sesión actual y registros locales/sincronizados"* (jerga de implementación).
- **Impacto real:** El supervisor lee actividad inexistente del propio administrador y puede obtener filtros inconsistentes al hacer clic en un técnico.
- **Solución técnica concreta:**
  - Agrupar y filtrar por `technicianId` (con fallback controlado `'unassigned'` solo si realmente no existe ID), inicializar `lastActivityAt: null` hasta encontrar un registro real, y redactar el subtítulo en lenguaje operativo (*"Según bitácoras visibles en el tablero"*).

#### M-04 · `lastSyncMessage` oculta la hora de última sincronización (`lastSyncedAt`) y la tarjeta "Cola Offline" del sidebar no abre el cajón
- **Ubicación:** [DashboardPage.tsx:342-355](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L342-L355); [Layout.tsx:210-241](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L210-L241); [useSyncQueue.ts:423](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L423)
- **Rol afectado:** Ambos roles
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #7 (Eficiencia) · **Eje 3**
- **Qué ocurre:**
  1. Como `useSyncQueue.ts:423` deja `lastSyncMessage = 'Todo actualizado.'` de forma permanente tras sincronizar, el operador ternario en `DashboardPage.tsx:343-349` siempre entra en la primera rama y **nunca muestra `Última sincronización: HH:MM`** una vez finalizada una sincronización.
  2. En el sidebar de escritorio (`Layout.tsx:211-240`), el bloque `"Cola Offline"` instruye *"Abre el panel superior para revisar y reintentar"* en lugar de ser interactivo.
- **Impacto real:** El usuario no sabe si `"Todo actualizado."` ocurrió hace 10 segundos o hace 4 horas antes de entrar a un sótano sin señal.
- **Solución técnica concreta:**
  - Mostrar **ambos** datos combinados: `Última sincronización: 09 dic, 01:10 · Todo actualizado.` (y si hubo error de pull, destacar el fallo en `text-bad`).
  - Exponer un evento o estado `openSyncDrawer` en `SyncContext` (o botón en `Layout.tsx`) para que la tarjeta `"Cola Offline"` del sidebar abra directamente el cajón de `SyncStatusBadge`.

#### M-05 · Contraste degradado en el contador de pestaña activa (`bg-paper/15`) en modo claro y oscuro
- **Ubicación:** [DashboardPage.tsx:605, 610-618](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L605-L618); [tokens.css:20-21, 65-66](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css#L20-L21)
- **Rol afectado:** Ambos roles (ambos temas, especialmente modo claro bajo sol y modo oscuro)
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #8 (Jerarquía visual) · **Eje 2 (Temas claro/oscuro)**
- **Qué ocurre:** El botón activo usa `bg-accent text-accent-ink`, pero el contador interno aplica `bg-paper/15 text-accent-ink`. En claro, `paper` (`97.2%`) aclara el fondo detrás de texto claro (`98%`); en oscuro, `paper` (`17%`) oscurece el fondo detrás de texto oscuro (`18%`), reduciendo contraste en ambos modos *(nota de solapamiento a11y: la verificación numérica WCAG completa corresponde a auditoría de accesibilidad)*.
- **Solución técnica concreta:** Reemplazar `bg-paper/15 text-accent-ink` por `bg-accent-ink/15 text-accent-ink` (o `border border-accent-ink/25 bg-accent-ink/10 text-accent-ink`) para reforzar contraste de forma simétrica en claro y oscuro.

---

### Bajo

#### B-01 · Brechas menores de `.measured`, `max-w-none`, jerga plural `(s)` y etiquetas accesibles en buscador/banner
- **Ubicación:** [DashboardPage.tsx:414, 433, 438, 443, 538, 830-837, 979](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx#L830-L837); [SyncStatusBadge.tsx:253, 322, 425](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/SyncStatusBadge.tsx#L322); [Layout.tsx:474](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L474); [base.css:9](file:///home/david/workspace/python/bitacora-pwa/frontend/src/base.css#L9)
- **Rol afectado:** Ambos roles
- **Heurística / Eje:** Heurística #2 (Mundo real) y #4 (Consistencia y estándares) · **Eje 2**
- **Qué ocurre:**
  1. **`.measured` omitido en códigos técnicos y conteos:** Los números de serie y etiquetas de activo (`equipmentInfo.serial`, `asset_tag`, `DashboardPage.tsx:830-837`) no usan `.measured` (`slashed-zero` evita confundir `0` y `O`), y los contadores del cajón (`SyncStatusBadge.tsx:322, 425`) tampoco.
  2. **Copy inconsistente:** `DashboardPage.tsx:433, 438, 443` y `useSyncQueue.ts:413-421` usan `"bitácora(s)"` / `"elemento(s)"` mientras el resto de la pantalla usa pluralización natural (`resultado` / `resultados`).
  3. **`max-w-none` preventivo en modales:** `Layout.tsx:474` y `SyncStatusBadge.tsx:253` omiten `max-w-none` en `<h2>` (heredan `max-width: 30ch` de `base.css:9`).
  4. **Semántica de buscador y alerta (solapamiento a11y):** El `<input type="search">` (`DashboardPage.tsx:538`) carece de `aria-label` o `<label className="visually-hidden">`, y el banner de cola (`L414`) carece de `role="status"` / `role="alert"`; se sugiere validar la cobertura completa ARIA con auditoría de accesibilidad dedicada.
- **Solución técnica concreta:** Envolver seriales/activos y conteos del cajón en `.measured`, corregir pluralizaciones en español, agregar `max-w-none` en los `<h2>` de `Layout`/`SyncStatusBadge` y añadir `aria-label="Buscar bitácoras"` + `role="status"`/`role="alert"` al banner.

---

## 3. Matriz de Cobertura — 10 Heurísticas de Nielsen

| # | Heurística de Nielsen | Estado | Hallazgos vinculados |
| :-: | :--- | :---: | :--- |
| 1 | Visibilidad del estado del sistema | Deficiente | C-02, C-03, C-04, C-05, A-01, A-02, A-05, M-04 |
| 2 | Relación entre el sistema y el mundo real | Mejorable | C-01, A-04, M-03, B-01 |
| 3 | Control y libertad del usuario | Mejorable | C-03, M-01 |
| 4 | Consistencia y estándares | Mejorable | C-01, C-04, A-01, A-02, A-03, M-02, M-05, B-01 |
| 5 | Prevención de errores | Deficiente | C-04, C-05, A-03, M-01, M-03 |
| 6 | Reconocimiento antes que recuerdo | Mejorable | C-03, A-05, M-01 |
| 7 | Flexibilidad y eficiencia de uso | Deficiente | A-04, A-05, A-06, M-02, M-04 |
| 8 | Diseño estético y minimalista | Mejorable | A-04, M-01, M-02, M-05 |
| 9 | Reconocer, diagnosticar y recuperarse de errores | Deficiente | C-02, A-01 |
| 10 | Ayuda y documentación | Aceptable | Cobertura suficiente mediante copy contextual al corregir C-02, C-03 y C-05 (sin añadir texto innecesario) |

---

## 4. Plan de Refactorización en 3 Fases

### Fase 1 · Estabilidad Offline, `AbortController`, Fechas Locales y Errores (Bloqueantes)
**Objetivo:** Eliminar falsos estados de éxito, desfase horario, contadores rotos y pérdida percibida de borradores antes de tocar la arquitectura visual.

1. **Utilidad de fechas locales (`frontend/src/utils/dateLocal.ts`):**
   - Implementar `toLocalDateKey()`, `isTodayLocal()`, `isOverdueLocal()` y reemplazar todos los `.toISOString().slice(0, 10)` en [DashboardPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx) (filtros `Desde/Hasta`, agrupación Agenda y encabezados `Hoy/Ayer`). *(Resuelve C-01)*
2. **Resiliencia y `AbortController` en `useSyncQueue.ts`:**
   - Crear `AbortController` por ciclo en `syncNow()`, abortarlo al cerrar sesión (`enabled: false`) o desmontar y pasar `signal` a `refreshClients`, `pullRemoteLogs` y `refreshAssignments`.
   - Dejar de silenciar errores de pull: exponer `lastPullError`, `hasCompletedInitialSync`, `totalRemoteLogsCount`, `isLogsCacheTruncated`, y los contadores separados `pendingLogsCount`, `pendingAssignmentsCount`, `errorLogsCount`, `errorAssignmentsCount`.
   - Solo actualizar `lastSyncedAt` y fijar `"Todo actualizado."` si el pull remoto finalizó sin error. *(Resuelve C-02, C-04, C-05)*
3. **Veracidad de errores y visibilidad de borradores locales:**
   - Leer `db.serviceLogDrafts` en el Dashboard para mostrar borradores en progreso con `"Continuar"` y `"Descartar"` (con confirmación). *(Resuelve C-03)*
   - Separar estado de negocio y red usando `<LogBusinessStatusBadge />` + `<LogSyncStateBadge />`, mostrar `syncError` tanto en Lista como en Agenda y añadir botón `"Reintentar"` (`syncSingleLog`) en línea. *(Resuelve A-01)*
   - Corregir pestañas `"Pendientes"` / `"Con error"` y banner superior para usar conteos específicos de bitácoras vs asignaciones, y mostrar `lastSyncedAt` siempre junto al mensaje de estado. *(Resuelve C-04, M-04)*

**Criterio de verificación de Fase 1:** Pruebas con hora local > 18:00 UTC-6, simulación de backend 500/offline (sin falsos `"Todo actualizado."`, con banner/botón `"Reintentar"` preservando caché), borrador en `db.serviceLogDrafts` visible y recuperable en 1 clic, y conteos de pestañas exactamente iguales al número de filas filtradas.

---

### Fase 2 · Modularización, Diferenciación por Rol y Accionabilidad en 1 Clic
**Objetivo:** Desarmar el monolito de 1,066 líneas y adaptar el Dashboard al flujo real de cada rol.

1. **Extracción modular (`frontend/src/features/dashboard/`):**
   - Dividir `DashboardPage.tsx` en `useDashboardData.ts` + subcomponentes enfocados (`DashboardHeader`, `DraftsBanner`, `NextAssignmentCard`, `SyncQueueAlert`, `DashboardKpiStrip`, `DashboardFiltersBar`, `ServiceLogList`, `ServiceLogTimeline`, `TechnicianActivityPanel`, `DashboardSkeleton`, `DashboardEmptyOrErrorState`). *(Resuelve A-06)*
2. **KPIs accionables en 1 clic diferenciados por rol:**
   - **Admin / Supervisor:** *Visitas de hoy / mes*, *Pendientes de firma* (nuevo filtro `UNSIGNED`), *Firmadas / Cerradas*, *Cola local / Errores* — cada KPI filtra la lista o abre la cola en 1 clic.
   - **Técnico en campo:** Tarjeta prioritaria **"Tu próxima visita"** con urgencia `Vencida` / `Hoy` y botón directo a `/new?assignment=<id>`, franja de borradores locales y KPIs compactos accionables + filtro rápido `"Sin firma"`. *(Resuelve A-04, A-05)*
3. **Saneamiento de "Actividad de Técnicos" y navegación Admin móvil:**
   - Cambiar agrupación y filtro de técnicos de nombre string a `technicianId`, corregir `lastActivityAt` inicial a `null` y limpiar subtítulos técnicos. *(Resuelve M-03)*
   - Eliminar botones duplicados del sidebar en el header `lg+` y habilitar acceso a `/reports` para Admin en móvil (`< 640px`), además de hacer clicable la tarjeta `"Cola Offline"` del sidebar. *(Resuelve M-02, M-04)*

**Criterio de verificación de Fase 2:** `DashboardPage.tsx` reducido a un contenedor orquestador (< 180 líneas); cada KPI y alerta ejecuta su filtro o navegación en 1 clic; Admin móvil alcanza `/reports` sin escribir URL; búsqueda fluida sin re-renderizar KPIs ni sidebar.

---

### Fase 3 · Skeletons, Estados Vacíos/Error, Temas y Pulido Táctil (`360px`–`430px`)
**Objetivo:** Pulir la percepción de velocidad, la ergonomía en una mano y la fidelidad al sistema `Console` (`design.md`/`tokens.css`).

1. **Máquina de estados visual limpia (sin flashes):**
   - Implementar `DashboardSkeleton` (KPIs + filas) activo durante `isInitialLoading` (`logs === undefined || (allLogs.length === 0 && isSyncing && !lastSyncedAt && !lastPullError)`).
   - Diferenciar claramente los 4 estados terminales: (a) **Vacío real**, (b) **Vacío filtrado** con `"Limpiar filtros"`, (c) **Error de red sin caché** con `"Reintentar"`, (d) **Error de red con caché** preservando registros locales + banner superior `"Reintentar"`. *(Resuelve A-02, C-02)*
2. **Ergonomía móvil (`360px`–`430px`) y cero auto-zoom iOS:**
   - Quitar `text-xs` en móvil de `#dash-client-filter`, `#dash-date-from` y `#dash-date-to` (`text-base sm:text-xs`).
   - Garantizar `min-h-[44px]` en los 6 grupos de controles móviles (botón sync del banner, `X` del buscador, selector Lista/Agenda, pestañas de filtro, chips de servicio/técnico y botón `"Filtrar"`).
   - Colapsar filtros secundarios en móvil bajo un toggle `"Filtros (N)"`, mostrar siempre `"Limpiar filtros"` cuando haya filtros activos y validar rango `dateFrom > dateTo`. *(Resuelve A-03, M-01)*
3. **Pulido de temas, `.measured` y microcopy:**
   - Corregir contraste del contador en pestaña activa (`bg-accent-ink/15 text-accent-ink`).
   - Aplicar `.measured` a seriales/activos de equipos y contadores del cajón de sync, añadir `max-w-none` en `<h2>` de `Layout`/`SyncStatusBadge`, reemplazar jerga (`IndexedDB`, `Chk`, `(s)`) por español operativo y completar `aria-label` del buscador y `role="status"`/`role="alert"` del banner. *(Resuelve M-05, B-01)*

**Criterio de verificación de Fase 3:** Revisión visual en `360px`, `430px` y `1280px` en tema claro y oscuro verificando: cero auto-zoom en inputs, todos los targets `≥ 44px` en móvil, cero flash de estado vacío en carga inicial y contraste legible en todas las pills.
