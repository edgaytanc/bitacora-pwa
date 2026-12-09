# Auditoría UX/UI Heurística — Flujo de Captura de Bitácora en Campo (Offline-First)

**Fecha:** 2026-12-08  
**Alcance:** Flujo `/new` (Captura de Bitácora en Campo), componentes multimedia/firma/modales, capa Offline-First (Dexie/IndexedDB + cola de sincronización) y sistema de diseño (`design.md` / `tokens.css`).  
**Contexto operativo:** PWA móvil-first (`360px`–`430px`) usada en sitio por técnicos de campo (frecuentemente con una mano, luz solar directa, señal intermitente o sin red) y supervisores/administradores en escritorio.  
**Marco de evaluación:** 10 Heurísticas de Usabilidad de Jakob Nielsen + 4 ejes críticos de operación Offline-First en campo.  
**Estado:** Solo lectura (auditoría diagnóstica previa a aprobación de Fase 1).

---

## 1. Resumen Ejecutivo

### Diagnóstico general

La aplicación cuenta con una base arquitectónica sólida para operación en campo: utiliza un asistente de 3 pasos que oculta la barra de navegación inferior en `/new`, persiste registros de manera transaccional en IndexedDB con UUID idempotentes generados en cliente, comprime imágenes localmente con respaldo sin WebWorker y mantiene un sistema de diseño coherente (`Console`, OKLCH en `tokens.css`).

Sin embargo, el flujo de captura presenta **brechas críticas de confiabilidad de datos y ergonomía móvil** que en campo real provocarán **pérdida de bitácoras en progreso**, **confusión sobre si el reporte ya llegó al servidor o sigue en cola local**, **pérdida visual de firmas al navegar entre pasos o rotar el teléfono** y **fricción táctil severa en pantallas de `360px`–`430px`** (auto-zoom en iOS Safari por inputs de `14px`/`12px`, botones de `26px`–`36px`, bloqueo de galería por `capture="environment"` y errores de validación invisibles fuera del viewport).

### Puntaje por eje crítico (escala 1–10)

| Eje crítico de evaluación | Puntaje | Estado | Principal cuello de botella |
| :--- | :---: | :---: | :--- |
| **1. Ergonomía móvil y velocidad de captura (`360px`–`430px`)** | **6.0 / 10** | Mejorable | Inputs `< 16px` (auto-zoom iOS), targets `< 44px`, pérdida de firma al rotar/retroceder, `capture="environment"` bloquea galería y modal sin scroll vertical. |
| **2. Experiencia Offline-First, cola de sincronización y pérdida de datos** | **5.0 / 10** | Crítico | Sin autoguardado de borrador ni protección `isDirty`, carrera en `syncNow()`, `status: 'SYNCED'` en registros locales `PENDING` y errores de cola ocultos al técnico. |
| **3. Jerarquía visual, consistencia con `design.md`/`tokens.css` y temas** | **6.5 / 10** | Mejorable | Contraste roto en modo oscuro sobre `SignaturePad`, modificadores de opacidad `/80` y `/40` ignorados por Tailwind v3 con CSS vars, jerga técnica y archivo monolítico de 919 líneas. |
| **4. Validaciones, estados de carga, errores y estabilidad** | **5.5 / 10** | Crítico | Errores fuera del viewport móvil sin foco inline, `handleRefreshClients` sin `catch`/Reintentar, sin `AbortController`, fotos sin validación MIME/tamaño ni confirmación al borrar. |
| **Promedio global** | **5.8 / 10** | **Requiere Fase 1 antes de despliegue masivo** | Priorizar integridad de datos offline, firma estable y visibilidad de errores antes de pulido visual. |

### Top 3 prioridades inmediatas (Mayor frecuencia × impacto)

1. **Autoguardado de borrador en IndexedDB + protección `isDirty` contra salidas/cierres accidentales** (`NewServiceLogPage.tsx`, `indexedDb.ts`, `Layout.tsx`) — Evita perder toda la bitácora si Android/iOS mata la pestaña al abrir la cámara nativa o si el técnico toca "Volver" o "Cerrar sesión" por accidente.
2. **Estado transparente de guardado (Servidor vs Cola Local) + cola resiliente con visibilidad de errores** (`NewServiceLogPage.tsx`, `useSyncQueue.ts`, `SyncStatusBadge.tsx`) — Corrige la condición de carrera que omite bitácoras recién guardadas, evita marcar como `SYNCED` un log offline y expone los errores `syncError` con reintento manual/automático.
3. **Preservación de firma en `SignaturePad` (retroceso de paso y rotación/resize) + validación móvil visible** (`SignaturePad.tsx`, `NewServiceLogPage.tsx`) — Elimina la pérdida silenciosa del trazo en canvas y lleva los errores de validación directamente junto al campo con scroll automático.

### Qué funciona bien ✓

- **Escritura atómica Offline-First e idempotencia por UUID** (`NewServiceLogPage.tsx:233, 282-302`, `useSyncQueue.ts:212`): Guardar `serviceLogs`, `servicePhotos` y el cierre local de `serviceAssignments` en una sola transacción Dexie con `PUT /service-logs/{id}/` previene registros parciales y duplicados ante reintentos *(Heurística #5: Prevención de errores)*.
- **Interceptor JWT tolerante a desconexión** (`api.ts:71-126`): Serializa refrescos concurrentes (`refreshPromise`) y jamás expira la sesión por errores de red sin respuesta HTTP *(Heurística #5: Prevención de errores)*.
- **Asistente en 3 pasos con barra inferior dedicada** (`Layout.tsx:285`, `NewServiceLogPage.tsx:359-399, 860-905`): Ocultar el tab bar móvil durante `/new` reduce distracciones y errores de toque en pantallas angostas *(Heurística #8: Diseño estético y minimalista)*.
- **Compresión fotográfica local con fallback sin WebWorker** (`CameraCapture.tsx:60-76`): Reduce fotos a ≤ 250 KB / 1280px antes de IndexedDB y muestra el peso resultante en KB *(Heurística #1: Visibilidad del estado del sistema)*.
- **Prellenado automático desde asignaciones y contacto del cliente** (`NewServiceLogPage.tsx:107-139, 505-507`): Evita recapturar cliente, equipo, ubicación y firmante en sitio *(Heurística #6: Reconocimiento antes que recuerdo · #7: Flexibilidad y eficiencia de uso)*.
- **Checklist táctil de ancho completo con barra de progreso y "Marcar todo"** (`NewServiceLogPage.tsx:679-726`): Filas de ~46px de alto con acelerador de marcado en lote *(Heurística #1 y #7)*.

---

## 2. Hallazgos Priorizados por Severidad

> **Criterio de severidad (Nielsen: frecuencia × impacto × persistencia):**  
> **Crítico:** Bloquea el flujo o provoca pérdida de datos / estado falso de sincronización.  
> **Alto:** Fricción frecuente o degradación fuerte en móvil (`360px`–`430px`); el técnico puede recuperarse pero pierde tiempo o confianza.  
> **Medio:** Fricción moderada o inconsistencia visual/técnica que afecta legibilidad, contraste o mantenibilidad.  
> **Bajo:** Pulido operativo o de consistencia menor.

---

### Crítico

#### C-01 · Cero autoguardado de borrador y nula protección `isDirty` ante recarga, salida o cierre de pestaña
- **Ubicación:** `frontend/src/pages/NewServiceLogPage.tsx:73-104`, `321-328`; `frontend/src/db/indexedDb.ts:93-114`; `frontend/src/components/Layout.tsx:35-38, 80, 223`
- **Heurística / Eje:** Heurística #5 (Prevención de errores) y #3 (Control y libertad del usuario) · **Eje 2 (Offline-First y pérdida de datos)**
- **Qué ocurre:** Todo el estado de la bitácora (`step`, cliente, equipo, checklist, diagnóstico, fotos y firma) vive únicamente en `useState` en memoria. No existe persistencia de borrador en IndexedDB, ni listener `beforeunload`, ni guard de navegación (`useBlocker`) al pulsar "Volver al tablero", enlaces del sidebar/logo o "Cerrar sesión".
- **Impacto real en campo:** En Android/iOS de gama media/baja, abrir la cámara nativa desde `<input type="file" capture="environment">` frecuentemente hace que el SO suspenda y recargue la pestaña de la PWA al volver; el técnico pierde 100% del diagnóstico, checklist y fotos previas. Además, un toque accidental en "Volver" descarta toda la captura sin confirmación.
- **Solución técnica concreta:**
  1. Agregar tabla `serviceLogDrafts` (versión 3 de Dexie en `indexedDb.ts`) indexada por clave de sesión (`'new'` o `'assignment:<id>'`) almacenando campos serializables + blobs de fotos/firma con debounce de 400 ms (y guardado inmediato al adjuntar foto o firmar).
  2. Al entrar a `/new`, detectar borrador existente y mostrar banner no intrusivo `"Se recuperó tu borrador de las HH:MM"` con botón `"Descartar borrador"`.
  3. Implementar `isDirty` + `beforeunload` + `useBlocker` (React Router 6.28) con modal de confirmación `"Tienes cambios sin guardar"` y eliminar el borrador dentro de la misma transacción Dexie en `handleSave`.

#### C-02 · Desincronización de estado en `SignaturePad`: el lienzo se borra al cambiar de paso o rotar/redimensionar el móvil
- **Ubicación:** `frontend/src/pages/NewServiceLogPage.tsx:811-822`; `frontend/src/components/SignaturePad.tsx:21, 23-36, 74-79, 109-121`
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #5 (Prevención de errores) · **Eje 1 (Ergonomía móvil)**
- **Qué ocurre:**
  1. `NewServiceLogPage` renderiza `<SignaturePad>` condicionalmente (`{step === 3 && ...}`). Al volver al Paso 1 o 2 y regresar al Paso 3, el componente se remonta: `hasStroke` inicia en `Boolean(signatureBlob)` (`true`) y muestra el badge verde **"Firma capturada"**, pero el `<SignatureCanvas>` aparece **completamente en blanco**.
  2. `SignaturePad` actualiza `canvasProps={{ width: canvasWidth }}` vía `ResizeObserver` (`L29, L116`) y además `react-signature-canvas` tiene `clearOnResize={true}` por defecto. Al rotar el teléfono o al ocultarse/mostrarse la barra de direcciones móvil durante el scroll (`window.resize`), el buffer del canvas se borra en silencio sin restaurar los trazos (`toData()` / `fromData()`), dejando el lienzo vacío mientras `signatureBlob` sigue guardado.
  3. `canvas.toBlob` (`L48-L56`) es asíncrono: si el técnico toca `"Guardar"` inmediatamente al levantar el dedo, `signatureBlob` puede seguir en `null`.
- **Impacto real en campo:** El cliente firma, el técnico retrocede un paso para corregir un número de serie o gira el teléfono para mostrarle la pantalla, y la firma desaparece visualmente aunque el badge dice "Firma capturada". Si el técnico vuelve a tocar el lienzo pensando que no quedó grabada, sobrescribe la firma legítima del cliente con un punto.
- **Solución técnica concreta:**
  1. Elevar los puntos vectoriales de firma (`PointGroup[]` de `sigRef.current.toData()`) o mantener la vista previa `<img>` de `signatureBlob` cuando exista firma previa, con botón explícito `"Volver a firmar"`.
  2. Pasar `clearOnResize={false}` a `<SignatureCanvas>`, guardar `toData()` antes de redimensionar, reescalar canvas con `window.devicePixelRatio` y restaurar los trazos escalados proporcionalmente con `fromData()`.
  3. Exponer una promesa o `flushSignature()` síncrona vía `canvas.toDataURL('image/png')` / `await` antes de ejecutar `handleSave`, evitando perder la firma por carrera asíncrona.

#### C-03 · Condición de carrera en `syncNow()`, estado falso `status: 'SYNCED'` y confirmación ambigua (Servidor vs Cola Local)
- **Ubicación:** `frontend/src/pages/NewServiceLogPage.tsx:260, 304-309, 899`; `frontend/src/hooks/useSyncQueue.ts:293-295`
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #9 (Reconocer, diagnosticar y recuperarse de errores) · **Eje 2 (Offline-First y cola de sincronización)**
- **Qué ocurre:**
  1. En `NewServiceLogPage.tsx:260`, una bitácora sin firma se guarda localmente con `status: 'SYNCED'` (etiquetada `"Sincronizada"` en `types/index.ts:289`), aunque `syncStatus` es `'PENDING'` y todavía no ha tocado el servidor.
  2. En `NewServiceLogPage.tsx:305-309`, `void syncNow()` se dispara sin `await` y navega inmediatamente a `/logs/${logId}` sin toast ni estado de confirmación que distinga si se guardó **en el servidor** o **en la cola local**.
  3. En `useSyncQueue.ts:294`, si `syncingRef.current` ya está en `true` (por ejemplo, una sincronización automática en curso) cuando el técnico pulsa `"Guardar y Sincronizar"`, `syncNow()` hace `return` silencioso y **descarta la nueva sincronización**, dejando la bitácora recién creada atascada en `PENDING`.
- **Impacto real en campo:** El técnico pulsa `"Guardar y Sincronizar"`, ve la vista de detalle marcada como `"Sincronizada"` y abandona la sede creyendo que el acta llegó a oficinas centrales, cuando en realidad sigue varada en IndexedDB o falló con error 400/500.
- **Solución técnica concreta:**
  1. Usar `status: signatureBlob ? 'SIGNED' : 'DRAFT'` (o mostrar explícitamente el badge de `syncStatus`: `"Pendiente de envío"` / `"Error de envío"` por encima de `status` de negocio) hasta que el servidor confirme la carga.
  2. En `useSyncQueue.ts`, añadir `queuedResyncRef = useRef(false)`: si `syncNow()` se invoca mientras `syncingRef.current === true`, marcar `queuedResyncRef.current = true` y ejecutar una pasada adicional en el bloque `finally`.
  3. Mostrar feedback inequívoco al terminar `handleSave` (toast persistente o banner pasado por `location.state` a `/logs/:id`): *"Guardada en este dispositivo (cola offline). Se enviará automáticamente al recuperar señal"* vs *"Enviando al servidor…"* → *"Sincronizada en servidor (#correlativo)"*.

#### C-04 · Errores de sincronización (`syncError` y `lastSyncMessage`) completamente invisibles para el técnico
- **Ubicación:** `frontend/src/components/SyncStatusBadge.tsx:5, 17-64`; `frontend/src/components/Layout.tsx:163-181`; `frontend/src/hooks/useSyncQueue.ts:28, 349-355, 390-414`
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #9 (Ayudar a diagnosticar y recuperarse de errores) · **Eje 2 (Offline-First y cola de sincronización)**
- **Qué ocurre:**
  1. `SyncStatusBadge` ni siquiera lee `lastSyncMessage` y no es interactivo (no abre panel ni popover). Solo pinta un texto `"Error"` con un número y un atributo HTML `title` (inaccesible en pantallas táctiles).
  2. En el sidebar de escritorio (`Layout.tsx:163-181`), cuando `errorCount > 0`, el texto sigue diciendo `"{pendingCount} pendientes"` y `"Sincronización automática activa."` sin explicar qué falló. En móvil (`< lg`), ese bloque desaparece por completo.
  3. `useSyncQueue.ts:390-414` solo reintenta al dispararse `window.online`; si una subida falla por microcorte 4G ("lie-fi") o timeout mientras `navigator.onLine` permanece `true`, los elementos en `ERROR` quedan congelados indefinidamente hasta un toque manual.
- **Impacto real en campo:** Si una bitácora falla al subir (p. ej. cliente inactivo, foto rechazada o timeout de 30 s en zona de baja señal), el técnico jamás sabe cuál bitácora falló, por qué falló ni cómo resolverlo.
- **Solución técnica concreta:**
  1. Convertir `SyncStatusBadge` en un botón que abra un **Drawer / Panel de Cola Offline** accesible en móvil y escritorio, listando cada bitácora/asignación pendiente o con error, su motivo legible (`syncError`), y acciones `"Reintentar"` / `"Abrir bitácora"`.
  2. Corregir el copy del resumen en `Layout.tsx:175-181` cuando `errorCount > 0` (`"{errorCount} elemento(s) con error de sincronización"`).
  3. Agregar reintento automático con backoff exponencial (p. ej. 15 s, 45 s, 120 s) y sincronización al evento `document.visibilitychange` (`visible`) cuando haya elementos `PENDING`/`ERROR` y red disponible.

#### C-05 · Errores de validación invisibles fuera del viewport móvil y sin limpieza consistente ni bloqueo robusto contra doble envío
- **Ubicación:** `frontend/src/pages/NewServiceLogPage.tsx:198-235, 401-408, 780-783, 818, 862-903`
- **Heurística / Eje:** Heurística #5 (Prevención de errores) y #9 (Ayudar a reconocer y recuperarse de errores) · **Eje 4 (Validaciones y estabilidad)**
- **Qué ocurre:**
  1. El único `<div role="alert">` está al inicio de la página (`L401-L408`). En un móvil de `360px`–`430px`, cuando el técnico está al final del Paso 2 (diagnóstico) o Paso 3 (firma) y pulsa `"Siguiente"` o `"Guardar"` en la barra fija inferior, el error aparece **fuera de pantalla arriba del pliegue** sin `scrollIntoView` ni foco al campo inválido.
  2. Al corregir `signedByName` (`L818`), `error` nunca se limpia (a diferencia de `findings` en `L782`).
  3. `handleSave` (`L212`) no usa `useRef` guard (`savingRef`) contra doble toque rápido previo al re-render; además, mientras `saving === true`, los botones `"Anterior"` (`L863`), el stepper (`L369`) y `"Volver"` (`L321`) permanecen habilitados.
- **Impacto real en campo:** El técnico pulsa `"Guardar"` y aparentemente "no pasa nada" porque el error quedó arriba fuera de vista; insiste tocando varias veces o cree que la app se congeló. En casos de doble toque rápido, pueden generarse dos UUIDs distintos y duplicar la bitácora.
- **Solución técnica concreta:**
  1. Añadir validación inline campo por campo (`fieldErrors` con `aria-invalid` y `aria-describedby` debajo de Cliente, Diagnóstico y Nombre de firmante) + `scrollIntoView({ behavior: 'smooth', block: 'center' })` + `.focus()` automático al primer campo con error.
  2. Proteger `handleSave` con `savingRef.current` además de `saving`, y deshabilitar `"Anterior"`, stepper y `"Volver"` durante la transacción de guardado.
  3. Limpiar el error específico en cuanto el usuario edita el campo correspondiente (`selectedClient`, `findings`, `signedByName`).

---

### Alto

#### A-01 · Auto-zoom forzado en iOS Safari (`font-size < 16px`) y objetivos táctiles por debajo de `44px` en todo el flujo
- **Ubicación:** `frontend/src/index.css:56, 61, 86, 123, 161`; `design.md:29`; `frontend/src/pages/NewServiceLogPage.tsx:324, 374, 430, 441, 682, 733, 754, 759`; `frontend/src/components/CameraCapture.tsx:140, 223, 234, 249`; `frontend/src/components/SignaturePad.tsx:144`; `frontend/src/components/ClientFormModal.tsx:133`; `frontend/src/components/SyncStatusBadge.tsx:35, 78`
- **Heurística / Eje:** Heurística #7 (Flexibilidad y eficiencia de uso) y #4 (Consistencia y estándares) · **Eje 1 (Ergonomía móvil)**
- **Qué ocurre:**
  1. `.field-input` define `font-size: var(--text-sm)` (`14px`) y varios inputs/selects usan `text-xs` (`12px`, `NewServiceLogPage.tsx:754`, `CameraCapture.tsx:234, 249`). En iOS Safari, enfocar cualquier input `< 16px` activa auto-zoom del viewport, descuadrando la barra fija inferior y el stepper.
  2. La altura mínima global de controles es `40px` (`index.css`), y más de 10 controles críticos en campo son aún más pequeños: etiquetas de foto (`~26px`), botón eliminar punto de checklist (`~26px`), cerrar modal (`~28px`), eliminar foto y limpiar firma (`~30px`), botones de actualizar/nuevo cliente/marcar todo (`~30px`), stepper y SyncStatusBadge (`36px`).
- **Impacto real en campo:** Capturar datos con una mano, de pie o con guantes en un iPhone/Android de `360px` provoca toques fallidos constantes, borrados accidentales y pérdida de contexto por zoom automático en cada campo.
- **Solución técnica concreta:**
  1. En `index.css` (y `design.md`), elevar en `< 640px` `.field-input` a `font-size: 1rem` (`16px`) y `min-height: 44px`, y los botones `.btn-primary` / `.btn-secondary` / `.btn-danger` a `min-height: 44px` (`48px` para el CTA principal de la barra inferior).
  2. Eliminar todos los overrides `min-h-0 py-1.5` y `p-1.5` en botones interactivos móviles, garantizando área táctil mínima de `44px × 44px` (mediante padding o pseudo-área táctil).

#### A-02 · `CameraCapture` bloquea elegir fotos de la galería (`capture="environment"`), carece de validación de archivo y permite borrado irreversible de un toque
- **Ubicación:** `frontend/src/components/CameraCapture.tsx:45-92, 152-179, 200-227`
- **Heurística / Eje:** Heurística #3 (Control y libertad del usuario), #4 (Consistencia) y #5 (Prevención de errores) · **Eje 1 (Ergonomía móvil) y Eje 4 (Validaciones y estabilidad)**
- **Qué ocurre:**
  1. El botón dice `"Tomar o adjuntar fotografía"` (`L175`), pero el único `<input type="file">` tiene `capture="environment"` (`L156`), lo que en iOS y Android fuerza la cámara nativa e **impide adjuntar fotos existentes de la galería** (y no admite `multiple`).
  2. `handleFileChange` no valida `file.type.startsWith('image/')`, no limita el peso bruto previo a compresión (riesgo de OOM en móviles con fotos RAW/4K) ni verifica que `compressedBlob.size` cumpla el tope tras comprimir; tampoco diferencia error de permiso de cámara, formato no soportado (p. ej. HEIC) o fallo de compresión, ni ofrece botón `"Reintentar"`.
  3. El botón de eliminar (`L218-L226`, `~30px`) está sobre la esquina de la foto y **elimina permanentemente al primer toque** sin confirmación ni `"Deshacer"`. Tampoco existe vista ampliada (lightbox) para confirmar enfoque/nitidez de una placa de serie antes de irse.
- **Impacto real en campo:** El técnico que tomó fotos con su cámara nativa (por flash/macro) no puede adjuntarlas; o borra por accidente la única foto de "Antes" cuando el equipo ya fue armado de nuevo.
- **Solución técnica concreta:**
  1. Separar en dos botones táctiles (≥ 44px): **"Tomar foto"** (`<input type="file" accept="image/*" capture="environment">`) y **"Desde galería"** (`<input type="file" accept="image/*" multiple>` limitado a `maxPhotos - photos.length`).
  2. Validar formato (`image/jpeg`, `image/png`, `image/webp`, etc.), tamaño máximo bruto (p. ej. `20 MB`) y tamaño máximo comprimido (p. ej. `500 KB`), con mensajes accionables y sugerencia de usar galería si la cámara falla o fue denegada.
  3. Al eliminar una foto, mostrar toast con **"Deshacer"** (5 s) antes de descartar definitivamente el blob, y permitir tocar la miniatura para abrir vista previa ampliada.

#### A-03 · `ClientFormModal` se recorta sin scroll en móviles (`360px`–`430px`) con teclado abierto, sin guard offline ni `AbortController`
- **Ubicación:** `frontend/src/components/ClientFormModal.tsx:43-50, 54-94, 104-109, 139, 163`
- **Heurística / Eje:** Heurística #3 (Control y libertad) y #9 (Recuperación de errores) · **Eje 1 (Ergonomía móvil) y Eje 4 (Validaciones y estabilidad)**
- **Qué ocurre:**
  1. El contenedor del modal usa `overflow-hidden` (`L108`) sin `max-h-[90dvh]` ni `overflow-y-auto` en el cuerpo del formulario. Al abrirse en un móvil de `360px` (y especialmente con `autoFocus` en `L163` desplegando el teclado virtual de ~300px), el encabezado y los botones `"Cancelar"` / `"Crear cliente"` quedan recortados fuera de pantalla.
  2. Si se pierde señal con el modal ya abierto, no advierte el estado offline antes del envío ni ofrece `Reintentar`, y las llamadas `createClient`/`updateClient` no reciben `AbortSignal`.
  3. No bloquea el scroll del fondo (`body`) ni atrapa el foco del teclado (`focus trap`).
- **Impacto real en campo:** Un administrador en sitio intenta dar de alta un nuevo cliente desde Paso 1 en su celular y no puede alcanzar el botón `"Crear cliente"` con el teclado desplegado.
- **Solución técnica concreta:**
  1. Estructurar el modal como `flex max-h-[90dvh] flex-col` (o bottom sheet en `< 640px`), con header y footer fijos y `<form>` desplazable (`overflow-y-auto`), quitando `autoFocus` en dispositivos táctiles (`pointer: coarse`).
  2. Leer `isOnline` de `useSync()`: mostrar aviso inline si se pierde conexión dentro del modal y deshabilitar envío con explicación clara.
  3. Pasar `AbortController.signal` a `createClient`/`updateClient` y cancelar en cleanup al desmontar; añadir bloqueo de scroll del body y focus trap.

#### A-04 · `handleRefreshClients` falla en silencio (Promise sin `catch`), ausencia total de `AbortController` y deep-link `?assignment=` sin estado de carga/error
- **Ubicación:** `frontend/src/pages/NewServiceLogPage.tsx:62-71, 107-139, 166-174`; `frontend/src/hooks/useSyncQueue.ts:92-134`; `frontend/src/services/api.ts:175-190, 244-259`
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado) y #9 (Recuperación de errores) · **Eje 4 (Estabilidad y estados de carga/error)**
- **Qué ocurre:**
  1. `handleRefreshClients` (`NewServiceLogPage.tsx:166-174`) tiene `try/finally` **sin `catch`**: si la API falla o expira el timeout en campo, lanza una *unhandled promise rejection* sin mostrar error ni botón `"Reintentar"`.
  2. Ninguna función de `api.ts` (`fetchAllClients`, `fetchAllAssignments`, `fetchServiceLogs`, `createClient`, `updateClient`) acepta `AbortSignal`. Si el técnico cambia de vista mientras `fetchAllClients` recorre páginas (`while page <= 50`), las peticiones continúan en segundo plano y actualizan estado en componentes desmontados.
  3. Al abrir `/new?assignment=<id>` directamente (recarga de página o enlace directo sin `location.state`), `useLiveQuery` devuelve `undefined` inicialmente: no hay skeleton ni estado de error si la asignación no existe en caché; además, si `clients` aún no carga, `prefilledAssignmentIdRef` (`L110`) congela un cliente sintético sin `contactEmail` y nunca lo enriquece después.
- **Impacto real en campo:** El técnico pulsa `"Actualizar"` clientes con señal débil, el ícono deja de girar y no ocurre nada (sin aviso de fallo ni opción de reintentar). Al recargar una asignación abierta, los datos pueden tardar en aparecer o pisar lo que empezó a escribir.
- **Solución técnica concreta:**
  1. Agregar `signal?: AbortSignal` a `api.ts` y `refreshClients`/`refreshAssignments`, gestionando un `AbortController` en un `useRef` con cleanup al desmontar.
  2. Añadir `catch` en `handleRefreshClients` con banner inline de error + botón `"Reintentar"`.
  3. Mostrar estado de carga explícito cuando `assignmentParam` existe y `linkedAssignment === undefined` (distinguiendo "Cargando asignación…" de "No encontrada en caché local" con botón `"Sincronizar y reintentar"`).

#### A-05 · Botón de "Cerrar sesión" de un toque sin confirmación en cabecera móvil abarrotada (`360px`)
- **Ubicación:** `frontend/src/components/Layout.tsx:35-38, 220-272, 355-362`
- **Heurística / Eje:** Heurística #5 (Prevención de errores) y #8 (Diseño minimalista) · **Eje 1 (Ergonomía móvil) y Eje 2 (Offline-First)**
- **Qué ocurre:** En móvil (`360px`), la cabecera derecha apila `SyncStatusBadge` + botón sincronizar + `ThemeSwitcher` + botón `LogOut` (`32px × 32px`), dejando ~110px para el nombre de organización y usuario. Además, `LogOut` está duplicado en la barra inferior del técnico (`L355-L362`) y ejecuta `logout(false)` **inmediatamente sin confirmación**, incluso estando **offline**, con **bitácoras pendientes en cola** o **a mitad de `/new`**.
- **Impacto real en campo:** Un toque erróneo junto a "Sincronizar" o al cambiar tema en pleno llenado saca al técnico a `/login`. **Si está sin señal en campo, no puede volver a iniciar sesión** hasta recuperar red, quedando bloqueado de la app.
- **Solución técnica concreta:**
  1. Retirar el botón directo de `LogOut` de la cabecera móvil durante `/new` (o moverlo a un menú de perfil/avatar con confirmación).
  2. Exigir diálogo de confirmación antes de `logout()`, con advertencia explícita en rojo si `!isOnline` (*"Estás sin conexión: si cierras sesión no podrás volver a entrar hasta tener internet"*) o si `pendingCount > 0`.

#### A-06 · Contraste deficiente en modo oscuro dentro de `SignaturePad` y modificadores de opacidad rotos en Tailwind v3
- **Ubicación:** `frontend/src/components/SignaturePad.tsx:111, 124, 129-132`; `frontend/src/tokens.css:54, 56, 69`; `frontend/tailwind.config.js:8-26`; `frontend/src/components/ClientFormModal.tsx:104`
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #8 (Estética y legibilidad) · **Eje 3 (Consistencia visual y temas claro/oscuro)** *(Nota: superposición con accesibilidad de contraste WCAG AA — validar detalle completo con auditoría de accesibilidad).*
- **Qué ocurre:**
  1. En `.dark` (`tokens.css:69`), `--color-signature-canvas` se mantiene claro (`oklch(97.2% 0.006 85)`) para exportar PNG legibles, pero el placeholder `"Firme aquí con el dedo o stylus"` (`L124`) y `"Conformidad"` (`L130`) usan `text-muted`, que en `.dark` vale `oklch(71% 0.010 250)` (gris claro sobre fondo blanco: contraste ~2.0:1, casi ilegible bajo luz exterior). Además, `penColor="#14181f"` (`L111`) es un hex hardcodeado fuera de `tokens.css`.
  2. `tailwind.config.js` mapea los colores como `'var(--color-paper)'` sin `<alpha-value>` en Tailwind v3.4.16. En consecuencia, todas las clases con opacidad (`bg-paper/80` en `ClientFormModal.tsx:104`, `border-accent/40`, `border-bad/40`, `border-ok/30`, `ring-accent/40`) **pierden el canal alfa y se renderizan al 100% opacas** — el backdrop del modal tapa por completo el formulario detrás en lugar de atenuarlo.
- **Impacto real en campo:** En modo oscuro (muy usado en cuartos de máquinas o interiores), la guía del área de firma resulta casi invisible y el modal de nuevo cliente aparece sobre un fondo totalmente sólido que desorienta al usuario haciéndole creer que salió de la página.
- **Solución técnica concreta:**
  1. Definir tokens dedicados en `tokens.css` para la superficie fija del lienzo: `--color-signature-ink: oklch(19% 0.010 250);`, `--color-signature-muted: oklch(44% 0.012 250);`, `--color-signature-rule: oklch(72% 0.012 250);` (invariantes entre claro y oscuro) y leer `--color-signature-ink` para `penColor`.
  2. Actualizar `tailwind.config.js` usando `color-mix(in oklab, var(--color-...) calc(<alpha-value> * 100%), transparent)` (o función helper) para que `/80`, `/40`, `/30` funcionen realmente en ambos temas.

#### A-07 · `NewServiceLogPage.tsx` monolítico (~35 KB / 919 líneas) mezcla 6 responsabilidades y dispara re-renders completos al escribir
- **Ubicación:** `frontend/src/pages/NewServiceLogPage.tsx:1-919`
- **Heurística / Eje:** Heurística #8 (Diseño minimalista y claridad estructural) y estabilidad de rendimiento · **Eje 3 (Arquitectura UI y jerarquía visual)**
- **Qué ocurre:** Un solo componente concentra prellenado de asignaciones, búsqueda/alta/refresco de clientes, formulario de equipo, selector de tipo de servicio, checklist dinámico, captura multimedia/firma, validación multi-paso y transacción Dexie. Cada pulsación en `findings`, `workDone` o `caption` re-renderiza los 919 renglones completos (y combinándose con `CameraCapture.tsx:34-43`, revoca y recrea todos los `URL.createObjectURL` de las fotos en cada tecla).
- **Impacto real en campo:** En teléfonos Android de gama media/baja, escribir notas largas o pies de foto produce lag perceptible y parpadeo de miniaturas fotográficas, además de dificultar el mantenimiento seguro de validaciones y borradores.
- **Solución técnica concreta:**
  1. Extraer lógica de estado, borrador Dexie, validación y guardado a un hook `useServiceLogWizard`.
  2. Dividir la UI en subcomponentes enfocados: `WizardHeader`, `ClientEquipmentStep`, `ServiceChecklistStep`, `EvidenceSignatureStep` y `WizardFooterBar`.
  3. En `CameraCapture.tsx`, cachear las Object URLs en un `Map<string, string>` vía `useRef` (solo crear para IDs nuevos y revocar únicamente al eliminar o desmontar), eliminando el parpadeo en cada tecla.

---

### Medio

#### M-01 · Sin selector rápido de asignaciones pendientes al iniciar una bitácora desde `"Nueva"`
- **Ubicación:** `frontend/src/pages/NewServiceLogPage.tsx:62-71, 338-356, 411-527`
- **Heurística / Eje:** Heurística #6 (Reconocimiento antes que recuerdo) y #5 (Prevención de errores) · **Eje 1 (Velocidad de captura)**
- **Qué ocurre:** Si el técnico entra desde el botón destacado `"Nueva"` de la barra inferior (`Layout.tsx:321`) en lugar de ir primero a `"Agenda"`, `/new` no muestra sus asignaciones activas (`PENDING` / `IN_PROGRESS`) en caché local para vincularla con un toque.
- **Impacto real en campo:** El técnico captura manualmente cliente y equipo que ya estaban en su orden asignada, creando una bitácora desvinculada mientras la asignación queda abierta como `PENDING` para supervisión.
- **Solución técnica concreta:** Si `!linkedAssignment` y existen asignaciones locales del técnico en estado `PENDING`/`IN_PROGRESS`, mostrar en Paso 1 un bloque colapsable `"¿Atiendes una asignación programada?"` con chips/tarjetas de un toque que prellenan todo el formulario.

#### M-02 · Jerga técnica de desarrollo expuesta al técnico en campo (`asset_tag`, `IndexedDB`) y posible fuga de HTML/inglés en `extractApiError`
- **Ubicación:** `frontend/src/pages/NewServiceLogPage.tsx:422, 592`; `frontend/src/components/Layout.tsx:179`; `frontend/src/services/api.ts:135-152`
- **Heurística / Eje:** Heurística #2 (Coincidencia entre el sistema y el mundo real) y #9 (Mensajes de error claros) · **Eje 3 y Eje 4**
- **Qué ocurre:**
  1. `NewServiceLogPage.tsx:592` muestra `"Etiqueta / Activo (asset_tag)"`; `L422` dice `"Catálogo sincronizado en IndexedDB..."`; `Layout.tsx:179` dice `"IndexedDB sincronizada con el servidor"`.
  2. `api.ts:135-136` devuelve cualquier `data` tipo `string` tal cual — si Nginx/Cloudflare responde con una página HTML `502 Bad Gateway`, el alerta imprime código HTML crudo al usuario. Además, `L146` expone nombres de campos crudos de DRF (`signed_by_name: ...`).
- **Impacto real en campo:** Genera desconfianza y confusión en personal no técnico cuando ocurre un fallo de servidor o al leer etiquetas del formulario.
- **Solución técnica concreta:**
  1. Reemplazar por lenguaje operativo: `"Etiqueta o número de activo"`, `"Catálogo guardado en este dispositivo para uso sin señal"` y `"Datos locales sincronizados con el servidor"`.
  2. En `extractApiError`, descartar strings HTML (`/<[a-z][\s\S]*>/i.test(data)`) devolviendo `"El servidor no respondió correctamente (HTTP 502). Intenta de nuevo en unos momentos."` y mapear nombres de campo conocidos a etiquetas en español.

#### M-03 · Inconsistencia visual de campos opcionales, hover nulo en lista de clientes y acoplamiento de `text-accent-ink` en estados `ok`/`bad`/`cool`
- **Ubicación:** `frontend/src/pages/NewServiceLogPage.tsx:498, 510, 535-620, 717`; `frontend/src/components/CameraCapture.tsx:223`; `frontend/src/components/SyncStatusBadge.tsx:55, 58`
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) · **Eje 3 (Consistencia visual y tokens)**
- **Qué ocurre:**
  1. En Paso 1 (`L535-L620`), solo `"Ubicación en sitio (opcional)"` indica ser opcional, sugiriendo erróneamente que Marca, Modelo, Serie y Activo son obligatorios cuando ninguno lo es.
  2. La lista de clientes (`L498`) tiene fondo `bg-paper-3` y cada botón de cliente (`L510`) define `hover:bg-paper-3`, produciendo **cero cambio visual** al pasar el cursor o interactuar.
  3. Los chips/iconos sobre `bg-ok`, `bg-bad` y `bg-cool` usan `text-accent-ink` (token exclusivo del color de acento ámbar) en lugar de tokens propios de tinta sobre estado.
- **Impacto real en campo:** Los técnicos pierden tiempo rellenando campos de equipo que no aplican (p. ej. un levantamiento) o dudan si un cliente es seleccionable en escritorio/tablet.
- **Solución técnica concreta:**
  1. Añadir subtítulo `"Opcional — completa solo lo que aplique al equipo"` en el encabezado `Datos del equipo` y marcar exclusivamente los campos obligatorios con `*` + leyenda clara.
  2. Cambiar el fondo de los ítems de lista a `bg-paper-2 hover:bg-paper-3 active:bg-accent-soft` dentro de un contenedor `border border-rule`.
  3. Definir tokens explícitos `--color-ok-ink`, `--color-bad-ink`, `--color-cool-ink` en `tokens.css` para ambos temas.

#### M-04 · Scroll anidado en lista de clientes, barra fija inferior en conflicto con teclado virtual y doble padding inferior
- **Ubicación:** `frontend/src/pages/NewServiceLogPage.tsx:318, 498, 860-905`; `frontend/src/components/Layout.tsx:277`
- **Heurística / Eje:** Heurística #7 (Eficiencia de uso) y #8 (Diseño minimalista) · **Eje 1 (Ergonomía móvil)**
- **Qué ocurre:**
  1. La lista de clientes (`max-h-60 overflow-y-auto` en `L498`) crea un contenedor con scroll dentro de una página con scroll, generando trampas táctiles en pantallas de `360px` cuando hay decenas de clientes.
  2. La combinación de `Layout.tsx:277` (`pb-28`) y `NewServiceLogPage.tsx:318` (`pb-20`) suma `192px` de espacio muerto al final de cada paso; al mismo tiempo, en Paso 1 el `<div />` vacío (`L872`) introduce un margen izquierdo asimétrico de `12px` antes del botón `"Siguiente"`.
  3. Cuando el teclado virtual se abre en Paso 2 o 3, `fixed bottom-0` puede solapar el textarea activo en algunos navegadores móviles.
- **Impacto real en campo:** Fricción al desplazar el catálogo de clientes con el pulgar y sensación de interfaz cortada o desalineada al escribir hallazgos.
- **Solución técnica concreta:**
  1. Limitar la lista visible inicial (p. ej. 6 clientes recientes/frecuentes + botón `"Ver todos"` o búsqueda filtrada sin contenedor `max-h-60` atrapado) o añadir cabecera sticky de búsqueda.
  2. Eliminar `pb-20` duplicado en `NewServiceLogPage` (centralizar el clearance en `Layout` o en la propia página) y quitar el `<div />` vacío cuando `step === 1`.
  3. Añadir `scroll-margin-bottom: 96px` a `.field-input` y usar `env(keyboard-inset-height, 0px)` / `sticky bottom-0` donde aplique para que el campo enfocado nunca quede tapado por la barra inferior.

#### M-05 · Advertencia faltante cuando hay nombre de firmante sin trazo de firma y ausencia de límites de longitud en textareas
- **Ubicación:** `frontend/src/pages/NewServiceLogPage.tsx:225-229, 776-805`; `frontend/src/components/SignaturePad.tsx:82-101`
- **Heurística / Eje:** Heurística #5 (Prevención de errores) · **Eje 4 (Validaciones)**
- **Qué ocurre:** Si el técnico prellenó automáticamente `signedByName` (desde el contacto del cliente en `L137` o `L506`) y olvida pedirle la firma antes de guardar, la bitácora se guarda sin firma y con `signedByName` poblado, sin aviso preventivo. Además, `findings` y `workDone` no tienen `maxLength` ni contador visible.
- **Impacto real en campo:** El técnico cierra la visita creyendo que la firma ya se incluyó porque vio el nombre del contacto lleno, y debe volver con el cliente a recabarla.
- **Solución técnica concreta:** En el resumen previo de Paso 3 (`L825-L855`), incluir un indicador explícito de firma (`Firma: Capturada` en verde vs `Sin firma — se guardará pendiente de firma` en ámbar) y aclarar que el nombre se prellenó del contacto; añadir `maxLength` alineados al backend con contador sutil cerca del límite.

---

### Bajo

#### B-01 · Tokens de z-index (`--z-*`) definidos en `tokens.css` pero ignorados en componentes
- **Ubicación:** `frontend/src/tokens.css:9`; `frontend/src/components/Layout.tsx:77, 219, 288`; `frontend/src/pages/NewServiceLogPage.tsx:860`; `frontend/src/components/ClientFormModal.tsx:104`
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) · **Eje 3 (Consistencia con `tokens.css`)**
- **Qué ocurre:** `tokens.css:9` establece una escala ordenada (`--z-sticky: 200`, `--z-sticky-nav: 300`, `--z-modal: 400`, `--z-toast: 500`), pero todos los componentes usan clases literales `z-20`, `z-30`, `z-50`.
- **Impacto real en campo:** Riesgo de colisiones de capas cuando se incorporen toasts de confirmación, lightbox de fotos o drawer de cola offline sobre la barra fija inferior.
- **Solución técnica concreta:** Mapear `zIndex` en `tailwind.config.js` a los tokens `--z-*` y reemplazar `z-20`/`z-30`/`z-50` por `z-sticky`, `z-sticky-nav`, `z-modal` y `z-toast`.

#### B-02 · Claves basadas en índice en el checklist dinámico y borrado de punto personalizado sin confirmación/foco
- **Ubicación:** `frontend/src/pages/NewServiceLogPage.tsx:700, 728-737`
- **Heurística / Eje:** Heurística #3 (Control y libertad) · **Eje 4 (Estabilidad UI)**
- **Qué ocurre:** Cada ítem del checklist usa `key={`${item.label}-${idx}`}` y permite eliminar puntos personalizados con un botón de `26px` sin confirmación ni soporte para editar el texto o evitar duplicados vacíos/repetidos.
- **Impacto real en campo:** Riesgo menor de re-render inconsistente al eliminar ítems intermedios y borrado accidental por botón diminuto.
- **Solución técnica concreta:** Asignar un `id` estable opcional o basado en orden de creación a los ítems personalizados en estado local y ampliar el botón de eliminar a `44px × 44px` con feedback visual claro.

#### B-03 · Sincronización redundante del catálogo completo de clientes en cada `syncNow()`
- **Ubicación:** `frontend/src/hooks/useSyncQueue.ts:92-106, 302-306`
- **Heurística / Eje:** Heurística #7 (Eficiencia de uso) · **Eje 2 (Rendimiento Offline-First)**
- **Qué ocurre:** Cada vez que el técnico guarda una bitácora online y dispara `syncNow()`, el Paso 1 descarga **todas las páginas de clientes** (`fetchAllClients`) y ejecuta `db.clients.clear()` + `bulkPut` **antes** de subir la bitácora recién creada (`Paso 2`).
- **Impacto real en campo:** En conexiones 3G lentas con muchos clientes, retrasa innecesariamente la subida de la bitácora recién capturada y consume datos móviles repetidamente.
- **Solución técnica concreta:** Invertir el orden en `syncNow()` (**primero subir bitácoras y asignaciones pendientes**, luego refrescar catálogos) y aplicar un TTL mínimo (p. ej. 5 minutos) a `refreshClients()` salvo refresco manual explícito.

---

## 3. Plan de Refactorización por Fases

### Fase 1 — Estabilidad Offline, Validaciones y Prevención de Pérdida de Datos *(Bloqueante / Prioridad Máxima)*
**Objetivo:** Garantizar cero pérdida de datos en campo, sincronización determinista y feedback inequívoco de estado y errores.

| Tarea | Hallazgos cubiertos | Archivos involucrados |
| :--- | :--- | :--- |
| 1.1 Crear tabla `serviceLogDrafts` en Dexie (v3) y autoguardado con debounce + recuperación/descarte en `/new`. | C-01 | `indexedDb.ts`, `NewServiceLogPage.tsx` (o nuevo hook `useServiceLogDraft.ts`) |
| 1.2 Agregar protección `isDirty` (`beforeunload` + `useBlocker`) y confirmación al cerrar sesión si está offline, hay cola pendiente o formulario sucio. | C-01, A-05 | `NewServiceLogPage.tsx`, `Layout.tsx` |
| 1.3 Corregir `SignaturePad`: `clearOnResize={false}`, preservación de trazos ante resize/rotación/cambio de paso, `devicePixelRatio` y exportación síncrona/awaited antes de guardar. | C-02 | `SignaturePad.tsx`, `NewServiceLogPage.tsx` |
| 1.4 Corregir ciclo de guardado y cola: `queuedResyncRef` en `useSyncQueue`, priorizar subida antes que `refreshClients` con TTL, no asignar `status: 'SYNCED'` offline, añadir `visibilitychange` + backoff y toast/banner claro "En servidor" vs "En cola local". | C-03, C-04, B-03 | `useSyncQueue.ts`, `NewServiceLogPage.tsx` |
| 1.5 Panel/Drawer de Cola Offline accesible desde `SyncStatusBadge` en móvil y escritorio mostrando `syncError`, `lastSyncMessage` y reintento por elemento. | C-04 | `SyncStatusBadge.tsx`, `Layout.tsx` |
| 1.6 Validación inline por campo con `scrollIntoView` + foco, `savingRef` anti-doble envío, bloqueo de navegación durante `saving`, `catch` + `Reintentar` en `handleRefreshClients` y `AbortController` en `api.ts` / cargas. | C-05, A-04, M-02 | `NewServiceLogPage.tsx`, `api.ts`, `useSyncQueue.ts`, `ClientFormModal.tsx` |

**Criterio de verificación Fase 1:**
- Simular modo offline, llenar los 3 pasos (con foto y firma), recargar la página → el borrador completo se recupera intacto.
- Volver de Paso 3 a Paso 1 y rotar el viewport (`360×800` ↔ `800×360`) → la firma permanece visible y exporta PNG válido.
- Guardar sin red y guardar con sincronización concurrente activa → nunca pierde la bitácora, muestra claramente si quedó en cola local o sincronizada, y los errores muestran detalle + botón `Reintentar`.

---

### Fase 2 — Ergonomía Móvil, Modularización y Jerarquía Visual
**Objetivo:** Optimizar la captura con una mano en `360px`–`430px` y descomponer el archivo monolítico para rendimiento y claridad.

| Tarea | Hallazgos cubiertos | Archivos involucrados |
| :--- | :--- | :--- |
| 2.1 Refactorizar `NewServiceLogPage.tsx` (919 líneas) en `useServiceLogWizard` + 5 subcomponentes (`WizardHeader`, `ClientEquipmentStep`, `ServiceChecklistStep`, `EvidenceSignatureStep`, `WizardFooterBar`). | A-07, B-02 | `NewServiceLogPage.tsx` → `frontend/src/features/service-log-wizard/*` |
| 2.2 Mejorar `CameraCapture`: separar botones **"Tomar foto"** (`capture="environment"`) y **"Galería"** (`multiple`), validar MIME/tamaño bruto y comprimido, cachear Object URLs por ID (sin parpadeo), añadir lightbox de verificación y "Deshacer" al borrar. | A-02, A-07 | `CameraCapture.tsx` |
| 2.3 Hacer `ClientFormModal` responsive en móvil (`max-h-[90dvh]`, scroll interno, footer fijo, sin `autoFocus` táctil, aviso offline, focus trap y scroll lock). | A-03 | `ClientFormModal.tsx` |
| 2.4 Añadir selector rápido de asignaciones pendientes en Paso 1 cuando se entra a `/new` sin `?assignment=`, simplificar scroll de clientes y corregir simetría/padding de la barra inferior. | M-01, M-04, M-05 | `ClientEquipmentStep`, `EvidenceSignatureStep`, `WizardFooterBar`, `Layout.tsx` |
| 2.5 Limpiar cabecera móvil en `360px` (evitar colisión de `LogOut` junto a `SyncStatusBadge` y `ThemeSwitcher`). | A-05 | `Layout.tsx` |

**Criterio de verificación Fase 2:**
- Completar una bitácora real en emulación `360×740` y `390×844` (iOS/Android) en menos de 60 segundos con una sola mano, adjuntando tanto foto de cámara como de galería y creando un cliente en modal con teclado virtual simulado sin recortes.

---

### Fase 3 — Estados Vacíos/Error, Temas (Claro/Oscuro) y Pulido Táctil
**Objetivo:** Cumplir estrictamente `design.md`/`tokens.css` en ambos temas y llevar todos los controles a estándar táctil móvil.

| Tarea | Hallazgos cubiertos | Archivos involucrados |
| :--- | :--- | :--- |
| 3.1 Corregir `tailwind.config.js` con `color-mix` + `<alpha-value>` para habilitar `/80`, `/40`, `/30` en CSS vars, y mapear `--z-*` a `zIndex`. | A-06, B-01 | `tailwind.config.js`, `tokens.css`, `ClientFormModal.tsx`, `Layout.tsx`, `NewServiceLogPage.tsx` |
| 3.2 Corregir contraste en modo oscuro de `SignaturePad` (tokens dedicados `--color-signature-ink`/`muted`/`rule`), añadir `--color-ok-ink`/`bad-ink`/`cool-ink` y corregir hover en lista de clientes. | A-06, M-03 | `tokens.css`, `SignaturePad.tsx`, `SyncStatusBadge.tsx`, `CameraCapture.tsx`, `ClientEquipmentStep` |
| 3.3 Estándar táctil móvil: inputs `16px` en `< 640px` (cero auto-zoom iOS), targets `≥ 44px` en todos los botones/pills/iconos de captura y limpieza de copy técnico (`asset_tag`, `IndexedDB`) + estado de carga/error para `?assignment=`. | A-01, A-04, M-02, M-03 | `index.css`, `design.md`, componentes de captura, `Layout.tsx` |

**Criterio de verificación Fase 3:**
- Inspección visual en modo claro y modo oscuro (`360px`, `430px` y `1280px`): contraste ≥ 4.5:1 en `SignaturePad`, backdrop translúcido en `ClientFormModal`, cero auto-zoom en iOS, cero targets `< 44px` en móvil y cero jerga técnica en copy visible.

---

## 4. Matriz de Trazabilidad (Hallazgo → Fase)

| ID | Severidad | Eje | Heurística Nielsen | Fase |
| :---: | :---: | :---: | :--- | :---: |
| **C-01** | Crítico | Eje 2 | #5 Prevención de errores · #3 Control y libertad | Fase 1 |
| **C-02** | Crítico | Eje 1 | #1 Visibilidad del estado · #5 Prevención de errores | Fase 1 |
| **C-03** | Crítico | Eje 2 | #1 Visibilidad del estado · #9 Recuperación de errores | Fase 1 |
| **C-04** | Crítico | Eje 2 | #1 Visibilidad del estado · #9 Recuperación de errores | Fase 1 |
| **C-05** | Crítico | Eje 4 | #5 Prevención de errores · #9 Recuperación de errores | Fase 1 |
| **A-01** | Alto | Eje 1 | #7 Eficiencia de uso · #4 Consistencia y estándares | Fase 3 |
| **A-02** | Alto | Eje 1 / 4 | #3 Control y libertad · #4 Consistencia · #5 Prevención | Fase 2 |
| **A-03** | Alto | Eje 1 / 4 | #3 Control y libertad · #9 Recuperación de errores | Fase 2 |
| **A-04** | Alto | Eje 4 | #1 Visibilidad del estado · #9 Recuperación de errores | Fase 1 / 3 |
| **A-05** | Alto | Eje 1 / 2 | #5 Prevención de errores · #8 Diseño minimalista | Fase 1 / 2 |
| **A-06** | Alto | Eje 3 | #4 Consistencia y estándares · #8 Estética/legibilidad | Fase 3 |
| **A-07** | Alto | Eje 3 | #8 Diseño minimalista (arquitectura y rendimiento) | Fase 2 |
| **M-01** | Medio | Eje 1 | #6 Reconocimiento antes que recuerdo · #5 Prevención | Fase 2 |
| **M-02** | Medio | Eje 3 / 4 | #2 Coincidencia con el mundo real · #9 Errores claros | Fase 1 / 3 |
| **M-03** | Medio | Eje 3 | #4 Consistencia y estándares | Fase 3 |
| **M-04** | Medio | Eje 1 | #7 Eficiencia de uso · #8 Diseño minimalista | Fase 2 |
| **M-05** | Medio | Eje 4 | #5 Prevención de errores | Fase 2 |
| **B-01** | Bajo | Eje 3 | #4 Consistencia y estándares | Fase 3 |
| **B-02** | Bajo | Eje 4 | #3 Control y libertad | Fase 2 |
| **B-03** | Bajo | Eje 2 | #7 Eficiencia de uso | Fase 1 |
