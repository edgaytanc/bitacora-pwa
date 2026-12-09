# Auditoría UX/UI Heurística — Reportes Ejecutivos (`/reports`)

**Fecha:** 2026-12-09  
**Alcance (solo lectura — sin cambios de código):**
- **Diseño y layout:** [design.md](file:///home/david/workspace/python/bitacora-pwa/design.md), [tokens.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css), [base.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/base.css), [index.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/index.css), [Layout.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx)
- **Módulo de reportes:** [ExecutiveReportsPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx) (802 líneas / ~30 KB)
- **API, tipos y utilidades:** [api.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts), [dateLocal.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/utils/dateLocal.ts), [useSyncQueue.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts), [indexedDb.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/db/indexedDb.ts), [types/index.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/types/index.ts)
- **Referencia de contrato y navegación:** [backend/reports/views.py](file:///home/david/workspace/python/bitacora-pwa/backend/reports/views.py), [DashboardPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/DashboardPage.tsx), [useDashboardData.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/dashboard/useDashboardData.ts)

**Contexto operativo:** PWA Offline-First de bitácoras de servicio en sitio.
- **Perfil evaluado:** Administrador / Supervisor (escritorio `≥ 1024px` y móvil `360px`–`430px`).
- **Tarea principal:** Evaluar el cumplimiento operativo por periodo, cliente, técnico, estado y tipo de servicio; detectar cuellos de botella (bitácoras abiertas/sin firma); navegar al detalle operativo cuando algo llama la atención; y exportar evidencia ejecutiva fiable en PDF o CSV.

**Marco de evaluación:** 10 Heurísticas de Usabilidad de Jakob Nielsen + 4 ejes críticos del módulo de Reportes Ejecutivos.  
**Estado:** Solo lectura — pendiente de revisión y aprobación antes de ejecutar la Fase 1.

---

## 1. Resumen Ejecutivo

### Diagnóstico general

El módulo de **Reportes Ejecutivos (`/reports`)** aprovecha correctamente los tokens semánticos OKLCH de `tokens.css` (sin colores duros que rompan modo oscuro), aplica `.measured` (`tabular-nums`) en cifras clave y contempla un cálculo de respaldo offline desde IndexedDB. Sin embargo, a diferencia de otros módulos ya refactorizados en la aplicación (`DashboardPage`, `LogDetailPage`), `ExecutiveReportsPage.tsx` sigue siendo un **monolito de 802 líneas (~30 KB)** con **problemas críticos de integridad de datos, estabilidad de red/exportación, accionabilidad y ergonomía móvil**:

1. **Riesgo de datos cruzados y desfase de fechas:** `fetchExecutiveReport` carece de `AbortController`, permitiendo que respuestas lentas de filtros anteriores sobrescriban el reporte actual (*race condition*). Además, el cálculo offline y el sello del archivo descargado (`reporte_ejecutivo_YYYYMMDD`) usan cortes UTC (`.slice(0, 10)` / `.toISOString()`) en lugar de `toLocalDateKey`, no existe validación `date_from > date_to` y el selector de técnico queda vacío sin conexión.
2. **Exportación PDF/CSV frágil:** `downloadExecutiveReport` no acepta `AbortSignal` ni valida MIME/tamaño del `Blob`; `handleExport` usa `extractApiError` en lugar de `extractBlobApiError` (ocultando el motivo real de errores HTTP en respuestas `blob`), carece de candado síncrono `useRef` contra doble clic y deja `setTimeout` huérfanos para `URL.revokeObjectURL`. *(Nota de alcance: no existe envío por correo de reportes ejecutivos en frontend ni en `backend/reports/views.py`; `notifyServiceLog` aplica únicamente a bitácoras individuales.)*
3. **Estados de carga y error engañosos:** En la carga inicial online (`report === null`) o ante un error HTTP 500/red, `activeData` cae silenciosamente al `offlineFallbackReport` (que puede estar vacío o truncado a 4 páginas por `MAX_PULL_LOG_PAGES`), produciendo destellos de ceros/cifras parciales sin skeleton ni botón `"Reintentar"`. Los estados vacíos dicen *"para los filtros seleccionados"* incluso sin filtros activos.
4. **Cero accionabilidad y baja trazabilidad:** Ningún KPI, tarjeta de servicio ni fila de técnico/cliente es interactiva (sin filtro rápido ni drill-down al tablero `/`). El reporte descarta `generated_at`, `by_status` y `signed_count`/`closed_count` que el backend ya entrega, no resume el periodo/alcance aplicado ni persiste filtros en la URL.
5. **Regresiones táctiles en `360px`–`430px`:** Los 6 campos de filtro aplican `field-input text-xs`, anulando el estándar `16px` anti-zoom iOS de `index.css`; los 5 encabezados omiten `max-w-none` (sufriendo el recorte `20ch`/`30ch` de `base.css`); las dos tablas desbordan horizontalmente sin pista visual ni tarjetas móviles; y dos controles caen por debajo de `44px`.

### Puntaje por eje crítico (escala 1–10)

| Eje crítico de evaluación | Puntaje | Estado | Principal cuello de botella |
| :--- | :---: | :---: | :--- |
| **1. Filtros, fechas locales y exportación (PDF / CSV)** | **4.5 / 10** | Crítico | Desfase UTC en filtro offline y nombre de archivo; sin validación `date_from > date_to` ni presets rápidos; exportación sin `AbortController`, sin `extractBlobApiError`, sin validación `Blob` y sin guard `useRef`; filtro de técnico vacío offline. |
| **2. Jerarquía visual, legibilidad, modularización y temas** | **5.5 / 10** | Mejorable | Monolito de 802 líneas que recalcula agregación offline incluso online; 6 inputs con `text-xs` rompiendo `16px` anti-zoom iOS; 5 headings sin `max-w-none`; tablas sin adaptación móvil en `360px`–`430px`; targets `< 44px`; KPI duplicado y `by_status` desperdiciado. |
| **3. Accionabilidad y trazabilidad de resultados** | **3.5 / 10** | Crítico | Vista 100% estática sin drill-down ni filtrado por clic en filas/tarjetas/KPIs; `generated_at`, periodo/alcance activo y límite de 200 registros del PDF invisibles; filtros no reflejados en URL; `/reports` sin estado activo ni título en móvil. |
| **4. Estados de carga, vacíos, errores y estabilidad** | **4.0 / 10** | Crítico | Cero `AbortController` en GET (race condition al cambiar filtros rápido); flash de `offlineFallbackReport` en carga inicial sin skeletons ni indicador de refresco; sin `"Reintentar"` ante error; vacío real indistinguible de vacío por filtros; truncamiento de caché local oculto. |
| **Promedio global** | **4.4 / 10** | **Requiere Fase 1 antes de despliegue** | Priorizar `AbortController`, fechas locales, validación de rangos y endurecimiento de exportación PDF/CSV antes de modularizar y añadir drill-down. |

### Top 3 prioridades inmediatas (Mayor frecuencia × impacto)

1. **Blindar ciclo de vida de red, fechas locales y exportación PDF/CSV** ([api.ts:514-533](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts#L514-L533), [ExecutiveReportsPage.tsx:82-126, 280-316](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L82-L126)) — Añadir `AbortController` a todas las peticiones, migrar a `toLocalDateKey`, validar `date_from > date_to`, usar `extractBlobApiError`, validar MIME/tamaño del `Blob`, agregar candado síncrono `useRef` y limpiar `ObjectURL` al desmontar.
2. **Corregir estados de carga, error y vacío diferenciados sin flash de datos falsos** ([ExecutiveReportsPage.tsx:76-77, 104-108, 258, 390-409, 689-754](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L258)) — No mezclar carga inicial online ni errores de servidor con `offlineFallbackReport` silencioso; incorporar skeletons sin CLS, preservación de datos previos con indicador de refresco, banner de error `role="alert"` con `"Reintentar"` y estados vacíos reales vs filtrados con `"Limpiar filtros"`.
3. **Modularizar `ExecutiveReportsPage.tsx`, habilitar accionabilidad/trazabilidad y corregir ergonomía móvil (`360px`–`430px`)** ([ExecutiveReportsPage.tsx:320-802](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L320-L802)) — Extraer hook + agregador offline + subcomponentes, mostrar resumen de alcance y `generated_at`, añadir presets rápidos y drill-down interactivo, y corregir `16px` anti-zoom iOS, `max-w-none`, targets `≥ 44px` y tarjetas móviles para las tablas.

### Qué funciona bien ✓

- **Disciplina de tokens semánticos OKLCH en ambos temas** ([ExecutiveReportsPage.tsx:321-800](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L321-L800), [tokens.css:1-86](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css#L1-L86)): No hay colores hexadecimales ni clases `slate`/`gray` fijas; las superficies `.surface-card` y `.panels` mantienen contraste limpio en modo claro (`paper`) y oscuro (`graphite`) *(Heurística #4 y #8)*.
- **Tipografía tabular `.measured` consistente en métricas** ([ExecutiveReportsPage.tsx:419-485, 649-668, 715-791](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L419-L485)): Los KPIs, porcentajes, conteos de tabla y marcas temporales usan `Atkinson Hyperlegible Mono` con `tabular-nums`, facilitando la comparación vertical de columnas *(Heurística #4 y #8)*.
- **Recuperación automática al volver online y respaldo offline de lectura** ([ExecutiveReportsPage.tsx:82-95, 114-118](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L114-L118)): Al recuperar conectividad, el módulo dispara automáticamente la consulta remota y el catálogo de técnicos, y mientras está sin señal permite consultar métricas locales *(Heurística #1 y #9)*.
- **Asociación accesible de etiquetas en filtros** ([ExecutiveReportsPage.tsx:520-626](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L520-L626)): Los 6 controles cuentan con `<label htmlFor>` explícito y semántica nativa `<input type="date">` / `<select>` *(Heurística #6)*.
- **Exportación CSV compatible con Excel y aislamiento por organización en backend** ([backend/reports/views.py:288-385](file:///home/david/workspace/python/bitacora-pwa/backend/reports/views.py#L288-L385)): El backend aplica `IsOrganizationAdmin`, filtra estrictamente por `request.user.organization` e incluye BOM UTF-8 (`\ufeff`) en CSV *(Heurística #4 y #5)*.

---

## 2. Hallazgos Priorizados por Severidad

> **Criterio de severidad (Nielsen: frecuencia × impacto × persistencia):**  
> **Crítico:** Bloquea la tarea, corrompe cifras mostradas/exportadas o induce decisiones erróneas.  
> **Alto:** Fricción frecuente o falla táctil/visual seria; el usuario puede recuperarse pero pierde tiempo o confianza.  
> **Medio:** Fricción moderada, brecha de consistencia con `design.md`/`tokens.css` o limitación de eficiencia.  
> **Bajo:** Pulido de copy, accesibilidad secundaria o mejoras incrementales.

---

### Crítico

#### C-01 · Ausencia de `AbortController` en `fetchExecutiveReport` y `fetchOrganizationTechnicians` (race condition al cambiar filtros)
- **Ubicación:** [api.ts:514-521](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts#L514-L521), [ExecutiveReportsPage.tsx:82-118](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L82-L118)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #5 (Prevención de errores) · **Eje 4 (Estabilidad)**
- **Qué ocurre:**
  1. `fetchExecutiveReport(filters)` en `api.ts:514` no recibe `signal?: AbortSignal`.
  2. En `ExecutiveReportsPage.tsx:97-118`, cada cambio en cualquiera de los 6 filtros ejecuta `loadReport()` sin cancelar la petición anterior, sin contador de secuencia ni debounce.
  3. `fetchOrganizationTechnicians()` en `L85` tampoco pasa `AbortSignal` (pese a que `api.ts:303` ya lo soporta), limitándose a un booleano `cancelled` que no cancela la solicitud de red al desmontar.
- **Impacto real:** Si el supervisor selecciona *Cliente A* (consulta pesada, 1.4 s) y enseguida cambia a *Cliente B* (200 ms), los datos de *Cliente A* llegan después y sobrescriben `setReport(data)`. La pantalla muestra **cifras de Cliente A bajo el filtro visible de Cliente B**, comprometiendo decisiones ejecutivas. Además, navegar fuera de `/reports` mantiene conexiones abiertas innecesariamente.
- **Solución técnica concreta:**
  1. Actualizar `fetchExecutiveReport(filters?: ExecutiveReportFilters, signal?: AbortSignal)` en `api.ts` para reenviar `{ params, signal }`.
  2. En un hook dedicado (`useExecutiveReport`), mantener un `reportAbortRef = useRef<AbortController | null>(null)` que aborte cualquier petición previa antes de disparar la nueva y en el cleanup de desmontaje, ignorando errores cuando `controller.signal.aborted || isAbortError(err)`.
  3. Pasar también `AbortController.signal` a `fetchOrganizationTechnicians(controller.signal)`.

#### C-02 · Desfase UTC en filtro offline y nombre de archivo descargado + ausencia de validación `date_from > date_to`
- **Ubicación:** [ExecutiveReportsPage.tsx:123-125](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L123-L125), [294](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L294), [518-544](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L518-L544), [dateLocal.ts:51-57](file:///home/david/workspace/python/bitacora-pwa/frontend/src/utils/dateLocal.ts#L51-L57)
- **Heurística / Eje:** Heurística #2 (Relación entre el sistema y el mundo real) y #5 (Prevención de errores) · **Eje 1 (Filtros y fechas locales)**
- **Qué ocurre:**
  1. En modo offline (`L123`), `const dateKey = (log.startedAt || '').slice(0, 10)` compara la fecha **UTC** del timestamp ISO contra `filters.date_from` / `filters.date_to` (fechas locales de `<input type="date">`), ignorando `toLocalDateKey` que ya existe en `utils/dateLocal.ts`.
  2. Al exportar (`L294`), `const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')` estampa el nombre del archivo (`reporte_ejecutivo_YYYYMMDD.pdf`) usando la fecha **UTC**.
  3. No existe validación ni restricción `min`/`max` cuando `filters.date_from > filters.date_to`: el efecto sigue consultando al servidor con un rango imposible (devolviendo `0` silenciosamente) y los botones de exportación PDF/CSV permanecen habilitados.
- **Impacto real:** En México (`UTC-6`), después de las 18:00 hora local, las visitas del día saltan al día siguiente en el cálculo offline y los PDF/CSV se descargan con fecha de mañana. Si el supervisor invierte accidentalmente `Desde` y `Hasta`, cree que no hubo actividad en la empresa en vez de recibir una alerta inline.
- **Solución técnica concreta:**
  1. Reemplazar `(log.startedAt || '').slice(0, 10)` por `toLocalDateKey(log.startedAt)` (y excluir si `!dateKey` cuando hay filtro de fecha) y reemplazar `new Date().toISOString().slice(0, 10)` por `toLocalDateKey(new Date())`.
  2. Calcular `const isDateRangeInvalid = Boolean(filters.date_from && filters.date_to && filters.date_from > filters.date_to)`.
  3. Cuando `isDateRangeInvalid` sea `true`: bloquear la petición GET y las exportaciones PDF/CSV, aplicar `aria-invalid="true"` y borde `border-bad` en ambos inputs, y mostrar un mensaje inline claro (`"La fecha 'Desde' no puede ser posterior a 'Hasta'."`) con acción rápida para intercambiar o limpiar fechas; agregar además `max={filters.date_to || undefined}` en `Desde` y `min={filters.date_from || undefined}` en `Hasta`.

#### C-03 · Exportación PDF/CSV sin `extractBlobApiError`, sin `AbortController`, sin validación de `Blob`, sin bloqueo `useRef` contra doble clic y `ObjectURL` sin limpieza
- **Ubicación:** [api.ts:523-533](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts#L523-L533), [ExecutiveReportsPage.tsx:280-316](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L280-L316)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema), #3 (Control y libertad), #5 (Prevención de errores) y #9 (Ayudar a reconocer y recuperarse de errores) · **Eje 1 (Generación/exportación)**
- **Qué ocurre:**
  1. `downloadExecutiveReport` (`api.ts:523-533`) no acepta `signal?: AbortSignal` y no valida que el `Blob` recibido tenga `size > 0` ni tipo MIME coherente (`application/pdf` o `text/csv`), a diferencia del patrón ya corregido en `downloadServiceLogPdf` (`api.ts:476-493`).
  2. En `ExecutiveReportsPage.tsx:311`, los errores se procesan con `extractApiError(err, ...)` en lugar de `await extractBlobApiError(err, ...)`. Como Axios usa `responseType: 'blob'`, `error.response.data` es un `Blob`; `extractApiError` lo descarta (`api.ts:173`) y muestra siempre `"Error del servidor (HTTP 4xx/5xx)."` en vez del detalle JSON real.
  3. `handleExport` (`L280`) depende únicamente del estado React `exporting !== null` sin guard síncrono `useRef`: un doble toque rápido antes del re-render dispara dos generaciones simultáneas de WeasyPrint (timeout 60 s).
  4. No existe `AbortController` para cancelar una exportación pesada al desmontar o al permitir que el usuario la cancele; si cambia de pantalla durante una descarga lenta, el navegador puede disparar una descarga inesperada en otra ruta.
  5. `setTimeout(() => URL.revokeObjectURL(url), 10000)` (`L300`) no se registra para limpieza al desmontar (posible fuga de memoria/temporizador huérfano).
- **Impacto real:** Errores del servidor ilegibles, descargas duplicadas que saturan el backend o archivos corruptos guardados como `.pdf` con mensaje engañoso de éxito (`"descargado correctamente"`).
- **Solución técnica concreta:**
  1. Replicar en `downloadExecutiveReport(exportFormat, filters, signal)` el patrón de `downloadServiceLogPdf`: pasar `signal`, validar `data instanceof Blob && data.size > 0` y MIME (`pdf` para PDF; `csv` o `text/plain` para CSV, rechazando `text/html` / `application/json`).
  2. Proteger `handleExport` con `exportLockRef = useRef(false)` activado síncronamente antes del primer `await`, más `exportAbortRef = useRef<AbortController | null>(null)` abortado al desmontar (y exponer botón `"Cancelar"` si la exportación supera ~3 s o mientras está en curso).
  3. Usar `await extractBlobApiError(err, ...)` en el `catch` e ignorar abortos con `isAbortError(err)`.
  4. Administrar `URL.revokeObjectURL` con un registro de timers (`Set<number>`) que revoque URLs pendientes en el cleanup de desmontaje (mismo patrón de `useLogDetail`).

#### C-04 · Carga inicial y fallo de red exponen cifras falsas/parciales de `offlineFallbackReport` sin skeleton ni botón `"Reintentar"`
- **Ubicación:** [ExecutiveReportsPage.tsx:76-77](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L76-L77), [97-118](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L97-L118), [258](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L258), [390-409](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L390-L409)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #9 (Ayudar a reconocer, diagnosticar y recuperarse de errores) · **Eje 4 (Estados de carga y error)**
- **Qué ocurre:**
  1. La línea `258` define `const activeData = isOnline && report ? report : offlineFallbackReport;`. Al entrar online por primera vez (`report === null` y `loading === true`), **no se muestra ningún skeleton**: la vista pinta `0` (o la caché parcial de IndexedDB) y luego salta bruscamente al llegar el JSON remoto (CLS visual y flash engañoso).
  2. Si `fetchExecutiveReport` falla estando online (HTTP 500 o timeout) y `report === null`, la vista muestra un banner rojo descartable **sin botón `"Reintentar"`** y simultáneamente renderiza abajo los números de `offlineFallbackReport` **sin ninguna etiqueta que aclare que son cifras locales parciales** (que además pueden estar truncadas a 4 páginas).
  3. Al cambiar un filtro con datos previos ya cargados (`report !== null && loading === true`), los KPIs, gráficas y tablas permanecen visualmente idénticos sin estado atenuado ni barra de progreso contextual; en móvil, el spinner del botón `"Actualizar"` queda fuera del viewport mientras el usuario manipula los filtros.
- **Impacto real:** El supervisor puede leer o capturar cifras de la caché local creyendo que son el universo completo del servidor, o no saber si un cambio de filtro ya se aplicó o sigue cargando. Ante un fallo de red, no tiene un camino inmediato de recuperación junto al mensaje de error.
- **Solución técnica concreta:**
  1. Separar estados explícitos: `isInitialLoading` (`isOnline && !report && loading && !loadError`), `isRefreshing` (`isOnline && Boolean(report) && loading`), `hasBlockingError` (`isOnline && !report && Boolean(loadError)`), y `isOfflineMode` (`!isOnline`).
  2. Renderizar `ExecutiveReportsSkeleton` con la misma geometría de `.panels` + tarjetas + tablas (cero CLS) durante `isInitialLoading`.
  3. Durante `isRefreshing`, preservar `report` previo con una indicación sutil no intrusiva (`opacity-60 transition-opacity` + pill `"Actualizando métricas…"` en la barra de alcance) para evitar parpadeos.
  4. Ante error con `report === null`, renderizar un estado de error claro (`role="alert"`) con botón `"Reintentar"` y opción explícita `"Ver estimación con caché local"` (nunca mezclar silenciosamente); ante error con `report` previo, conservar el último reporte válido acompañado de banner de error `role="alert"` con `"Reintentar"` y marca de hora del dato mostrado.

#### C-05 · Reporte sin accionabilidad (cero drill-down) y sin trazabilidad de periodo, alcance ni frescura (`generated_at`)
- **Ubicación:** [ExecutiveReportsPage.tsx:323-337](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L323-L337), [412-498](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L412-L498), [632-799](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L632-L799), [backend/reports/views.py:195-196, 388](file:///home/david/workspace/python/bitacora-pwa/backend/reports/views.py#L388)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema), #6 (Reconocimiento antes que recuerdo) y #7 (Flexibilidad y eficiencia de uso) · **Eje 3 (Accionabilidad y trazabilidad)**
- **Qué ocurre:**
  1. **Sin trazabilidad de alcance y frescura:** Aunque el backend devuelve `generated_at` y `filters`, la interfaz nunca muestra la fecha/hora de generación del reporte, ni una barra legible del periodo y alcance aplicado (ej. `"01 dic – 09 dic 2026 · Todos los técnicos · Cliente: Acme"`), ni chips removibles de filtros activos. Tampoco advierte que el anexo detallado del PDF se limita a las últimas 200 bitácoras (`backend/reports/views.py:388`) cuando `total_logs > 200`.
  2. **Cero accionabilidad en resultados:** Ningún elemento permite profundizar:
     - Hacer clic en un técnico (`Desglose por Técnico`) o cliente (`Desglose por Cliente`) no filtra el reporte ni abre las bitácoras correspondientes en `/`.
     - Hacer clic en una tarjeta de `Tipo de Servicio` no aplica el filtro `service_type`.
     - Hacer clic en los KPIs (`Cerradas / Firmadas`, `Abiertas / En proceso`) no filtra el reporte ni navega a los registros abiertos.
     - Hacer clic en el KPI `Pendientes de sync` no abre `openSyncDrawer()` (disponible en `useSync()`).
- **Impacto real:** Cuando el supervisor detecta un técnico con 6 bitácoras abiertas o un cliente con baja tasa de cierre, debe recordar manualmente el nombre, salir a `/`, volver a filtrar desde cero y buscar las bitácoras. Al compartir una captura de pantalla del tablero, nadie puede verificar qué periodo o qué tan reciente es el corte mostrado.
- **Solución técnica concreta:**
  1. Añadir una **banda de contexto/alcance** debajo de los filtros (o en el header del reporte) que muestre: periodo exacto en español, chips descartables por cada filtro activo, fuente (`Servidor` vs `Caché local offline`) y hora de corte (`Actualizado: 09 dic 2026, 01:43`). Si `total_logs > 200`, mostrar nota informativa junto al botón PDF (`"El PDF incluye resumen completo y detalle de hasta 200 bitácoras; usa CSV para el listado íntegro."`).
  2. Convertir filas de **Técnico**, filas de **Cliente** y tarjetas de **Tipo de Servicio** en controles accionables: clic principal filtra/alterna el reporte en sitio (con estado visual activo) + acción explícita `"Ver bitácoras"` (`<Link>` hacia `/?client=...&technician=...&dateFrom=...&dateTo=...&serviceType=...`).
  3. Extender `useDashboardData.ts` (`DashboardPage`) para inicializar sus filtros desde `useSearchParams()` cuando llegue desde `/reports`, cerrando el ciclo de trazabilidad extremo a extremo.
  4. Hacer accionable el bloque de cola local invocando `openSyncDrawer()`.

---

### Alto

#### A-01 · Los 6 campos de filtro rompen el estándar `16px` anti-zoom iOS por precedencia CSS
- **Ubicación:** [ExecutiveReportsPage.tsx:528](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L528), [541](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L541), [553](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L553), [572](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L572), [594](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L594), [618](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L618), [index.css:195-199](file:///home/david/workspace/python/bitacora-pwa/frontend/src/index.css#L195-L199), [design.md:35](file:///home/david/workspace/python/bitacora-pwa/design.md#L35)
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) · **Eje 2 (Móvil `360px`–`430px` y sistema de diseño)**
- **Qué ocurre:** `index.css:196-199` declara `.field-input { min-height: 44px; font-size: 1rem; }` dentro de `@layer components` para `< 640px`. Sin embargo, los 6 inputs/selects de filtros (`Desde`, `Hasta`, `Técnico`, `Cliente`, `Estado`, `Tipo de servicio`) añaden la utilidad `text-xs` (`12px`) en `@layer utilities`, que siempre vence a `@layer components`.
- **Impacto real:** En iOS Safari (`360px`–`430px`), tocar cualquiera de los 6 filtros provoca auto-zoom forzado de la página, descolocando el layout y obligando al usuario a hacer pinch-out manual tras cada selección.
- **Solución técnica concreta:** Sustituir `text-xs` por `text-base sm:text-xs` (o eliminar `text-xs` y delegar en `.field-input` con `sm:text-xs` solo desde `640px`) en los 6 controles de filtro.

#### A-02 · Tablas de Técnico y Cliente sin adaptación móvil en `360px`–`430px`
- **Ubicación:** [ExecutiveReportsPage.tsx:694-734](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L694-L734), [755-796](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L755-L796)
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #8 (Diseño estético y minimalista) · **Eje 2 (Responsividad y legibilidad)**
- **Qué ocurre:** Ambas tablas de 5 columnas (`Nombre`, `Visitas`, `Cerradas`, `Abiertas`, `Última actividad/visita` con `whitespace-nowrap`) solo se envuelven en `<div className="overflow-x-auto">` sin versión móvil en tarjetas (`md:hidden`) ni indicación de desplazamiento horizontal.
- **Impacto real:** En `360px`–`430px`, el ancho real de la tabla supera los `500px`, empujando `Abiertas` y `Última actividad` fuera de pantalla sin ninguna señal visual de que hay más columnas a la derecha. Además, si un nombre de cliente es largo, comprime aún más las columnas numéricas.
- **Solución técnica concreta:** Implementar presentación responsiva dual:
  - En `< md`: lista apilada de tarjetas compactas (`divide-y divide-rule`) mostrando nombre + tasa/estado en cabecera, bloque tabular 3-columnas (`Total / Cerradas / Abiertas`), última actividad y botones táctiles (`≥ 44px`) de filtrar / ver bitácoras.
  - En `≥ md`: mantener la tabla hairline con `truncate max-w-[220px]` en nombres largos y `overflow-x-auto` como respaldo en tablets.

#### A-03 · Estado vacío indiferenciado (vacío real vs vacío por filtros), sin `"Limpiar filtros"` inline y exportación permitida sin datos
- **Ubicación:** [ExecutiveReportsPage.tsx:350-377](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L350-L377), [644-672](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L644-L672), [689-692](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L689-L692), [750-753](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L750-L753)
- **Heurística / Eje:** Heurística #3 (Control y libertad), #5 (Prevención de errores) y #9 (Reconocimiento y recuperación) · **Eje 4 (Estados vacíos) y Eje 1**
- **Qué ocurre:**
  1. Cuando `total_logs === 0`, las tablas muestran `"Sin visitas registradas para los filtros seleccionados."` incluso cuando **no hay ningún filtro activo** (`!hasActiveFilters`).
  2. Cuando sí hay filtros activos que dejan `0` resultados, no se muestra un estado vacío unificado con botón `"Limpiar filtros"` (y las 4 tarjetas de tipo de servicio siguen renderizando `0 (0%)` ocupando espacio vertical).
  3. Los botones `"Exportar CSV"` y `"Descargar PDF"` permanecen activos cuando `total_logs === 0` o `isDateRangeInvalid`, permitiendo generar archivos vacíos innecesariamente.
- **Impacto real:** Desorienta al administrador en organizaciones nuevas (haciéndole buscar filtros inexistentes), exige desplazarse hacia arriba para limpiar filtros en móvil y permite exportar reportes vacíos por descuido.
- **Solución técnica concreta:**
  1. Diferenciar explícitamente:
     - **Vacío real (`total_logs === 0 && !hasActiveFilters`):** Panel vacío unificado explicando que aún no existen bitácoras registradas en la organización, con CTA hacia `/new` o `/assignments`.
     - **Vacío por filtros (`total_logs === 0 && hasActiveFilters`):** Panel vacío indicando los criterios activos + botón primario/secundario `"Limpiar filtros"` (`min-h-[44px]`).
  2. Deshabilitar `"Exportar CSV"` y `"Descargar PDF"` cuando `isDateRangeInvalid` o `activeData.summary.total_logs === 0` (con mensaje explicativo en `title` y nota breve si no hay registros).

#### A-04 · Selector de Técnico inutilizable sin conexión y errores silenciados en su carga
- **Ubicación:** [ExecutiveReportsPage.tsx:66](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L66), [82-95](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L82-L95), [549-561](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L549-L561)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #5 (Prevención de errores) · **Eje 1 (Filtros) y Eje 4**
- **Qué ocurre:** El listado `technicians` únicamente se consulta online vía `fetchOrganizationTechnicians()` en `useState` volátil y silencia cualquier error en `.catch(() => {})`. Offline (o si la API de técnicos falla), el `<select id="rep-technician">` solo ofrece `"Todos los técnicos"`, pese a que `localLogs` en IndexedDB contiene `technicianId` y `technicianName` que `offlineFallbackReport` ya utiliza (`L126, L167-172`).
- **Impacto real:** Un supervisor sin conexión en campo no puede filtrar el reporte offline por técnico, y si un técnico ya estaba seleccionado al perder red o al fallar la consulta, el `<select>` pierde la opción seleccionada y engaña visualmente mostrando `"Todos los técnicos"` mientras `filters.technician` sigue filtrando los datos.
- **Solución técnica concreta:** Construir `technicianOptions` combinando `technicians` (remotos) con los técnicos únicos derivados de `localLogs` (fallback offline) y de `report.by_technician`, garantizando además que si `filters.technician` está activo nunca quede huérfano. Exponer estado de fallo discreto si `fetchOrganizationTechnicians` falla online (con reintento junto a `loadReport`).

#### A-05 · Monolito `ExecutiveReportsPage.tsx` (802 líneas / ~30 KB) con recálculo offline innecesario estando online
- **Ubicación:** [ExecutiveReportsPage.tsx:59-802](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L59-L802) (especialmente agregación en [L121-256](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L121-L256))
- **Heurística / Eje:** Heurística #8 (Diseño estético y minimalista — arquitectura mantenible y fluidez de UI) · **Eje 2 (Modularización)**
- **Qué ocurre:** Un solo archivo mezcla estado de red, motor de agregación offline de 136 líneas, gestión de descargas `Blob`, cabecera, KPIs, 6 filtros, tarjetas de tipo de servicio y 2 tablas. Además, `offlineFallbackReport` (`useMemo`, `L121-256`) recorre `localLogs` y `localClients` en **cada cambio de filtro incluso estando online con `report` cargado**, desperdiciando CPU en el hilo principal.
- **Impacto real:** Ralentiza cambios en filtros y dificulta mantener consistencia con `DashboardPage` (`features/dashboard/*`) y `LogDetailPage` (`hooks/useLogDetail*` + `components/log-detail/*`), favoreciendo regresiones en cada iteración.
- **Solución técnica concreta:** Modularizar siguiendo la convención existente en `frontend/src/features/reports/`:
  - `useExecutiveReport.ts` (fetch con `AbortController`, sincronización URL, validación de fechas, carga de técnicos, cálculo offline **solo cuando `!isOnline` o modo fallback explícito**).
  - `useExecutiveExport.ts` (descarga PDF/CSV con `useRef` guard, `AbortController`, validación `Blob`, `extractBlobApiError` y limpieza de `ObjectURL`).
  - `offlineReportAggregator.ts` (función pura testeable con `toLocalDateKey`).
  - Subcomponentes: `ReportsHeader.tsx`, `ReportsFiltersBar.tsx`, `ReportsScopeSummary.tsx`, `ReportsKpiStrip.tsx`, `ServiceTypeBreakdown.tsx`, `StatusBreakdownBar.tsx`, `TechnicianBreakdownSection.tsx`, `ClientBreakdownSection.tsx`, `ReportsSkeleton.tsx`, `ReportsEmptyOrErrorState.tsx`.

---

### Medio

#### M-01 · Recorte tipográfico de los 5 encabezados (`h1` `20ch` y `h2` `30ch`) por omisión de `max-w-none`
- **Ubicación:** [ExecutiveReportsPage.tsx:326](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L326), [503](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L503), [634](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L634), [680](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L680), [741](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L741), [base.css:9](file:///home/david/workspace/python/bitacora-pwa/frontend/src/base.css#L9)
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #8 (Diseño estético y minimalista) · **Eje 2 (Tipografía)**
- **Qué ocurre:** `base.css:9` fija `h1 { max-width: 20ch; }` y `h2 { max-width: 30ch; }`. Ninguno de los 5 encabezados en `ExecutiveReportsPage.tsx` añade `max-w-none` (a diferencia de `Layout.tsx:492` y `DashboardPage`). Títulos como `"Desglose por Tipo de Servicio"` (29 caracteres + ícono + `gap-2`) se rompen en 2 líneas de forma artificial incluso con amplio espacio libre en escritorio.
- **Impacto real:** Quiebres de línea injustificados en cabeceras de tarjeta y desalineación visual respecto al resto de la PWA.
- **Solución técnica concreta:** Añadir `max-w-none` a `h1` (`L326`) y a los cuatro `h2` (`L503, L634, L680, L741`).

#### M-02 · Targets táctiles `< 44px` en móvil y jerarquía rota de botones de acción en `360px`
- **Ubicación:** [ExecutiveReportsPage.tsx:339-377](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L339-L377), [400-407](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L400-L407), [508-514](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L508-L514), [design.md:33-34](file:///home/david/workspace/python/bitacora-pwa/design.md#L33-L34)
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #8 (Diseño estético y minimalista) · **Eje 2 (Ergonomía táctil móvil)**
- **Qué ocurre:**
  1. El botón cerrar aviso (`L400-407`) usa `p-1` con ícono `h-3.5 w-3.5` (~`22×22px`).
  2. El botón `"Limpiar filtros"` (`L508-514`) es un texto `text-xs` sin padding ni `min-h-[44px]` (~`16px` de alto).
  3. En `360px`, los 3 botones del header (`Actualizar`, `Exportar CSV`, `Descargar PDF`) en `flex-wrap` dejan al CTA primario `"Descargar PDF"` huérfano en una segunda fila angosta a la izquierda.
- **Impacto real:** Errores de toque frecuentes en pantallas pequeñas y pérdida de prominencia de la acción principal (`Descargar PDF`).
- **Solución técnica concreta:**
  1. Aplicar `flex h-11 w-11 items-center justify-center sm:h-8 sm:w-8` al botón cerrar aviso y `min-h-[44px] px-2.5 sm:min-h-[32px]` a `"Limpiar filtros"`.
  2. En móvil (`< sm`), organizar los botones de cabecera en un grid ergonómico: `"Descargar PDF"` a ancho completo (`col-span-2`) y `"Exportar CSV"` + `"Actualizar"` en par (`grid-cols-2`), manteniendo fila horizontal compacta en `sm+`.

#### M-03 · Sin presets rápidos de periodo ni persistencia de filtros en URL (`useSearchParams`)
- **Ubicación:** [ExecutiveReportsPage.tsx:67-74](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L67-L74), [518-544](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L518-L544)
- **Heurística / Eje:** Heurística #6 (Reconocimiento antes que recuerdo) y #7 (Flexibilidad y eficiencia de uso) · **Eje 1 y Eje 3**
- **Qué ocurre:** El supervisor carece de accesos directos para los cortes recurrentes (*Hoy*, *Últimos 7 días*, *Este mes*, *Mes anterior*, *Todo*), y los filtros viven únicamente en `useState`: recargar la PWA o compartir la URL pierde toda la configuración del reporte.
- **Impacto real:** Fricción repetitiva en cierres semanales y mensuales (especialmente en móvil con selectores de fecha nativos) e imposibilidad de abrir un enlace compartido a un corte específico.
- **Solución técnica concreta:**
  1. Agregar una fila de chips rápidos (`min-h-[44px] sm:min-h-[32px]`) calculados con `toLocalDateKey`: `Hoy`, `7 días`, `Este mes`, `Mes anterior`, `Todo`, resaltando el preset activo cuando coincida con `date_from`/`date_to`.
  2. Sincronizar `filters` con `useSearchParams` (`date_from`, `date_to`, `technician`, `client`, `status`, `service_type`) usando `replace: true` para no ensuciar el historial.

#### M-04 · Datos útiles del backend descartados (`by_status`, `signed_count`/`closed_count`), KPI duplicado y mezcla de KPI local sin contexto
- **Ubicación:** [ExecutiveReportsPage.tsx:416-498](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L416-L498), [types/index.ts:138-202](file:///home/david/workspace/python/bitacora-pwa/frontend/src/types/index.ts#L138-L202)
- **Heurística / Eje:** Heurística #2 (Relación con el mundo real), #4 (Consistencia) y #8 (Minimalismo) · **Eje 2 y Eje 3**
- **Qué ocurre:**
  1. `Tasa de cierre` se repite idéntica en KPI 1 (`L423-426`) y en KPI 2 (`L456-459`), mientras se ocultan `signed_count` vs `closed_count` y el arreglo completo `by_status` (4 estados con porcentajes) que el servidor ya calcula y entrega.
  2. KPI 4 (`Pendientes de sync`, `L477-497`) muestra `pendingCount` de la cola **local de este dispositivo** (que además mezcla asignaciones y bitácoras y no cambia con los filtros del reporte) al mismo nivel visual que métricas globales de la organización, sin aclarar su alcance ni abrir el cajón de sincronización.
- **Impacto real:** Desperdicio de espacio ejecutivo de alto valor y posible confusión al creer que `"Pendientes de sync"` representa bitácoras de todos los técnicos en la empresa.
- **Solución técnica concreta:**
  1. En KPI 2 (`Cerradas / Firmadas`), reemplazar la repetición de `"Tasa de cierre"` por el desglose real: `X firmadas · Y cerradas` (`signed_count` / `closed_count`).
  2. Mostrar un bloque compacto de **Distribución por Estado** (`by_status`, barra segmentada + chips clicables que filtran por `status`) aprovechando los datos que ya llegan en el JSON.
  3. Reemplazar el 4.º KPI por **Cobertura de clientes** (`clients_served_count` de `active_clients_count` clientes activos, dato ya provisto por el backend) o etiquetar claramente el estado local como *"Cola de este dispositivo"* enlazado a `openSyncDrawer()`, solo destacado cuando `pendingCount > 0 || errorCount > 0`.

#### M-05 · Estado offline incompleto: truncamiento de caché oculto y código muerto en botones de exportación deshabilitados
- **Ubicación:** [ExecutiveReportsPage.tsx:281-287](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L281-L287), [353](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L353), [367](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L367), [380-388](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L380-L388), [useSyncQueue.ts:26, 54-55](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L54-L55)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #9 (Ayudar a diagnosticar errores) · **Eje 1 y Eje 4**
- **Qué ocurre:**
  1. `useSync()` ya expone `isLogsCacheTruncated` y `totalRemoteLogsCount` (cuando hay más de 4 páginas en el servidor), pero `ExecutiveReportsPage.tsx` no los consume: en modo offline, el aviso dice *"métricas calculadas desde la caché local"* sin advertir si la caché solo contiene una fracción reciente del historial.
  2. La guarda `if (!isOnline) { setFeedback(...); return; }` en `handleExport` (`L281-287`) es **código muerto**, porque ambos botones tienen `disabled={!isOnline}` sin `title` ni texto de ayuda junto al grupo de exportación.
- **Impacto real:** El supervisor offline puede asumir que las sumas locales cubren todo el trimestre cuando en realidad están truncadas a las últimas 4 páginas, y al ver botones apagados en móvil no tiene una pista inmediata junto al control.
- **Solución técnica concreta:** Mostrar en el banner offline el alcance real de la caché (`"Estimación basada en X de Y bitácoras sincronizadas en este dispositivo"` cuando `isLogsCacheTruncated` sea `true`) y agregar `title="Disponible solo con conexión a internet"` / nota compacta bajo los botones de exportación cuando `!isOnline`.

#### M-06 · Desorientación de navegación móvil en `/reports` dentro de `Layout.tsx`
- **Ubicación:** [Layout.tsx:286-314](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L286-L314), [348-358](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L348-L358), [386-466](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L386-L466)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #6 (Reconocimiento antes que recuerdo) · **Eje 2 y Eje 3**
- **Qué ocurre:** En `< lg`, la barra inferior de Admin tiene 5 pestañas (`Tablero`, `Agenda`, `Nueva`, `Usuarios`, `Clientes`) y `/reports` vive únicamente dentro del menú del avatar (`L348-358`). Ese enlace usa `<Link>` en lugar de `<NavLink>` (no indica estado activo) y en la cabecera móvil el título `pageTitle` (`"Reportes Ejecutivos"`) está oculto (`hidden lg:flex`, `L300`).
- **Impacto real:** En móvil, el acceso a Reportes es poco descubrible (oculto tras iniciales de perfil) y una vez dentro ningún elemento de la navegación confirma la ubicación actual.
- **Solución técnica concreta:** Cambiar el elemento de `/reports` en el menú de perfil a `<NavLink>` con estilo activo visible (`bg-paper-3 text-accent` + `aria-current="page"`) y mostrar un indicador sutil en el botón de menú cuando la ruta activa sea `/reports` (sin saturar la barra inferior de 5 elementos).

---

### Bajo

#### B-01 · Jerga técnica, pluralización robótica, vocabulario inconsistente y badge `"Admin"` redundante
- **Ubicación:** [ExecutiveReportsPage.tsx:329-331](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L329-L331), [384](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L384), [440](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L440), [446](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L446), [472](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L472), [492](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L492), [639](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L639)
- **Heurística / Eje:** Heurística #2 (Relación entre el sistema y el mundo real), #4 (Consistencia) y #8 (Minimalismo) · **Eje 2**
- **Qué ocurre:** Se expone jerga interna (`"IndexedDB"`, `"sinc."`), pluralizaciones mecánicas (`"cliente(s)"`, `"técnico(s)"`), mezcla de términos (`"bitácoras"` en KPI 1 vs `"visitas"` en desgloses) y una insignia `"Admin"` junto al `h1` que duplica el badge `"Administrador"` ya visible en la barra superior fija de escritorio (`Layout.tsx:304-312`).
- **Impacto real:** Reduce la claridad ejecutiva para supervisores no técnicos y añade ruido visual innecesario.
- **Solución técnica concreta:** Sustituir `"IndexedDB"` por `"memoria local del dispositivo"`, `"sinc."` por `"sincronizadas"`, pluralizar dinámicamente (`1 cliente` / `N clientes`), unificar el término principal en `"bitácoras"` y ocultar o retirar el badge redundante `"Admin"` en `lg+`.

#### B-02 · Inconsistencias de semántica de color y accesibilidad en gráficas, tablas y alertas
- **Ubicación:** [ExecutiveReportsPage.tsx:39](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L39), [392](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L392), [429-434](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L429-L434), [464](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L464), [653-660](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L653-L660), [695-704](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L695-L704), [756-765](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L756-L765)
- **Heurística / Eje:** Heurística #2, #4 y #9 · **Eje 2 (Temas y accesibilidad)** *(los detalles de a11y profunda quedan diferidos a una auditoría específica de accesibilidad)*
- **Qué ocurre:**
  1. `SERVICE_BAR_COLORS.CORRECTIVE` usa `bg-bad` (rojo reservado a error/peligro en `tokens.css`), mientras KPI 3 `"Abiertas / En proceso"` usa `text-ink` pero las tablas usan `text-accent` para la misma métrica.
  2. El banner de `feedback` usa siempre `role="status"` incluso cuando `feedback.type === 'err'` (debería ser `role="alert"`).
  3. Las barras de progreso carecen de `role="progressbar"` / `aria-valuenow` (y la de `L658` no acota `percentage` entre `0` y `100`); las tablas carecen de `scope="col"` y `caption`.
- **Impacto real:** Semántica de color inconsistente entre secciones y menor soporte para lectores de pantalla.
- **Solución técnica concreta:** Usar `text-accent` de forma consistente para abiertas/pendientes (cuando `> 0`), diferenciar `role={feedback.type === 'err' ? 'alert' : 'status'}`, acotar barras con `Math.min(100, Math.max(0, pct))` + atributos ARIA de `progressbar`, añadir `<th scope="col">` + `<caption className="visually-hidden">` y evaluar una paleta categórica sobria (ej. `bg-accent` para correctivo / `bg-ink-2` para levantamiento) para no mezclar mantenimiento correctivo con errores críticos del sistema.

#### B-03 · Sin ordenamiento/búsqueda en tablas largas y brecha de alcance en envío por correo
- **Ubicación:** [ExecutiveReportsPage.tsx:678-799](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ExecutiveReportsPage.tsx#L678-L799), [backend/reports/views.py:280-403](file:///home/david/workspace/python/bitacora-pwa/backend/reports/views.py#L280-L403)
- **Heurística / Eje:** Heurística #7 (Flexibilidad y eficiencia de uso) · **Eje 3 y Eje 1**
- **Qué ocurre:**
  1. Las tablas de Técnico y Cliente tienen orden fijo por `total_logs` descendente; si la organización supera 20–30 clientes, no es posible ordenar por *más abiertas*, *menor tasa de cierre* ni *última actividad*, ni filtrar localmente la tabla.
  2. **Nota sobre envío por correo:** En el código actual (`api.ts:495`, `backend/reports/views.py:260-278`), el envío de correo existe únicamente para actas individuales (`POST /reports/service-logs/:id/notify/`), **no para el reporte ejecutivo consolidado**. Si el producto requiere enviar reportes ejecutivos por correo, requerirá un nuevo endpoint backend + modal con guard `useRef` y validación de correo.
- **Impacto real:** Baja eficiencia cuando crece la cartera de clientes para identificar rápidamente cuentas rezagadas.
- **Solución técnica concreta:** Añadir selector compacto de ordenamiento en cada tabla (`Más bitácoras`, `Más abiertas`, `Última actividad`, y `Menor tasa de cierre` en Técnicos) y búsqueda local opcional cuando la tabla supere 8 filas. Documentar el envío por correo del reporte ejecutivo como mejora opcional de producto fuera del refactor puramente frontend.

---

## 3. Plan de Refactorización por Fases

### Fase 1 · Estabilidad API/PDF, `AbortController`, fechas locales y manejo veraz de errores
**Objetivo:** Corregir los hallazgos **Críticos C-01, C-02, C-03** y la base de **A-04 / M-05** sin alterar todavía la estructura visual general.

1. **Capa API ([api.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts)):**
   - Agregar `signal?: AbortSignal` a `fetchExecutiveReport` y `downloadExecutiveReport`.
   - Validar el `Blob` en `downloadExecutiveReport` (`size > 0` y Content-Type válido para PDF/CSV, rechazando HTML/JSON).
2. **Fechas locales y validación de rangos:**
   - Reemplazar cortes UTC en filtro offline y nombre de archivo descargado por `toLocalDateKey` ([dateLocal.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/utils/dateLocal.ts)).
   - Validar `date_from > date_to` (`isDateRangeInvalid`), agregar `min`/`max` cruzados, mostrar alerta inline y bloquear consultas/exportaciones inválidas.
3. **Ciclo de vida de red y exportación:**
   - Implementar `AbortController` en carga del reporte, catálogo de técnicos y exportaciones PDF/CSV (cancelación al cambiar filtros o desmontar).
   - Usar `extractBlobApiError` para errores de descarga, candado síncrono `useRef` contra doble clic, registro y limpieza de timers `URL.revokeObjectURL` al desmontar, y deshabilitar exportación con `0` resultados o rango inválido.
4. **Resiliencia de catálogo de técnicos y alerta de caché truncada:**
   - Combinar técnicos remotos con técnicos derivados de `localLogs` para soporte offline sin opciones huérfanas.
   - Conectar `isLogsCacheTruncated` y `totalRemoteLogsCount` desde `useSync()` al aviso offline.

**Criterio de verificación Fase 1:** Typecheck + build limpios; pruebas unitarias de `offlineReportAggregator` con horarios `UTC-6` (>18:00 local), validación `date_from > date_to`, cancelación de peticiones concurrentes y extracción de error `Blob`.

---

### Fase 2 · Modularización, filtros ágiles, accionabilidad y visualización de datos
**Objetivo:** Resolver **C-05, A-05, M-03, M-04, B-03** alineando `/reports` con la arquitectura modular de `features/dashboard/`.

1. **Modularización (`frontend/src/features/reports/`):**
   - Dividir `ExecutiveReportsPage.tsx` (meta: `< 180` líneas como orquestador) en `useExecutiveReport.ts`, `useExecutiveExport.ts`, `offlineReportAggregator.ts` (ejecutado perezosamente solo cuando sea necesario) y subcomponentes de UI.
2. **Filtros eficientes y trazabilidad:**
   - Añadir presets rápidos de periodo (`Hoy`, `7 días`, `Este mes`, `Mes anterior`, `Todo`) calculados en zona local.
   - Sincronizar filtros con `useSearchParams` (`replace: true`) para preservar estado al recargar y permitir enlaces compartibles.
   - Incorporar banda de **Alcance y frescura**: periodo legible, chips descartables de filtros activos, hora de corte (`generated_at`), fuente (`Servidor` / `Caché local`) y nota de límite de 200 registros del anexo PDF cuando `total_logs > 200`.
3. **Visualización completa y accionabilidad (drill-down):**
   - Eliminar duplicidad de `"Tasa de cierre"` mostrando `signed_count` / `closed_count`, renderizar la distribución por estado (`by_status`) y mostrar cobertura de clientes (`clients_served_count / active_clients_count`) + enlace directo a `openSyncDrawer()` si hay cola local.
   - Hacer clicables tarjetas de servicio y filas de Técnico/Cliente (filtro rápido en sitio + acción `"Ver bitácoras"` hacia `/?...`) y leer esos query params en [useDashboardData.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/dashboard/useDashboardData.ts).
   - Añadir ordenamiento compacto en las tablas de Técnico y Cliente.

---

### Fase 3 · Skeletons, estados vacíos/error, temas y pulido táctil móvil (`360px`–`430px`)
**Objetivo:** Cerrar **C-04, A-01, A-02, A-03, M-01, M-02, M-06, B-01, B-02** y validar la experiencia en móvil y ambos temas.

1. **Estados de carga, vacío y error sin ambigüedad:**
   - Implementar `ReportsSkeleton.tsx` (cero CLS) para carga inicial online y estado de refresco no destructivo (`opacity-60` + indicador `"Actualizando…"` preservando datos previos).
   - Implementar `ReportsEmptyOrErrorState.tsx` distinguiendo: **error de red/servidor** (`role="alert"` + `"Reintentar"` + opción explícita de estimación offline), **vacío real** (sin filtros) y **vacío por filtros** (con botón `"Limpiar filtros"`).
2. **Ergonomía móvil (`360px`–`430px`) y sistema de diseño:**
   - Corregir los 6 filtros a `text-base sm:text-xs` (`16px` anti-zoom iOS).
   - Añadir `max-w-none` en `h1` y todos los `h2`.
   - Elevar todos los targets táctiles a `≥ 44px` (`Cerrar aviso`, `Limpiar filtros`, presets, acciones de fila) y reorganizar los botones del header en móvil (`Descargar PDF` prominente).
   - Implementar vista de tarjetas responsivas (`md:hidden`) para **Desglose por Técnico** y **Desglose por Cliente** manteniendo tablas ordenables en `md+`.
   - Actualizar el acceso a `/reports` en [Layout.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx) a `<NavLink>` con indicador activo.
3. **Pulido de copy, temas y semántica:**
   - Eliminar jerga técnica (`IndexedDB`, `sinc.`, `cliente(s)`), unificar terminología (`bitácoras`), ajustar colores semánticos (`text-accent` consistente para abiertas, color no-error para `Correctivo`) y añadir `role="alert"` / `role="progressbar"` / `scope="col"`.
   - Verificar contraste y ausencia de overflow horizontal en `360px`, `430px` y `1280px` en tema claro (`paper`) y oscuro (`graphite`).
