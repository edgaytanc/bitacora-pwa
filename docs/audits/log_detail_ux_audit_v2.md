# Re-Auditoría UX/UI Heurística de Verificación (v2) — Detalle de Bitácora y Generación de PDF

**Fecha:** 2026-12-09  
**Línea base:** `docs/audits/log_detail_ux_audit.md` (puntaje inicial: **5.1 / 10**)  
**Alcance verificado:** Fases 1, 2 y 3 implementadas sobre diseño/tokens (`design.md`, `tokens.css`, `base.css`, `index.css`, `Layout.tsx`), vista modular de detalle (`LogDetailPage.tsx`, `useLogDetail.ts`, `useLogDetailActions.ts`, `components/log-detail/*`, `StatusBadges.tsx`, `SignaturePad.tsx`) y capa Offline-First/API/PDF (`useSyncQueue.ts`, `indexedDb.ts`, `api.ts`).  
**Modalidad:** Solo lectura (sin modificaciones al código fuente).

---

## 1. Resumen Ejecutivo — Antes vs. Después

Tras implementar las Fases 1, 2 y 3, el módulo de **Detalle de Bitácora y Generación de PDF** pasó de un puntaje global de **5.1 / 10** a **9.0 / 10** (**+3.9 puntos**): **14 de los 15 hallazgos originales están completamente resueltos** y **1 queda en estado parcial (`A-04`)** debido a una regresión concreta detectada en esta verificación (`N-01` en `LogSignatureSection.tsx:58`), junto con dos mejoras menores (`N-02` y `N-03`).

### Tabla comparativa de puntajes (1–10)

| Eje crítico de evaluación | Antes (v1) | Después (v2) | Variación | Estado actual |
| :--- | :---: | :---: | :---: | :--- |
| **1. Escaneabilidad del reporte técnico, evidencias y firma (`360px`–`430px` y escritorio)** | 6.0 / 10 | **9.3 / 10** | **+3.3** | Muy sólido: badges duales negocio/sync, 4 KPIs rebalanceados, equipo sin celda huérfana, checklist sin `line-through` + `note`, galería `grid-cols-2` + `"Local"`, Lightbox portal `z-modal` con prev/next y captions multilínea, fallback de firma offline. |
| **2. Acciones críticas (PDF, firma diferida, sincronización manual y control de estado)** | 4.5 / 10 | **8.4 / 10** | **+3.9** | Sólido pero frenado por `N-01` (bloqueo de firma diferida cuando `signedByName` viene prellenado sin imagen). Resto sólido: confirmación `CLOSED`, PDF con `extractBlobApiError`/`AbortSignal`/`"Generando PDF…"`, `NotifyReportModal`, guards `useRef`, `syncSingleLog` tipado y `try/catch` separado. |
| **3. Jerarquía visual, consistencia con `design.md`/`tokens.css` y modularización** | 5.5 / 10 | **9.1 / 10** | **+3.6** | Muy sólido: 12 subcomponentes + `formatters.ts` + 2 hooks + `mapRemoteLogToLocal` centralizado, `LogActionBar` agrupado, targets `≥ 44px`, `max-w-none` en 14 encabezados, tokens OKLCH + `.measured`; margen menor en `N-02` (portal/scroll-lock en modales). |
| **4. Estados de carga, vacíos, errores y estabilidad Offline-First** | 4.5 / 10 | **9.2 / 10** | **+4.7** | Muy sólido: centinela `resolved` en Dexie, `AbortController` end-to-end, 4 estados dedicados con `Reintentar`, `LogDetailSkeleton` sin CLS, `useBlobUrls` + `SignaturePad` sin fugas de `ObjectURL`, limpieza en unmount; ventana menor en `N-03`. |
| **Promedio global** | **5.1 / 10** | **9.0 / 10** | **+3.9** | **Apto para campo y oficina tras aplicar hotfix puntual de `N-01` (1 línea).** |

---

## 2. Matriz de Estado de los 15 Hallazgos Originales

| ID | Severidad original | Estado v2 | Evidencia verificada (`archivo:línea`) | Observaciones |
| :---: | :---: | :---: | :--- | :--- |
| **C-01** | Crítico | **Resuelto** | `CloseLogConfirmModal.tsx:16-146`; `LogActionBar.tsx:177-194`; `LogDetailPage.tsx:221-231, 431-444` | Modal `z-modal` con cierre por `Escape`/backdrop, alerta `role="alert"` si `!hasSignature`, aviso `!isOnline`, error inline `submitError` y botón de cierre deshabilitado durante edición/firma. *(Ver mejora menor `N-02`).* |
| **C-02** | Crítico | **Resuelto** | `useSyncQueue.ts:32, 442-471`; `useLogDetailActions.ts:14-33, 144-366` | `syncSingleLog` retorna `'synced' \| 'queued' \| 'offline' \| 'not_found'`; `try/catch` de IndexedDB separado del de red con mensajes duales y banner informativo `info` para `'queued'`/`'offline'`. *(Ver nota menor `N-03`).* |
| **C-03** | Crítico | **Resuelto** | `api.ts:159-242, 460-477`; `useLogDetailActions.ts:82-118`; `LogActionBar.tsx:106-125, 200-205` | `extractBlobApiError` lee y parsea JSON/texto dentro de `Blob` en errores HTTP; `downloadServiceLogPdf` valida `size > 0 && type.includes('pdf')` y acepta `AbortSignal`; label `"Generando PDF…"` + nota contextual visible en móvil cuando PDF/Correo están bloqueados. |
| **C-04** | Crítico | **Resuelto** | `useLogDetail.ts:138-250, 297-305`; `LogDetailEmptyStates.tsx:12-117`; `LogDetailPage.tsx:91-112, 243-265` | Centinela `{ resolved: true, id, log }` en `useLiveQuery`, `AbortController` en `fetchServiceLogById`, recarga reactiva con `isOnline`, reset completo al cambiar `:id` y 4 estados dedicados (`loading`, `offline_uncached`, `not_found`, `network_error` con botón **`Reintentar`**). |
| **A-01** | Alto | **Resuelto** | `PhotoLightboxModal.tsx:15-169`; `LogPhotoGallery.tsx:21-56` | `createPortal(..., document.body)` con `z-modal bg-ink/70 backdrop-blur-[1px]` (nunca queda debajo de header/sidebar/bottom nav), indexado por `activeIndex` sobre `displayPhotos`, botones Prev/Next `≥ 44×44px`, teclado (`Escape`/`ArrowLeft`/`ArrowRight`), contador `N / M`, caption completo multilínea (`break-words`), scroll lock, restauración de foco y chip `"Local"` en galería `grid-cols-2 sm:grid-cols-3`. |
| **A-02** | Alto | **Resuelto** | `StatusBadges.tsx:45-121`; `LogDetailHeader.tsx:54-55`; `LogSyncBanner.tsx:26-173` | Chips independientes `LogBusinessStatusBadge` (`Borrador`/`Sin firma`/`Firmada`/`Cerrada`) + `LogSyncStateBadge` (`En servidor`/`Pendiente de subir`/`Sincronizando…`/`Error al subir`), preservando `LogStatusBadge` para listados, y banner único `LogSyncBanner` sin duplicación. |
| **A-03** | Alto | **Resuelto** | `useLogDetail.ts:40-120, 259-260, 276-295`; `SignaturePad.tsx:158-170`; `LogDetailPage.tsx:88, 423-429` | Creación y revocación de `URL.createObjectURL` en `useEffect` (`useBlobUrls`, `useSingleBlobUrl`, `previewUrl`), reutilización por blob, revocación de URLs PDF en unmount y lightbox indexado sin snapshot URL. |
| **A-04** | Alto | **Parcial** | `LogSignatureSection.tsx:58, 129, 172, 213-269`; `SignaturePad.tsx:105-125, 405-417`; `LogEditPanel.tsx:38-147`; `useLogDetailActions.ts:53-56, 232-256` | Guards `useRef` antes del primer `await`, `helperText`, validación inline con foco y confirmación al descartar/alternar están completos, **pero ver regresión `N-01`**: `hasExistingSignature = Boolean(signatureSrc || signedByName)` bloquea la apertura del panel de firma y oculta `"Recabar firma ahora"` cuando un borrador `DRAFT` tiene `signedByName` prellenado sin imagen de firma. |
| **A-05** | Alto | **Resuelto** | `NotifyReportModal.tsx:17-182`; `useLogDetail.ts:253-257`; `useLogDetailActions.ts:120-142`; `LogDetailPage.tsx:233-241, 446-458` | Modal `z-modal` precargado con `contactEmail` del cliente desde Dexie, validación de formato, destinatario alternativo, confirmación con destinatario y error inline `submitError`. *(Ver mejora menor `N-02`).* |
| **A-06** | Alto | **Resuelto** | `indexedDb.ts:219-246`; `useSyncQueue.ts:7, 222`; `useLogDetail.ts`; `useLogDetailActions.ts`; `components/log-detail/*` (13 archivos); `LogDetailPage.tsx:1-461` | `mapRemoteLogToLocal` centralizado en `indexedDb.ts`, lógica extraída a 2 hooks y UI modularizada en 12 componentes + `formatters.ts`; `LogDetailPage.tsx` bajó de 1,115 a 461 líneas (-59%). |
| **M-01** | Medio | **Resuelto** | `LogDetailHeader.tsx:37`; `LogSyncBanner.tsx:69`; `LogActionBar.tsx:92, 100-198`; `LogEditPanel.tsx:73, 99, 109`; `LogSignatureSection.tsx:121, 145, 195, 205, 264`; `PhotoLightboxModal.tsx:113, 126, 143`; `LogAuditSidebar.tsx:123` | Todos los targets táctiles cumplen `≥ 44px` en `< 640px` y `LogActionBar` separa **Documento** vs **Gestión del servicio** (con `Firmar` destacado en `bg-ok` cuando falta firma). |
| **M-02** | Medio | **Resuelto** | `LogDetailHeader.tsx:60-121`; `LogTechnicalSummary.tsx:66-82, 97-168`; `LogPhotoGallery.tsx:21` | 4 KPIs rebalanceados (Estado de firma, Duración/Cierre, Checklist, Evidencia), `sm:last:odd:col-span-2` en equipo, aviso discreto para `workDone` vacío, checklist sin `line-through` + etiqueta `"No realizado"` + `item.note`, y galería `grid-cols-2 sm:grid-cols-3`. |
| **M-03** | Medio | **Resuelto** | `LogTechnicalSummary.tsx:43, 62, 89, 98, 117`; `LogEditPanel.tsx:65`; `LogSignatureSection.tsx:111, 132-159`; `LogActionBar.tsx:58-64, 77-96`; `LogSyncBanner.tsx:54` | `max-w-none` en los 14 `<h1>`/`<h2>` del módulo, `text-signature-ink` + fallback `signatureLoadError` con `"Reintentar"` en firma offline, `actionMessage` con `role="alert"`/`"status"`, botón `X` (`44px`) y auto-cierre solo para `'ok'`, y `.measured` en correlativo del banner. |
| **M-04** | Medio | **Resuelto** | `LogDetailSkeleton.tsx:1-138`; `LogDetailPage.tsx:243-245`; `useLogDetail.ts:297-305` | Skeleton fiel a la geometría real (header, 4 KPIs, barra agrupada, grilla 8/4) visible tanto durante hidratación Dexie como durante `loadingRemote`, respetando `motion-reduce:animate-none`. |
| **B-01** | Bajo | **Resuelto** | `LogDetailPage.tsx:114-126`; `LogTechnicalSummary.tsx:34-40`; `LogAuditSidebar.tsx:10-72, 117-141` | Retorno contextual `navigate(-1)` con fallback `'/'`, asignación como `<Link to="/assignments">` y botón `"Copiar"` UUID con confirmación `"Copiado"` y fallback `<textarea>` sobre HTTP. |

---

## 3. Nuevos Hallazgos y Regresiones Detectadas (v2)

### Alto

#### N-01 · Regresión en `LogSignatureSection`: un borrador `DRAFT` con `signedByName` prellenado (sin imagen de firma) bloquea la captura de firma diferida
- **Ubicación:** `frontend/src/components/log-detail/LogSignatureSection.tsx:58, 129, 172, 249`; `frontend/src/pages/LogDetailPage.tsx:268, 376-379`
- **Heurística / Eje:** Heurística #5 (Prevención de errores) y #3 (Control y libertad del usuario) · **Eje 2 (Acciones críticas — firma diferida)**
- **Qué ocurre:** El asistente `/new` prellena `signedByName` con el contacto del cliente (`contact_name`), permitiendo guardar una bitácora sin trazo (`signatureSrc === null`, pero `signedByName !== ''`). En `LogDetailPage.tsx:268`, `hasSignature = Boolean(signatureSrc)` es `false`, por lo que la cabecera dice `"Pendiente"` y `LogActionBar` muestra el botón verde `"Firmar"`. Sin embargo, `LogSignatureSection.tsx:58` evalúa `hasExistingSignature = Boolean(signatureSrc || signedByName)` como `true` y entra en la rama de firma ya capturada (`L129`), **impidiendo renderizar tanto el panel `showSignPanel` (`L172`) como el CTA `"Recabar firma ahora"` (`L249`)**. Al pulsar `"Firmar"` en la barra superior, el panel nunca se abre.
- **Impacto real (técnico / supervisor):** En campo, cualquier bitácora creada sin firma para un cliente con contacto configurado queda bloqueada para recabar la firma diferida desde `/logs/:id`.
- **Solución técnica concreta:**
  1. Cambiar `LogSignatureSection.tsx:58` de `const hasExistingSignature = Boolean(signatureSrc || signedByName);` a `const hasExistingSignature = Boolean(signatureSrc);`.
  2. Opcionalmente, en el bloque pendiente (`L251-269`), si existe `signedByName` sin imagen, mostrar *"Contacto previsto: {signedByName}"* para conservar el contexto antes de pulsar `"Recabar firma ahora"`.

---

### Medio

#### N-02 · `CloseLogConfirmModal` y `NotifyReportModal` sin `createPortal`/scroll-lock del `body`, y `NotifyReportModal` puede sobrescribir la edición del correo si `defaultEmail` cambia en segundo plano
- **Ubicación:** `frontend/src/components/log-detail/CloseLogConfirmModal.tsx:42-51`; `frontend/src/components/log-detail/NotifyReportModal.tsx:30-35, 67-76`
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #5 (Prevención de errores) · **Eje 2 y Eje 3**
- **Qué ocurre:**
  1. A diferencia de `PhotoLightboxModal.tsx:31-49, 166-168` (que usa `createPortal(..., document.body)`, bloquea `document.body.style.overflow` y gestiona foco), `CloseLogConfirmModal` y `NotifyReportModal` se renderizan inline sin bloquear el scroll de fondo ni mover foco al abrirse.
  2. En `NotifyReportModal.tsx:30-34`, el `useEffect` depende de `[open, defaultEmail]`: si mientras el modal está abierto y el usuario escribe un correo alterno, una sincronización de fondo actualiza `db.clients` y cambia `defaultEmail`, el input se sobrescribe silenciosamente.
- **Impacto real (técnico / supervisor):** En móvil el fondo sigue scrolleando detrás del modal y una sincronización concurrente podría borrar un correo alternativo en edición.
- **Solución técnica concreta:** Envolver ambos modales en `createPortal(..., document.body)` con bloqueo de scroll y foco inicial, y en `NotifyReportModal` sincronizar `recipientEmail` únicamente en la transición `open: false → true` (`wasOpenRef`).

---

### Bajo

#### N-03 · Ventana asíncrona mínima en `syncSingleLog()` antes de `syncingRef.current = true` y detalle menor de dependencias en `LogDetailPage`
- **Ubicación:** `frontend/src/hooks/useSyncQueue.ts:445-453`; `frontend/src/pages/LogDetailPage.tsx:151, 164`
- **Heurística / Eje:** Estabilidad Offline-First · **Eje 4**
- **Qué ocurre:**
  1. En `useSyncQueue.ts:450`, `await db.serviceLogs.get(logId)` se ejecuta antes de activar `syncingRef.current = true` (`L453`). Aunque los botones de `LogDetailPage` usan `syncActionRef`/`logMutationRef`, una sincronización automática concurrente (`online` / `visibilitychange`) iniciada en ese micro-intervalo podría entrar al mismo tiempo.
  2. En `LogDetailPage.tsx:151, 164`, `activateEditPanel` y `activateSignPanel` dependen del objeto `actions` completo en lugar de `actions.clearActionMessage`.
- **Solución técnica concreta:** Asignar `syncingRef.current = true` inmediatamente después de `if (syncingRef.current)` (liberando en `finally` incluso si `!log` devuelve `'not_found'`), y desestructurar `clearActionMessage` en `LogDetailPage.tsx`.

---

## 4. Veredicto Operativo

- **Estado general:** **9.0 / 10** (**+3.9** respecto a v1; 14/15 hallazgos cerrados, 0 críticos abiertos).
- **Veredicto:** La vista de **Detalle de Bitácora y Generación de PDF (`/logs/:id`)** muestra una transformación estructural y ergonómica sobresaliente en estabilidad Offline-First, descarga segura de PDF, escaneabilidad, galería/lightbox y accesibilidad táctil, pero **requiere aplicar el hotfix puntual de `N-01` (`LogSignatureSection.tsx:58`) antes de liberarla a uso diario en campo**, ya que afecta directamente el flujo real de firma diferida cuando el borrador trae `signedByName` prellenado desde `/new`. Una vez aplicado ese ajuste de 1 línea (y, idealmente, el pulido menor de `N-02` y `N-03`), **queda 100% lista para operación diaria en campo y oficina**.
