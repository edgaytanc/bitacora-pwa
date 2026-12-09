# Auditoría UX/UI Heurística — Detalle de Bitácora y Generación de PDF

**Fecha:** 2026-12-09  
**Alcance:** Vista `/logs/:id` (`LogDetailPage.tsx`), badges de estado (`StatusBadges.tsx`), firma diferida (`SignaturePad.tsx`), layout y tokens (`design.md`, `tokens.css`, `index.css`, `base.css`, `Layout.tsx`), capa Offline-First (`useSyncQueue.ts`, `indexedDb.ts`) y capa API/PDF (`api.ts`).  
**Contexto operativo:** PWA Offline-First usada en campo por técnicos (`360px`–`430px`, red intermitente, firma del cliente en sitio) y en escritorio por supervisores/administradores para auditar evidencias, cerrar folios y descargar o enviar el Acta PDF oficial.  
**Marco de evaluación:** 10 Heurísticas de Usabilidad de Jakob Nielsen + 4 ejes críticos del módulo de Detalle de Bitácora y PDF.  
**Estado:** Solo lectura (auditoría diagnóstica previa a aprobación de Fase 1).

---

## 1. Resumen Ejecutivo

### Diagnóstico general

El módulo de Detalle de Bitácora presenta una base visual alineada con el sistema `Console` (`tokens.css` OKLCH, paneles hairline `.panels`, fuente tabular `.measured` en la mayoría de fechas/correlativos y superficie invariante `bg-signature-canvas` para la firma). Además, ya integra escritura local en IndexedDB para edición/firma/cierre diferido y descarga autenticada del PDF mediante `Blob`.

Sin embargo, el análisis del código real (`LogDetailPage.tsx` alcanza **1,115 líneas / 41.3 KB**) expone **fallas críticas de confiabilidad operativa, seguridad de acciones y visualización** que impactan directamente a técnicos y supervisores:

1. **Pérdida de control y falsos estados de éxito:** El cierre irreversible de bitácora (`CLOSED`) ocurre en un solo toque **sin confirmación**; `syncSingleLog()` retorna sin sincronizar si ya hay una cola activa pero la vista muestra un banner verde de *"sincronizada correctamente"*; y los errores HTTP del endpoint PDF (`responseType: 'blob'`) pierden su mensaje real en `extractApiError()`.
2. **Inestabilidad Offline-First y fugas de memoria:** `useLiveQuery` dispara peticiones `GET` prematuras sin `AbortController`, `.catch(() => {})` impide distinguir entre carga, 404, sin permisos, solo-offline y error de red (sin botón `Reintentar`), y crear `URL.createObjectURL` dentro de `useMemo` genera fugas de memoria y rompe la imagen abierta en el lightbox cuando la sincronización actualiza `servicePhotos`.
3. **Obstáculos severos de UI en evidencias y estado:** El modal lightbox usa `z-50`, quedando **cubierto por el header (`z-sticky: 200`) y el navbar/sidebar (`z-sticky-nav: 300`)**; `LogStatusBadge` oculta el estado real de negocio (`DRAFT`/`SIGNED`/`CLOSED`) cada vez que la bitácora está `PENDING`/`ERROR`; y en móvil (`360px`–`430px`) las acciones deshabilitadas (PDF/Correo) no explican por qué están bloqueadas porque dependen de `title`.

### Puntaje por eje crítico (escala 1–10)

| Eje crítico de evaluación | Puntaje | Estado | Principal cuello de botella |
| :--- | :---: | :---: | :--- |
| **1. Escaneabilidad del reporte técnico, evidencias y firma (`360px`–`430px` y escritorio)** | **6.0 / 10** | Mejorable | `LogStatusBadge` mezcla estado de negocio vs sync (y oculta `DRAFT`), lightbox tapado por `z-sticky`/`z-sticky-nav`, captions truncados sin prev/next, checklist no marcado con `line-through` y metadatos repetidos 2–3 veces. |
| **2. Acciones críticas (PDF, firma diferida, sincronización manual y control de estado)** | **4.5 / 10** | Crítico | Cierre `CLOSED` irreversible sin confirmación, falso éxito en `syncSingleLog`, errores PDF perdidos por `Blob`, botones bloqueados sin explicación táctil, envío ciego de correo y validación de firma fuera del viewport. |
| **3. Jerarquía visual, consistencia con `design.md`/`tokens.css` y modularización** | **5.5 / 10** | Mejorable | Archivo monolítico de 1,115 líneas (~41.3 KB) con lógica duplicada, violación de escala `z-index` (`z-50` vs `z-modal`), múltiples targets `< 44px` (`22px`–`40px`) en móvil y `base.css` recortando `h1`/`h2` a `20ch`/`30ch`. |
| **4. Estados de carga, vacíos, errores y estabilidad Offline-First** | **4.5 / 10** | Crítico | Sin `AbortController`, `.catch(() => {})` sin diferenciar 404/red/offline ni botón `Reintentar`, `URL.createObjectURL` en `useMemo` (fugas + lightbox roto), flash de "No encontrada" y estado residual entre rutas `:id`. |
| **Promedio global** | **5.1 / 10** | **Requiere Fase 1 antes de despliegue** | Priorizar confirmación de cierre, precisión de estado sync/PDF, manejo de errores/AbortController y memoria de ObjectURLs. |

### Top 3 prioridades inmediatas (Mayor frecuencia × impacto)

1. **Integridad de acciones críticas: confirmación obligatoria al cerrar (`CLOSED`), resultado veraz de `syncSingleLog()` y manejo real de errores/estado en PDF** (`LogDetailPage.tsx`, `useSyncQueue.ts`, `api.ts`) — Evita cierres irreversibles accidentales en móvil, elimina banners falsos de "sincronizada" y muestra errores reales y razones de bloqueo del Acta PDF.
2. **Estabilidad Offline-First: máquina de estados de carga/error (skeleton, offline, 404, red + `Reintentar`), `AbortController` y ciclo seguro de `ObjectURL`** (`LogDetailPage.tsx`, `api.ts`, `SignaturePad.tsx`) — Elimina fugas de memoria, peticiones fantasma, rotura del lightbox durante sincronización y falsos "Bitácora no encontrada".
3. **Separación de estado de negocio vs sincronización + reparación del Lightbox (`z-modal`, navegación, captions completos) y modularización** (`StatusBadges.tsx`, `LogDetailPage.tsx`) — Corrige la superposición visual del lightbox con header/navbar y hace legible de un vistazo si una bitácora está sin firma, firmada o cerrada con independencia de su estado de red.

### Qué funciona bien ✓

- **Superficie de firma invariante en claro y oscuro** (`LogDetailPage.tsx:1000`, `tokens.css:37-40, 82-85`): Renderizar la firma sobre `bg-signature-canvas` garantiza alto contraste (> 13:1) de los trazos oscuros incluso en modo oscuro *(Heurística #4: Consistencia y estándares)*.
- **Persistencia local antes de sincronizar en edición, firma y cierre** (`LogDetailPage.tsx:291-298, 335-345, 373-380`): Las mutaciones escriben primero en Dexie con `syncStatus: 'PENDING'` y delegan la subida, permitiendo operar sin señal *(Heurística #5: Prevención de errores)*.
- **Uso extendido de tipografía tabular `.measured`** (`LogDetailPage.tsx:466, 482, 490, 496, 503, 852, 875, 916, 1034-1067`): Correlativos, fechas, porcentajes de checklist, series y UUIDs usan `Atkinson Hyperlegible Mono` con `tabular-nums slashed-zero` *(Heurística #4 y #8)*.
- **Protección de datos locales pendientes durante el pull remoto** (`useSyncQueue.ts:244-247`): `pullRemoteLogs()` respeta registros con `syncStatus !== 'SYNCED'`, evitando que el servidor sobrescriba ediciones o firmas offline aún en cola *(Heurística #5)*.
- **Preservación de trazos al redimensionar en `SignaturePad`** (`SignaturePad.tsx:170-246`): `clearOnResize={false}` con `ResizeObserver` y reescalado DPR conserva el trazo al rotar el teléfono *(Heurística #5)*.

---

## 2. Hallazgos Priorizados por Severidad

> **Criterio de severidad (Nielsen: frecuencia × impacto × persistencia):**  
> **Crítico:** Bloquea la tarea, provoca cierre/error irreversible o reporta estados falsos al usuario.  
> **Alto:** Fricción frecuente o falla visual/funcional grave; el usuario puede recuperarse pero pierde tiempo o confianza.  
> **Medio:** Fricción moderada, inconsistencia con `design.md`/`tokens.css` o deuda estructural relevante.  
> **Bajo:** Mejora ergonómica o de eficiencia secundaria.

---

### Crítico

#### C-01 · "Cerrar bitácora" (`CLOSED`) ejecuta un bloqueo irreversible en un solo toque sin confirmación ni aviso de falta de firma
- **Ubicación:** `frontend/src/pages/LogDetailPage.tsx:266-270`, `367-398`, `688-700`
- **Heurística / Eje:** Heurística #5 (Prevención de errores) y #3 (Control y libertad del usuario) · **Eje 2 (Acciones críticas)**
- **Qué ocurre:** Al cambiar el estado a `'CLOSED'`, `canModifyLog` (`L268`) pasa permanentemente a `false`: el técnico pierde de inmediato la posibilidad de editar hallazgos o recabar la firma del cliente. Sin embargo, el botón `"Cerrar bitácora"` (`L688-700`) dispara `handleCloseLog()` directamente en `onClick` sin modal de confirmación, ubicado junto a `"Editar"` y `"Firmar"` en la misma barra `flex-wrap`. Tampoco advierte si la bitácora aún no tiene firma (`!signatureSrc`).
- **Impacto real (técnico / supervisor):** Un toque accidental con el pulgar en campo (`360px`–`430px`) sella definitivamente una bitácora incompleta o sin firma del cliente, obligando a intervención administrativa o a duplicar el reporte.
- **Solución técnica concreta:**
  1. Abrir un modal de confirmación (`CloseLogConfirmModal`, `z-modal`, cierre con `Escape` y backdrop) antes de ejecutar `handleCloseLog()`.
  2. Mostrar advertencia explícita (`role="alert"`) dentro del modal si `!signatureSrc` (*"Esta bitácora aún no cuenta con firma del cliente. Al cerrarla ya no podrás editarla ni recabar la firma"*) y, si `!isOnline`, aclarar que el cierre se sincronizará al reconectar.
  3. Deshabilitar acciones destructivas/cierre mientras `isEditing` o `showSignPanel` estén activos.

#### C-02 · Falsos positivos de sincronización en `syncSingleLog()` y mensajes engañosos cuando el guardado local sí tuvo éxito pero falló la subida
- **Ubicación:** `frontend/src/hooks/useSyncQueue.ts:468-474`; `frontend/src/pages/LogDetailPage.tsx:252-264`, `300-313`, `348-361`, `381-394`
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #9 (Reconocer, diagnosticar y recuperar errores) · **Eje 2 y Eje 4**
- **Qué ocurre:**
  1. En `useSyncQueue.ts:471-474`, si `syncingRef.current` está en `true` (por ejemplo, sincronización en segundo plano al abrir la vista o volver de segundo plano), `syncSingleLog(logId)` activa `queuedResyncRef.current = true` y **retorna inmediatamente sin error y sin haber sincronizado la bitácora**.
  2. `LogDetailPage.tsx` (`L256-257`, `L301-302`, `L349-350`, `L382-383`) asume que cualquier resolución sin excepción significa éxito inmediato y despliega el banner verde `"Bitácora sincronizada con el servidor."` o `"Firma registrada y sincronizada correctamente."`, mientras el registro sigue en `syncStatus: 'PENDING'` y el botón de PDF permanece bloqueado.
  3. En sentido inverso, cuando `db.serviceLogs.put(...)` **sí** guarda en IndexedDB pero `syncSingleLog()` lanza un error de red, el `catch` único (`L309-313`, `L357-361`, `L390-394`) informa `"No se pudo guardar la firma"` / `"No se pudieron guardar los cambios"`, ocultando que los datos sí se resguardaron localmente.
- **Impacto real (técnico / supervisor):** El técnico cree que su firma ya subió y cierra la app o intenta descargar el PDF sin entender por qué sigue bloqueado; o bien cree que perdió la firma cuando en realidad solo falló la red y vuelve a molestar al cliente para firmar de nuevo.
- **Solución técnica concreta:**
  1. Cambiar la firma de `syncSingleLog(logId)` para retornar un resultado tipado: `'synced' | 'queued' | 'offline' | 'not_found'` (o esperar la cola activa si es una solicitud manual explícita).
  2. Separar el `try/catch` de escritura en IndexedDB del `try/catch` de sincronización: si IndexedDB guardó y la red falló, mostrar mensaje dual claro (*"Firma guardada en este dispositivo. No se pudo subir por error de red: [motivo]"*).
  3. Cuando el resultado sea `'queued'`, mostrar estado informativo (*"Guardado en local; en cola tras la sincronización actual…"*), nunca el check verde de servidor.

#### C-03 · Descarga de Acta PDF descarta errores JSON del servidor (`responseType: 'blob'`), carece de validación de `Blob`/`AbortController` y oculta el motivo de bloqueo en móvil
- **Ubicación:** `frontend/src/services/api.ts:159-198`, `416-422`; `frontend/src/pages/LogDetailPage.tsx:204-230`, `625-645`
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado), #9 (Recuperación de errores) y #10 (Ayuda contextual) · **Eje 2 (PDF y acciones críticas)**
- **Qué ocurre:**
  1. `downloadServiceLogPdf` usa `responseType: 'blob'` (`api.ts:418`) con `timeout: 60000` y sin `AbortSignal`. Cuando el backend responde HTTP 400/403/404/500 con JSON (`{"detail": "..."}`), Axios entrega `error.response.data` como una instancia `Blob`. En `extractApiError` (`api.ts:168-192`), `typeof data === 'string'` es `false` y `data.detail` es `undefined`, por lo que siempre desecha el diagnóstico real y muestra el genérico `"Error del servidor (HTTP 500)."`.
  2. No se verifica `pdfBlob.type.includes('pdf')` ni `pdfBlob.size > 0`: si un proxy intermedio devuelve HTML con HTTP 200, se descarga un archivo `.pdf` corrupto.
  3. Durante la generación síncrona de WeasyPrint (que puede tardar varios segundos con varias fotos), el texto del botón sigue diciendo `"Descargar Acta PDF"` sin indicar `"Generando PDF…"` ni permitir cancelar al salir de la página.
  4. Cuando `!isSynced || !isOnline`, el botón se deshabilita y la explicación vive únicamente en el atributo `title` (`L629-635`), **inaccesible en pantallas táctiles móviles (`360px`–`430px`)**.
- **Impacto real (técnico / supervisor):** En campo móvil, el técnico ve `"Descargar Acta PDF"` en gris sin saber si falta señal o falta sincronizar; y si WeasyPrint falla o expira el timeout de 60 s, recibe un error opaco sin guía de recuperación ni opción rápida de reintento.
- **Solución técnica concreta:**
  1. Crear helper asíncrono `extractBlobApiError(error, fallback)` (o convertir `Blob` de error en interceptor/servicio PDF usando `await blob.text()` + `JSON.parse`) antes de pasar por `extractApiError`.
  2. Agregar parámetro `signal?: AbortSignal` a `downloadServiceLogPdf`, cancelar en desmontaje, validar `blob.size > 0 && blob.type.includes('pdf')`, cambiar label a `"Generando PDF…"` durante la carga y revocar el ObjectURL de descarga con ref limpiable.
  3. Mostrar una nota contextual compacta debajo de la barra de acciones cuando PDF/Correo estén bloqueados (ej. *"Sincroniza esta bitácora con conexión a internet para generar el Acta PDF y enviar el reporte."*), visible tanto en móvil como en escritorio.

#### C-04 · Carga de detalle frágil: `useLiveQuery` `undefined` dispara GET prematuros sin `AbortController`, silencia errores de red (sin `Reintentar`) y mantiene estado residual entre bitácoras
- **Ubicación:** `frontend/src/pages/LogDetailPage.tsx:68-71`, `79-80`, `111-161`, `400-432`
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado) y #9 (Recuperación de errores) · **Eje 4 (Estados de carga, vacíos, errores y Offline-First)**
- **Qué ocurre:**
  1. `useLiveQuery(() => (id ? db.serviceLogs.get(id) : undefined), [id])` devuelve `undefined` tanto mientras IndexedDB está cargando como cuando el registro no existe. Por eso, en el primer render (`localLog === undefined`), el `useEffect` (`L112-159`) dispara `fetchServiceLogById(id)` **antes de saber si el registro ya existe localmente** (provocando incluso peticiones `404` innecesarias para bitácoras recién creadas offline).
  2. Si el dispositivo está offline (`!navigator.onLine`), durante los milisegundos que tarda Dexie en resolver, `loadingRemote` es `false` y `log` es `undefined`, provocando un **destello de `"Bitácora no encontrada"`** antes de mostrar el registro local.
  3. `fetchServiceLogById(id)` ya soporta `signal?: AbortSignal` (`api.ts:357-363`), pero `LogDetailPage.tsx:117` **no usa `AbortController`**; solo usa un flag `cancelled`.
  4. El `.catch(() => {})` (`L149-151`) traga todos los errores: un timeout, error 500, error 403 o desconexión muestran exactamente la misma pantalla genérica `"Bitácora no encontrada"` (`L412-432`) **sin botón `Reintentar`**.
  5. El `useEffect` lee `navigator.onLine` en vez del estado reactivo `isOnline`: si el usuario abre un enlace a una bitácora no cacheada estando offline y recupera señal segundos después, la vista nunca recarga automáticamente.
  6. Al navegar de `/logs/A` a `/logs/B`, `fallbackLog`, `isEditing`, `showSignPanel`, `actionMessage` y `lightboxPhoto` no se reinician, pudiendo mostrar momentáneamente la bitácora A bajo la URL de B.
- **Impacto real (técnico / supervisor):** Falsos mensajes de "Bitácora no encontrada" en zonas con red inestable sin forma de reintentar (obligando a recargar toda la PWA), tráfico 404 innecesario y riesgo de ver datos de otro folio al navegar entre registros.
- **Solución técnica concreta:**
  1. Diferenciar explícitamente la hidratación de Dexie usando un valor centinela (ej. `const localQuery = useLiveQuery(async () => ({ resolved: true, log: id ? (await db.serviceLogs.get(id)) ?? null : null }), [id])`).
  2. Disparar `fetchServiceLogById(id, controller.signal)` **solo** cuando `localQuery?.resolved && !localQuery.log && isOnline`, abortando en el cleanup del efecto y reiniciando todos los estados locales cuando cambia `id`.
  3. Modelar explícitamente 4 estados de pantalla en `useLogDetail`: `loading` (skeleton fiel), `offline_uncached` (sin conexión y no en dispositivo, con auto-carga al volver `isOnline`), `not_found` (HTTP 404 / 403) y `network_error` (HTTP 5xx / red, con mensaje real y botón **`Reintentar`**).

---

### Alto

#### A-01 · Lightbox fotográfico cubierto por el header (`z-200`) y la navegación (`z-300`), con captions truncados y sin navegación entre evidencias
- **Ubicación:** `frontend/src/pages/LogDetailPage.tsx:92-96`, `102-109`, `960-988`, `1076-1112`; `frontend/src/components/Layout.tsx:131`, `277`, `373`; `frontend/src/tokens.css:9`
- **Heurística / Eje:** Heurística #3 (Control y libertad), #4 (Consistencia y estándares) y #7 (Eficiencia de uso) · **Eje 1 (Evidencias) y Eje 3 (Tokens)**
- **Qué ocurre:**
  1. **Bug severo de capas (`z-index`):** El lightbox usa `z-50` (`L1083`), mientras `tokens.css:9` define `--z-sticky: 200` (header en `Layout.tsx:277`), `--z-sticky-nav: 300` (sidebar desktop en `Layout.tsx:131` y bottom nav móvil en `Layout.tsx:373`) y `--z-modal: 400`. Resultado: el header superior, el sidebar y la barra inferior móvil **se dibujan ENCIMA del lightbox**, tapando parcialmente el visor y su pie de foto.
  2. **Pie de foto cortado (`L1107`):** `<span className="truncate text-ink-2">` recorta notas técnicas largas justo en la vista de inspección ampliada.
  3. **Sin navegación anterior/siguiente ni contador (`1 / N`):** Para revisar 5 fotos el supervisor debe abrir y cerrar el modal 5 veces; faltan botones Prev/Next y soporte de teclado `ArrowLeft` / `ArrowRight`.
  4. **Inconsistencia visual y de foco:** Usa `bg-paper/90` (en modo claro deja un velo claro sin contraste alrededor de la foto) en lugar del scrim oscuro semántico `bg-ink/60 backdrop-blur-[1px]` usado en `Layout.tsx:462`; no bloquea el scroll del fondo ni restaura el foco al botón que abrió la foto.
  5. **Sin estado de subida por fotografía (`L164-173`):** `LocalServicePhoto.uploaded` se descarta al mapear `displayPhotos`, impidiendo saber qué fotos siguen solo en el teléfono.
- **Impacto real (técnico / supervisor):** En móvil (`360px`–`430px`) y escritorio la inspección de evidencias fotográficas se ve rota por el solapamiento de barras de navegación, corta notas importantes y ralentiza auditorías de múltiples fotos.
- **Solución técnica concreta:**
  1. Sustituir `z-50 bg-paper/90` por `z-modal bg-ink/70 backdrop-blur-[1px]` y extraer `PhotoLightboxModal.tsx`.
  2. Guardar `lightboxIndex: number | null` en lugar de un snapshot `{ url, tag, caption }` (evitando también la rotura por revocación de `ObjectURL` descrita en A-03).
  3. Añadir controles Anterior/Siguiente (≥ 44×44 px), atajos `ArrowLeft`/`ArrowRight`/`Escape`, contador tabular `2 / 5`, caption multilínea con `break-words` y chip discreto `"Local"` cuando `photo.uploaded === false`.

#### A-02 · `LogStatusBadge` fusiona estado de negocio y estado de sincronización: oculta `DRAFT`/`SIGNED`/`CLOSED` cuando hay cola pendiente y jamás distingue `DRAFT` de `SYNCED`
- **Ubicación:** `frontend/src/components/StatusBadges.tsx:30-82`; `frontend/src/pages/LogDetailPage.tsx:472`, `512-608`
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #2 (Correspondencia con el mundo real) · **Eje 1 (Escaneabilidad)**
- **Qué ocurre:**
  1. `LogStatusBadge` retorna temprano ante `syncStatus === 'PENDING' | 'SYNCING' | 'ERROR'` (`StatusBadges.tsx:31-56`). Si un técnico firma (`SIGNED`) o cierra (`CLOSED`) una bitácora sin señal, la vista solo muestra `"Pendiente / Offline"`, ocultando por completo si el servicio ya tiene firma o ya está cerrado.
  2. Cuando `syncStatus === 'SYNCED'` y `logStatus` es `'DRAFT'` o `'SYNCED'` (bitácora abierta sin firma), cae en el `return` por defecto `"Sincronizada"` (`L76-81`). `LOG_STATUS_LABELS.DRAFT` (`'Borrador'`) nunca se renderiza en ningún badge.
  3. Adicionalmente, al llegar desde `/new` en modo offline, se apilan **dos banners casi idénticos** (`showJustSavedBanner` en `L512-567` + `!isSynced` en `L570-608`), consumiendo ~240 px verticales en `360px` con texto repetido.
- **Impacto real (técnico / supervisor):** Ni el técnico ni el supervisor pueden distinguir rápidamente si una bitácora está *"Sin firma (abierta)"*, *"Firmada"* o *"Cerrada"* de forma independiente a si está *"En cola offline"*, *"Con error de envío"* o *"En servidor"*.
- **Solución técnica concreta:**
  1. Desacoplar visualmente en dos chips complementarios (o crear `BusinessStatusBadge` + `SyncStateBadge` junto al compatible `LogStatusBadge`):
     - **Estado del servicio (negocio):** `Sin firma` / `Borrador` (`DRAFT` o `SYNCED` sin firma), `Firmada` (`SIGNED`), `Cerrada` (`CLOSED`).
     - **Estado de sincronización:** `En servidor` (`SYNCED`), `Pendiente de subir` (`PENDING`), `Sincronizando…` (`SYNCING`), `Error al subir` (`ERROR`).
  2. Consolidar `showJustSavedBanner` y el aviso `!isSynced` en un único banner contextual unificado (`LogSyncBanner`) que muestre estado, causa (`syncError`) y botón `"Sincronizar ahora"` sin duplicar avisos.

#### A-03 · Fugas de memoria con `URL.createObjectURL` dentro de `useMemo` y ruptura del lightbox activo durante sincronización
- **Ubicación:** `frontend/src/pages/LogDetailPage.tsx:164-190`, `220`, `968`; `frontend/src/components/SignaturePad.tsx:159-168`
- **Heurística / Eje:** Estabilidad Offline-First y rendimiento · **Eje 4 (Estabilidad y memoria)**
- **Qué ocurre:**
  1. Tanto `localPhotoUrls` (`LogDetailPage.tsx:164-173`), `localSignatureUrl` (`L181-184`) como `previewUrl` (`SignaturePad.tsx:159-162`) llaman a `URL.createObjectURL(...)` **dentro de `useMemo`** (fase de render). En React 18 StrictMode o en renders concurrentes descartados, `useMemo` se ejecuta sin ejecutar el cleanup de `useEffect`, provocando **fugas permanentes de memoria** de blobs de fotos/firmas hasta cerrar la pestaña.
  2. Cada vez que la cola de sincronización actualiza un campo en `db.servicePhotos` (ej. `uploaded: true`), `useLiveQuery` emite un nuevo array `localPhotos` → se crean nuevos `ObjectURL` y el cleanup de `useEffect` **revoca los anteriores**. Como `lightboxPhoto` guarda el string `url` revocado, la foto abierta en el lightbox se rompe inmediatamente en pantalla.
  3. En `handleDownloadPdf` (`L220`), `setTimeout(() => URL.revokeObjectURL(url), 10000)` no se registra para limpieza al desmontar.
- **Impacto real (técnico / supervisor):** En dispositivos Android con poca RAM (2–4 GB) tras abrir varias bitácoras con fotos en una jornada, el navegador acumula blobs sin liberar y puede recargar o cerrar la PWA; además, abrir una foto mientras sincroniza produce una imagen rota.
- **Solución técnica concreta:**
  1. Crear un hook dedicado `useBlobUrls(items)` (o gestionar `Map<id, { blob, url }>` dentro de `useEffect` + estado/ref) que **solo cree ObjectURLs en `useEffect`**, reutilice la misma URL mientras la referencia de `blob` no cambie, y revoque únicamente los URLs removidos o al desmontar.
  2. En el lightbox, referenciar la foto por `lightboxIndex` (o `photoId`) sobre `displayPhotos` para que siempre lea una URL vigente.
  3. Guardar los timers/URLs de descarga PDF en un `useRef` para revocarlos limpiamente en unmount.

#### A-04 · Flujo de firma diferida y edición con fricción alta: sin CTA visible cuando falta firma, copy incorrecto, errores fuera de viewport, riesgo de doble envío y pérdida silenciosa al cancelar
- **Ubicación:** `frontend/src/pages/LogDetailPage.tsx:272-365`, `660-831`, `991-1020`; `frontend/src/components/SignaturePad.tsx:396-401`
- **Heurística / Eje:** Heurística #5 (Prevención de errores), #6 (Reconocimiento antes que recuerdo) y #9 (Recuperación de errores) · **Eje 2 (Firma diferida)**
- **Qué ocurre:**
  1. **Ausencia de estado pendiente de firma (`L992`):** Si la bitácora quedó sin firma (`DRAFT` / `SYNCED`), la sección `"Firma de conformidad"` simplemente no existe en el documento. El técnico debe buscar el botón secundario `"Firmar"` en la barra superior.
  2. **Copy contradictorio (`SignaturePad.tsx:398-401`):** Dentro del panel de firma diferida, el componente muestra *"Opcional: puedes guardar sin firma y recabarla después"* y *"al registrar la bitácora"*, copy exclusivo del wizard `/new`.
  3. **Errores de validación invisibles en móvil (`L283-286`, `324-330`, `799-805`):** `LogDetailPage` no pasa `nameError` ni `nameInputRef` a `SignaturePad`, ni muestra error inline junto a `#edit-findings`. Los errores se pintan en `actionMessage` (`L610`), arriba de la tarjeta y **fuera del viewport móvil** cuando el teclado o el lienzo están abiertos.
  4. **Ventana de doble envío en firma (`L319-331`):** `setUpdatingLog(true)` se ejecuta *después* de `await inlineSignPadRef.current.flushSignature()`. Un doble toque rápido dispara dos escrituras y dos llamadas de sincronización concurrentes.
  5. **Pérdida silenciosa de texto o trazos (`L277`, `676-678`, `714`, `791`):** Cambiar entre `"Editar"` y `"Firmar"` o pulsar `X`/`Cancelar` descarta lo escrito o firmado sin advertir si había cambios sin guardar.
  6. **Alcance parcial de edición para borradores:** El panel de edición solo permite modificar `findings` y `workDone`, impidiendo completar ítems del checklist o corregir datos del equipo en una bitácora `DRAFT` sin salir de la vista.
- **Impacto real (técnico / supervisor):** En sitio con el cliente esperando para firmar, el técnico pulsa `"Guardar firma"` sin nombre, no ve el mensaje de error arriba de la pantalla y cree que el botón no responde; o cambia accidentalmente a `"Editar"` y borra la firma que el cliente acababa de trazar.
- **Solución técnica concreta:**
  1. Renderizar siempre el bloque `"Firma de conformidad"`: cuando falte firma y `canModifyLog` sea `true`, mostrar una tarjeta vacía clara (*"Pendiente de firma del cliente"*) con CTA directo `"Recabar firma ahora"` que despliegue/enfoque el panel de firma.
  2. Añadir prop `helperText?: string` a `SignaturePad` para adaptar el texto al contexto de firma diferida, y pasar `nameError` + `nameInputRef` con foco automático y mensaje inline para tanto nombre como trazo vacío.
  3. Proteger `handleSaveSignature`, `handleSaveEdit`, `handleCloseLog`, `handleDownloadPdf` y `handleNotify` con guards síncronos (`useRef`) activados **antes** del primer `await`.
  4. Proteger el cierre/cambio de panel cuando existan cambios sin guardar (`isEditDirty` / `hasUnsavedSignature`) y evaluar en Fase 2 ampliar la edición offline-first al checklist del borrador.

#### A-05 · Envío de reporte por correo (`Enviar reporte`) a ciegas: no muestra ni confirma el destinatario y no explica por qué se deshabilita
- **Ubicación:** `frontend/src/pages/LogDetailPage.tsx:232-250`, `646-658`; `frontend/src/services/api.ts:424-426`
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado), #5 (Prevención de errores) y #6 (Reconocimiento antes que recuerdo) · **Eje 2 (Acciones críticas)**
- **Qué ocurre:** `handleNotify()` dispara `POST /reports/service-logs/{id}/notify/` inmediatamente al tocar `"Enviar reporte"`, sin mostrar a qué correo del cliente se enviará (el correo del cliente ni siquiera aparece en la ficha), sin aprovechar el parámetro opcional `email?: string` que ya soporta `notifyServiceLog` (`api.ts:424`) y sin indicar `title` ni explicación cuando está deshabilitado. Además, tras completarse, el botón vuelve a quedar activo sin confirmación de envío reciente, facilitando envíos duplicados al cliente.
- **Impacto real (técnico / supervisor):** El técnico/supervisor no sabe si el cliente tiene correo configurado o a qué dirección se mandó el acta, y puede mandar múltiples correos duplicados por incertidumbre.
- **Solución técnica concreta:**
  1. Al pulsar `"Enviar reporte"`, abrir un popover/modal compacto precargado con el correo del cliente (consultado desde `db.clients.get(log.clientId)`), permitiendo confirmar o ingresar un correo alternativo antes de encolar el envío.
  2. Mostrar confirmación con destinatario (ej. *"Envío encolado para cliente@empresa.com"*) y enfriamiento breve / estado visual de enviado.

#### A-06 · Monolito de 1,115 líneas (41.3 KB) en `LogDetailPage.tsx` con responsabilidades mezcladas y mapeo duplicado
- **Ubicación:** `frontend/src/pages/LogDetailPage.tsx:1-1115` (duplicación de `mapRemoteToLocalLog` en `L120-145` vs `frontend/src/hooks/useSyncQueue.ts:45-72`)
- **Heurística / Eje:** Mantenibilidad arquitectónica y rendimiento · **Eje 3 (Modularización)**
- **Qué ocurre:** Un único archivo concentra 16 variables de estado `useState`, 5 `useEffect`, 4 `useMemo`, 2 `useLiveQuery`, handlers de Dexie, PDF, correo, sincronización, edición, firma, cierre, ficha técnica completa, sidebar de auditoría y lightbox. Además, duplica la función `mapRemoteToLocalLog` de `useSyncQueue.ts` (incluso omitiendo la guarda `Array.isArray(remote.checklist)` de `useSyncQueue.ts:57`).
- **Impacto real (técnico / supervisor):** Cualquier cambio en un campo del formulario inline o en el lightbox re-renderiza las 1,115 líneas completas (incluyendo gallery/checklist/sidebar) y aumenta la probabilidad de regresiones en estados offline.
- **Solución técnica concreta:**
  1. Centralizar `mapRemoteLogToLocal()` en `frontend/src/db/indexedDb.ts` (junto a `mapRemoteClientToLocal` y `mapRemoteAssignmentToLocal`).
  2. Extraer lógica y estado en `frontend/src/hooks/useLogDetail.ts` (carga Dexie+API con `AbortController`, estados de error, ObjectURLs seguros, mutaciones offline-first y descarga PDF).
  3. Dividir la UI en subcomponentes cohesivos bajo `frontend/src/components/log-detail/`: `LogDetailHeader.tsx`, `LogSyncBanner.tsx`, `LogActionBar.tsx`, `LogTechnicalSummary.tsx`, `LogEditPanel.tsx`, `LogSignatureSection.tsx`, `LogPhotoGallery.tsx`, `PhotoLightboxModal.tsx`, `CloseLogConfirmModal.tsx`, `NotifyReportModal.tsx` y `LogAuditSidebar.tsx`.

---

### Medio

#### M-01 · Múltiples objetivos táctiles por debajo del estándar móvil (`44px`) de `design.md` y barra de acciones sin jerarquía
- **Ubicación:** `frontend/src/pages/LogDetailPage.tsx:455` (`min-h-[36px]`), `562` (`22×22px`), `624-703`, `692` (`min-h-[40px]`), `716` (`28×28px`), `793` (`28×28px`), `1093` (`36×36px`)
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #8 (Diseño minimalista) · **Eje 3 (Tokens y ergonomía táctil)**
- **Qué ocurre:**
  - `design.md:33-34` e `index.css:195-206` exigen `min-height: 44px` en `< 640px`. Sin embargo, 6 controles interactivos de `LogDetailPage` evitan las clases `.btn-*` y quedan en `22px`–`40px` en móvil: botón `"Bitácoras"` (`36px`), `X` del banner (`22px`), `"Cerrar bitácora"` (`40px`), `X` de edición (`28px`), `X` de firma (`28px`) y `X` del lightbox (`36px`).
  - La barra de acciones (`L624-703`) mezcla en un solo bloque plano hasta 5 botones con `flex-wrap` (acciones de salida: PDF / Correo + acciones de flujo: Editar / Firmar / Cerrar), donde `"Descargar Acta PDF"` usa `flex-1` y produce anchos irregulares en `360px`–`430px`.
- **Impacto real (técnico / supervisor):** Toques fallidos con una mano o guantes en sitio y mayor carga cognitiva al elegir entre descargar el acta vs modificar/cerrar el servicio.
- **Solución técnica concreta:**
  1. Garantizar `min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px]` en todos los botones iconográficos (`X`, volver, prev/next) y aplicar `min-h-[44px] sm:min-h-[40px]` al botón de cierre.
  2. Agrupar la barra en dos bloques claros: **Documento** (`Descargar Acta PDF` + `Enviar reporte`) y **Gestión del servicio** (`Firmar` destacado cuando falte firma, `Editar`, `Cerrar bitácora`), en grid de 2 columnas o stack limpio en `360px`.

#### M-02 · Redundancia de metadatos, semántica invertida en checklist (`line-through`) y omisión de notas de ítems y duración
- **Ubicación:** `frontend/src/pages/LogDetailPage.tsx:461-509`, `849-859`, `869-882`, `897-906`, `928-948`, `960`, `1031-1063`
- **Heurística / Eje:** Heurística #2 (Correspondencia sistema–mundo real) y #8 (Diseño estético y minimalista) · **Eje 1 (Escaneabilidad)**
- **Qué ocurre:**
  1. **Repetición de datos:** `Folio` se muestra 2 veces (`L466`, `L482`), `Inicio` se repite **3 veces** (`L490`, `L852`, `L1035`), `Técnico` 2 veces (`L856`, `L1060`) y `Checklist` 2 veces (`L497`, `L917`). Mientras tanto, la franja superior KPI omite **Finalización / Duración** y **Estado de firma**.
  2. **Semántica invertida en checklist (`L943`):** Los ítems **no marcados** (`!item.checked`) se muestran tachados (`line-through`), lo que visualmente se interpreta como *"completado"* o *"eliminado"* en lugar de *"no realizado / pendiente"*. Además, `ChecklistItem.note` (`types/index.ts:223`) nunca se renderiza aunque exista.
  3. **Celda vacía visible en `.panels` (`L869`):** Cuando `equipmentEntries` tiene número impar (ej. 3 o 5 atributos), el contenedor `.panels` con `background-color: var(--color-rule)` deja un recuadro gris/oscuro vacío en la esquina inferior derecha en escritorio.
  4. **Scroll vertical excesivo en galería móvil (`L960`):** `grid-cols-1 sm:grid-cols-3` apila fotos a ancho completo en móvil; con 4–6 fotos el técnico debe scrollear >1,500 px para llegar a la firma.
  5. **`workDone` vacío desaparece en silencio (`L897`):** Si no hubo texto en trabajo realizado, la sección desaparece sin indicar si está pendiente de captura.
- **Impacto real (técnico / supervisor):** El supervisor tarda más en auditar si el servicio terminó, qué pasos del checklist se omitieron y si hay firma; en móvil, la galería empuja la firma demasiado abajo.
- **Solución técnica concreta:**
  1. Rebalancear la franja de 4 métricas clave a: **Estado de firma** (Firmada por X / Pendiente), **Duración / Cierre** (Inicio → Fin), **Checklist** (`X/Y`) y **Evidencia** (`N fotos`), eliminando el folio duplicado.
  2. Quitar `line-through` de ítems no marcados: usar ícono neutro + etiqueta sutil `"No realizado"` o color `text-muted`, y renderizar `item.note` cuando esté presente.
  3. Usar `grid-cols-2 sm:grid-cols-3` en la galería fotográfica y ajustar `.panels` del equipo (o `sm:last:odd:col-span-2`) para eliminar la celda huérfana.

#### M-03 · Reglas globales de `base.css` (`max-width: 20ch/30ch`) truncan títulos en escritorio, falta fallback en `<img>` de firma offline y `actionMessage` sin cierre ni `role="alert"`
- **Ubicación:** `frontend/src/base.css:9`; `frontend/src/pages/LogDetailPage.tsx:539`, `610-621`, `709`, `846`, `999-1007`
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado) y #4 (Consistencia y estándares) · **Eje 1 y Eje 3 (Temas y contraste)**
- **Qué ocurre:**
  1. `base.css:9` fija `h1 { max-width: 20ch; }` y `h2 { max-width: 30ch; }`. En `LogDetailPage.tsx:846`, el nombre del cliente (`<h1>`) y en `L709` `"Editar diagnóstico y trabajo realizado"` (`<h2>`) no añaden `max-w-none`, forzando saltos de línea prematuros en columnas anchas.
  2. En `LogDetailPage.tsx:1000-1006`, el contenedor `bg-signature-canvas` no declara `text-signature-ink` ni maneja `onError` en `<img src={signatureSrc}>`. Si la imagen remota falla al cargar sin red (cuando solo existe `signatureUrl`), el texto `alt` en modo oscuro hereda `--color-ink` claro sobre fondo claro (contraste fallido).
  3. `actionMessage` (`L610-621`) siempre usa `role="status"` (incluso para errores críticos donde corresponde `role="alert"`), no tiene botón `X` para descartarlo y no se limpia al cambiar de acción.
  4. En `L539`, el correlativo dentro del banner (`Folio #0042`) no envuelve el número con `.measured` (`tabular-nums`).
- **Impacto real (técnico / supervisor):** Títulos corporativos partidos artificialmente en 3 líneas en escritorio, imágenes rotas ilegibles en modo oscuro sin señal y alertas de error que lectores de pantalla o usuarios no perciben con urgencia ni pueden cerrar.
- **Solución técnica concreta:**
  1. Aplicar `max-w-none` a `<h1>`/`<h2>` de ficha técnica y paneles de edición.
  2. Añadir `text-signature-ink` al contenedor `bg-signature-canvas` y un estado `signatureLoadError` con fallback legible (*"Firma almacenada en servidor — conéctate para visualizarla"* + botón Reintentar).
  3. Usar `role={actionMessage.type === 'err' ? 'alert' : 'status'}`, botón de cierre `X` (44×44 px en móvil) y auto-cierre solo para confirmaciones `ok`.

#### M-04 · Skeleton de carga genérico y desconectado del layout real (CLS alto)
- **Ubicación:** `frontend/src/pages/LogDetailPage.tsx:400-410`
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) · **Eje 4 (Estados de carga)**
- **Qué ocurre:** El skeleton solo se muestra cuando `loadingRemote && !log` (no durante la lectura inicial de IndexedDB) y pinta una sola tarjeta con 3 rectángulos genéricos en lugar de espejar la barra superior, los 4 paneles de métricas, la barra de acciones y la grilla 8/4.
- **Impacto real (técnico / supervisor):** Salto brusco de diseño al cargar bitácoras desde red y destello de estado vacío al cargar desde caché local offline.
- **Solución técnica concreta:** Crear `LogDetailSkeleton.tsx` replicando la geometría real (header + 4 KPIs + barra de acciones + 8/4 columnas) y mostrarlo tanto mientras `!localQuery?.resolved` como durante `loadingRemote`.

---

### Bajo

#### B-01 · Fricciones menores de navegación y ergonomía en la columna de trazabilidad
- **Ubicación:** `frontend/src/pages/LogDetailPage.tsx:454`, `840-844`, `1065-1070`
- **Heurística / Eje:** Heurística #3 (Control y libertad) y #7 (Flexibilidad y eficiencia) · **Eje 1 y Eje 3**
- **Qué ocurre:**
  1. El botón `"Bitácoras"` (`L454`) siempre navega a `'/'` con `navigate('/')`, ignorando si el usuario entró desde `/assignments` o `/reports`.
  2. El chip `"Asignación: {log.assignmentTitle}"` (`L840-844`) es estático aunque `log.assignmentId` existe; no enlaza al módulo de asignaciones.
  3. El `UUID del registro` (`L1065-1070`) no tiene botón `"Copiar"` para soporte técnico, obligando a seleccionarlo manualmente en móvil.
- **Impacto real (técnico / supervisor):** Pasos extra al auditar bitácoras desde Agenda o Reportes Ejecutivos y fricción al compartir el identificador con soporte.
- **Solución técnica concreta:**
  1. Usar `navigate(-1)` cuando exista historial interno (`window.history.state?.idx > 0`) con fallback a `'/'`.
  2. Convertir el badge de asignación en `<Link to="/assignments">` (o detalle filtrado si aplica).
  3. Añadir botón compacto `"Copiar"` junto al UUID con confirmación visual `"Copiado"`.

---

## 3. Plan de Refactorización por Fases

### Fase 1 · Estabilidad Offline/PDF, Memoria y Acciones Críticas *(Bloqueante)*
**Objetivo:** Eliminar riesgos de cierre irreversible accidental, falsos estados de sincronización, errores opacos en PDF, fugas de memoria y peticiones/estados rotos offline.

1. **Capa API y PDF (`frontend/src/services/api.ts`):**
   - Añadir soporte `signal?: AbortSignal` a `downloadServiceLogPdf`.
   - Implementar extracción real de errores cuando `error.response.data` es un `Blob` JSON/texto (`extractBlobApiError`) y validar que la respuesta exitosa sea `application/pdf` con `size > 0`.
2. **Capa Sync (`frontend/src/hooks/useSyncQueue.ts` + `frontend/src/db/indexedDb.ts`):**
   - Centralizar `mapRemoteLogToLocal` en `indexedDb.ts` (eliminando la duplicación de `LogDetailPage.tsx`).
   - Hacer que `syncSingleLog(logId)` retorne un estado explícito (`'synced' | 'queued' | 'offline' | 'not_found'`) para erradicar los falsos banners verdes.
3. **Hook de datos y ciclo seguro de memoria (`frontend/src/hooks/useLogDetail.ts`):**
   - Hidratación Dexie con centinela `resolved` (sin GET prematuros ni flash de 404).
   - `AbortController` real en `fetchServiceLogById` y `downloadServiceLogPdf`, reinicio completo al cambiar `:id` y reintento reactivo con `isOnline`.
   - Separación explícita de estados: `loading`, `offline_uncached`, `not_found` (404/403) y `network_error` (con botón `Reintentar`).
   - Gestión de `URL.createObjectURL` en `useEffect` (hook `useBlobUrls` en `LogDetailPage` y corrección en `SignaturePad.tsx`) + revocación controlada del blob PDF.
4. **Acciones críticas seguras:**
   - Modal de confirmación `CloseLogConfirmModal` (`z-modal`) antes de pasar a `CLOSED`, con alerta explícita si falta firma del cliente.
   - Guards síncronos (`useRef`) anti doble envío antes del primer `await` en firma, edición, cierre, PDF y notificación.
   - Separación de `try/catch` local vs remoto en edición/firma/cierre.
   - Feedback `"Generando PDF…"` + nota visible en móvil/escritorio explicando bloqueo de PDF/Correo cuando la bitácora no está sincronizada o no hay red.
   - Modal/confirmación `NotifyReportModal` mostrando correo del cliente (desde `db.clients`) y opción de destinatario alterno.

---

### Fase 2 · Modularización, Escaneabilidad y Galería/Firma
**Objetivo:** Desarmar el monolito de 1,115 líneas, separar claramente estado de negocio vs sincronización y elevar la usabilidad de evidencias y firma diferida.

1. **Modularización de componentes (`frontend/src/components/log-detail/`):**
   - Dividir `LogDetailPage.tsx` (~150 líneas orquestadoras) en `LogDetailHeader`, `LogSyncBanner` (unificando `showJustSavedBanner` + `!isSynced`), `LogActionBar`, `LogTechnicalSummary`, `LogEditPanel`, `LogSignatureSection`, `LogPhotoGallery`, `PhotoLightboxModal` y `LogAuditSidebar`.
2. **Estado dual claro (`frontend/src/components/StatusBadges.tsx`):**
   - Separar visualmente **Estado del servicio** (`Sin firma / Borrador`, `Firmada`, `Cerrada`) y **Estado de sincronización** (`En servidor`, `Pendiente`, `Sincronizando`, `Error`).
3. **Reparación completa de Galería y Lightbox (`PhotoLightboxModal.tsx`):**
   - Corregir `z-50` → `z-modal` y scrim `bg-ink/70 backdrop-blur-[1px]`.
   - Indexar por `lightboxIndex` (evitando rotura por revocación de `ObjectURL`), añadir Anterior/Siguiente, atajos `ArrowLeft`/`ArrowRight`/`Escape`, contador `N / M`, caption completo multilínea, lock de scroll y foco accesible.
   - Cambiar galería móvil a `grid-cols-2 sm:grid-cols-3` y mostrar chip `"Local"` en fotos con `uploaded === false`.
4. **Flujo de firma diferida y escaneabilidad:**
   - Mostrar siempre la sección `"Firma de conformidad"` con estado pendiente + CTA directo `"Recabar firma ahora"` cuando falte firma.
   - Pasar `nameError`, `nameInputRef` y `helperText` contextual a `SignaturePad`, más validación inline en edición y guarda contra pérdida al cancelar/alternar paneles.
   - Rebalancear KPIs (sin repetir Folio ni Inicio 3 veces), corregir `line-through` en ítems no marcados del checklist, renderizar `ChecklistItem.note` y resolver celda huérfana en `.panels` de equipo.

---

### Fase 3 · Skeletons, Estados Vacíos/Error, Temas y Pulido Táctil
**Objetivo:** Afinar ergonomía móvil (`360px`–`430px`), accesibilidad semántica, temas claro/oscuro y micro-interacciones según `design.md`.

1. **Skeleton fiel y estados diferenciados (`LogDetailSkeleton.tsx`, `LogDetailEmptyStates.tsx`):**
   - Replicar la estructura 4-KPI + barra de acciones + 8/4 columnas para cero salto de layout (CLS).
   - Diseñar vistas dedicadas para `offline_uncached`, `not_found` (404/403) y `network_error` con botón `Reintentar`.
2. **Estándar táctil (`≥ 44px`) y jerarquía en barra de acciones:**
   - Elevar todos los controles `< 44px` en `< 640px` (`Bitácoras`, `Cerrar bitácora`, botones `X` de banners/paneles/lightbox).
   - Separar visualmente el grupo **Documento** (PDF/Correo) del grupo **Operación** (Firmar/Editar/Cerrar).
3. **Consistencia con `design.md`/`tokens.css` y temas:**
   - Añadir `max-w-none` en `<h1>`/`<h2>` de ficha técnica para evitar el recorte a `20ch`/`30ch` de `base.css`.
   - Añadir `text-signature-ink` y fallback `onError` en el bloque de firma para modo oscuro offline.
   - Asegurar `role="alert"` en errores, botón de descarte en `actionMessage`, `.measured` en todos los correlativos/conteos, botón `"Copiar UUID"`, retorno contextual (`navigate(-1)` con fallback `/`) y enlace al módulo de asignaciones.
