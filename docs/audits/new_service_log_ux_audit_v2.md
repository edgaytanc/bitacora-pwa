# Re-Auditoría UX/UI Heurística de Verificación (v2) — Flujo de Captura de Bitácora en Campo (Offline-First)

**Fecha:** 2026-12-09  
**Línea base:** `docs/audits/new_service_log_ux_audit.md` (puntaje inicial: **5.8 / 10**)  
**Alcance verificado:** Fases 1, 2 y 3 implementadas sobre diseño/tokens (`design.md`, `tailwind.config.js`, `tokens.css`, `base.css`, `index.css`, `Layout.tsx`), flujo modular de captura (`NewServiceLogPage.tsx`, `features/service-log-wizard/*`, `CameraCapture.tsx`, `SignaturePad.tsx`, `ClientFormModal.tsx`) y capa Offline-First/API (`SyncStatusBadge.tsx`, `useSyncQueue.ts`, `indexedDb.ts`, `api.ts`).  
**Modalidad:** Solo lectura (sin modificaciones al código fuente).

---

## 1. Resumen Ejecutivo — Antes vs. Después

Tras implementar las Fases 1, 2 y 3, el flujo de captura dio un salto sustancial en confiabilidad Offline-First, ergonomía en `360px`–`430px`, coherencia de temas y modularidad: **18 de los 20 hallazgos originales están completamente resueltos** y **2 están resueltos de forma parcial** debido a dos defectos puntuales detectados en esta verificación (`N-01` por *stacking context* CSS del Drawer dentro de `<header>`, y `N-03` por dependencias del `useEffect` de foco en `ClientFormModal`).

### Tabla comparativa de puntajes (1–10)

| Eje crítico de evaluación | Antes (v1) | Después (v2) | Variación | Estado actual |
| :--- | :---: | :---: | :---: | :--- |
| **1. Ergonomía móvil y velocidad (`360px`–`430px`)** | 6.0 / 10 | **8.8 / 10** | **+2.8** | Sólido (`16px`, `≥ 44px`, CTA `48px`, cámara+galería+lightbox+Deshacer, selector de asignaciones, header limpio). |
| **2. Experiencia Offline-First, cola y pérdida de datos** | 5.0 / 10 | **9.0 / 10** | **+4.0** | Muy sólido (Dexie v3 borradores, `isDirty`+`useBlocker`, logout seguro, `queuedResyncRef`, prioridad de subida, TTL, backoff + `visibilitychange`). |
| **3. Jerarquía visual, `design.md`/`tokens.css` y temas** | 6.5 / 10 | **9.2 / 10** | **+2.7** | Muy sólido (`color-mix` opacidad, contraste oscuro en `SignaturePad`, tokens `*-ink`, `zIndex`, modularización en 5 pasos, cero jerga). |
| **4. Validaciones, carga, errores y estabilidad** | 5.5 / 10 | **9.0 / 10** | **+3.5** | Muy sólido (validación inline + scroll/foco, `savingRef`, `AbortController`, filtro HTML en `extractApiError`, deep-link `?assignment=`). |
| **Promedio global** | **5.8 / 10** | **9.0 / 10** | **+3.2** | **Apto para campo tras hotfix breve (`N-01` y `N-03`).** |

---

## 2. Matriz de Estado de los 20 Hallazgos Originales

| ID | Severidad original | Estado v2 | Evidencia verificada (`archivo:línea`) | Observaciones |
| :---: | :---: | :---: | :--- | :--- |
| **C-01** | Crítico | **Resuelto** | `indexedDb.ts:93-151, 218-232`; `App.tsx:31`; `useServiceLogWizard.ts:311-360, 424-603, 860`; `WizardHeader.tsx:147-169`; `NewServiceLogPage.tsx:119-163` | Tabla `serviceLogDrafts` (Dexie v3), debounce 400 ms + guardado inmediato en foto/firma, banner con `"Descartar borrador"`, `beforeunload` + `useBlocker` y borrado atómico al guardar. |
| **C-02** | Crítico | **Resuelto** | `SignaturePad.tsx:28-98, 139-295, 354-381`; `useServiceLogWizard.ts:749-751` | `clearOnResize={false}`, escalado DPR con `toData()`/`fromData()`, vista previa `<img>` al remontar y `flushSignature()` awaited antes de validar/guardar. |
| **C-03** | Crítico | **Resuelto** | `useSyncQueue.ts:83, 360-363, 452-455`; `useServiceLogWizard.ts:819, 865-877`; `LogDetailPage.tsx:59-65, 511-569` | `status: resolvedSignatureBlob ? 'SIGNED' : 'DRAFT'` (nunca `'SYNCED'` offline), `queuedResyncRef` en `finally` y banner reactivo Servidor vs Cola Offline en `/logs/:id`. |
| **C-04** | Crítico | **Parcial** | `useSyncQueue.ts:24, 547-583`; `Layout.tsx:226-239, 277`; `SyncStatusBadge.tsx:188-490` | Backoff exponencial, `visibilitychange`, copy del sidebar y contenido del Drawer completos, **pero ver `N-01`**: el Drawer se renderiza dentro de `<header z-sticky>` (200) y queda debajo de `WizardFooterBar` / nav (`z-sticky-nav`: 300). |
| **C-05** | Crítico | **Resuelto** | `useServiceLogWizard.ts:164, 179-205, 708-789`; `ClientEquipmentStep.tsx:271-287`; `ServiceChecklistStep.tsx:241-255`; `SignaturePad.tsx:331-344`; `WizardHeader.tsx:77, 221`; `WizardFooterBar.tsx:31, 43, 56` | Errores inline (`aria-invalid`/`aria-describedby`) con `scrollIntoView` + `.focus()`, limpieza al editar, `savingRef` anti-doble envío y bloqueo de navegación mientras guarda. |
| **A-01** | Alto | **Resuelto** | `index.css:195-206`; `design.md:33-35`; `WizardFooterBar.tsx:33, 45, 57`; `CameraCapture.tsx:321, 357, 376, 478, 489, 504`; `SignaturePad.tsx:407, 416`; `SyncStatusBadge.tsx:131, 174` | `.field-input` en `1rem` (`16px`) y `44px` en `< 640px` (cero auto-zoom iOS), targets `≥ 44px` en móvil y CTA principal `48px`. |
| **A-02** | Alto | **Resuelto** | `CameraCapture.tsx:31-85, 150-280, 334-385, 397-433, 445-481, 520-569` | Botones separados `"Tomar foto"` (`capture="environment"`) y `"Desde galería"` (`multiple`), validación MIME/20 MB/500 KB con segundo pase y acceso rápido a galería, toast `"Deshacer"` (5 s) y Lightbox. |
| **A-03** | Alto | **Parcial** | `ClientFormModal.tsx:64-121, 130-183, 186-391`; `NewServiceLogPage.tsx:167` | Estructura `flex max-h-[90dvh] flex-col`, scroll interno, pie fijo, aviso offline y `pointer: coarse` resueltos, **pero ver `N-03`**: `onClose` inline y `saving` en las dependencias del `useEffect` pueden robar el foco hacia `#client-name`. |
| **A-04** | Alto | **Resuelto** | `api.ts:153-157, 207-363`; `useSyncQueue.ts:106-173`; `ClientFormModal.tsx:36, 43, 57, 147-182`; `useServiceLogWizard.ts:82-106, 257-308, 630-652`; `WizardHeader.tsx:94-144`; `ClientEquipmentStep.tsx:210-230` | `AbortSignal` end-to-end, `catch` + `"Reintentar"` en clientes y estado determinista `"Cargando asignación…"` / `"No encontrada en caché local"` con `"Sincronizar y reintentar"`. |
| **A-05** | Alto | **Resuelto** | `Layout.tsx:39-94, 321-355, 454-554` | Confirmación de `logout()` con alertas explícitas en rojo si `!isOnline` o `pendingCount > 0`, y botón `LogOut` retirado del header móvil durante `/new` (encapsulado en menú avatar fuera de `/new`). |
| **A-06** | Alto | **Resuelto** | `tailwind.config.js:2-36`; `tokens.css:36-40, 81-86`; `SignaturePad.tsx:15-26, 135, 369, 385, 390-391`; `ClientFormModal.tsx:193` | `color-mix` con `<alpha-value>` en Tailwind v3 habilita `/80`, `/40`, `/30`; `SignaturePad` usa `--color-signature-ink/muted/rule` (≥ 4.5:1 en claro y oscuro) sin hex hardcodeado. |
| **A-07** | Alto | **Resuelto** | `NewServiceLogPage.tsx:1-174`; `features/service-log-wizard/*`; `CameraCapture.tsx:90, 104-138` | Orquestador de 174 líneas + `useServiceLogWizard` + 5 subcomponentes enfocados; Object URLs cacheadas en `Map` ref (cero parpadeo al editar pies de foto). |
| **M-01** | Medio | **Resuelto** | `useServiceLogWizard.ts:109-122, 240-254`; `ClientEquipmentStep.tsx:109-169` | Bloque colapsable `"¿Atiendes una asignación programada?"` en Paso 1 con prellenado en 1 toque y opción de desvincular *(ver nota menor `N-04` si hay > 4 órdenes)*. |
| **M-02** | Medio | **Resuelto** | `ClientEquipmentStep.tsx:180, 292, 408`; `Layout.tsx:237-238`; `api.ts:129-198` | Cero jerga `"IndexedDB"` o `"(asset_tag)"` visible al usuario; `extractApiError` filtra HTML (`502`/`504`) y traduce campos de DRF a español. |
| **M-03** | Medio | **Resuelto** | `tokens.css:25, 28, 31, 70, 73, 76`; `tailwind.config.js:23, 26, 29`; `ClientEquipmentStep.tsx:297-304, 346-348`; `ServiceChecklistStep.tsx:162`; `CameraCapture.tsx:478`; `SyncStatusBadge.tsx:151, 154` | Tokens `ok-ink`/`bad-ink`/`cool-ink` aplicados, hover claro `bg-paper-2 hover:bg-paper-3 active:bg-accent-soft` en lista de clientes y subtítulo explícito `"Opcional — completa solo lo que aplique al equipo"`. |
| **M-04** | Medio | **Resuelto** | `ClientEquipmentStep.tsx:17, 99-105, 296-333`; `NewServiceLogPage.tsx:14`; `Layout.tsx:362`; `WizardFooterBar.tsx:24-48`; `index.css:57` | Sin `max-h-60` anidado (6 clientes + `"Ver todos"`), sin `pb-20` duplicado, sin `<div />` asimétrico en Paso 1 y `scroll-margin-bottom: 96px` en `.field-input`. |
| **M-05** | Medio | **Resuelto** | `EvidenceSignatureStep.tsx:81-95`; `ServiceChecklistStep.tsx:68-69, 224-237, 266-277`; `features/service-log-wizard/types.ts:14-15` | Indicador explícito `"Firma: Capturada"` vs `"Sin firma — se guardará pendiente de firma"` en resumen Paso 3 + `maxLength={2000}` y contadores tabulares en `findings` y `workDone`. |
| **B-01** | Bajo | **Resuelto** | `tailwind.config.js:37-46`; `Layout.tsx:131, 277, 337, 373, 462`; `WizardFooterBar.tsx:22`; `NewServiceLogPage.tsx:125`; `ClientFormModal.tsx:193`; `CameraCapture.tsx:419, 527`; `SyncStatusBadge.tsx:194` | Todos los componentes del flujo y `Layout.tsx` usan la escala semántica `--z-*` (cero `z-20`/`z-30`/`z-50` remanentes). |
| **B-02** | Bajo | **Resuelto** | `features/service-log-wizard/types.ts:9-12`; `useServiceLogWizard.ts:35-59, 695`; `ServiceChecklistStep.tsx:145` | `WizardChecklistItem` con `id` estable (`default-N` y `custom-<uuid>`) como `key` de React; serialización limpia a `ChecklistItem` para backend. |
| **B-03** | Bajo | **Resuelto** | `useSyncQueue.ts:23, 112-120, 137, 370-422` | `syncNow()` sube primero bitácoras y asignaciones pendientes antes de refrescar clientes, con TTL de 5 minutos salvo `force: true`. |

---

## 3. Nuevos Hallazgos y Regresiones Detectadas (v2)

### Alto

#### N-01 · Regresión de *stacking context*: el Drawer de Cola Offline queda debajo de `WizardFooterBar` y la navegación (`z-sticky` < `z-sticky-nav`)
- **Ubicación:** `frontend/src/components/Layout.tsx:131, 277, 313, 373`; `frontend/src/components/SyncStatusBadge.tsx:188-195`; `frontend/src/features/service-log-wizard/WizardFooterBar.tsx:22`
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado) y #3 (Control y libertad) · **Eje 1 (Ergonomía móvil) y Eje 3 (Capas)**
- **Qué ocurre:** `<SyncStatusBadge />` vive dentro de `<header className="sticky top-0 z-sticky ...">` (`--z-sticky: 200`), lo cual crea un *stacking context* CSS acotado en `200`. Aunque el Drawer interno declara `z-modal` (`400`), en el árbol raíz sigue compitiendo a nivel `200` contra `WizardFooterBar` (`z-sticky-nav: 300`), la barra inferior móvil (`z-sticky-nav: 300`) y el sidebar de escritorio (`lg:z-sticky-nav: 300`).
- **Impacto real en campo:** Al abrir el Drawer de Cola Offline desde `/new` en un teléfono `360px`–`430px`, la barra inferior `"Siguiente / Guardar"` queda **encima** del pie del Drawer, tapando los botones `"Cerrar"` y `"Sincronizar todo ahora"`. En escritorio, el sidebar izquierdo queda por encima del fondo atenuado del Drawer.
- **Solución técnica concreta:** Renderizar el Drawer de `SyncStatusBadge.tsx` con `createPortal(..., document.body)` (de `react-dom`) y añadir bloqueo de scroll del `body` mientras `drawerOpen === true`.

---

### Medio

#### N-02 · Escritura redundante de borrador en Dexie durante `flushSignature()` justo antes de `handleSave()`
- **Ubicación:** `frontend/src/components/SignaturePad.tsx:268-271`; `frontend/src/features/service-log-wizard/useServiceLogWizard.ts:509-522, 749-751, 860`
- **Heurística / Eje:** Estabilidad Offline-First · **Eje 2 (Prevención de pérdida de datos)**
- **Qué ocurre:** Cuando el técnico pulsa `"Guardar"`, `handleSave()` ejecuta `await signaturePadRef.current.flushSignature()` (`L750`), lo cual invoca `onSignatureChange(blob)` → `handleSignatureChange(blob)` → `void saveServiceLogDraft(payload)` (sin `await`) inmediatamente antes de abrir la transacción Dexie que borra el borrador (`db.serviceLogDrafts.delete(draftKey)`). Aunque IndexedDB suele serializar transacciones en orden FIFO, dispara una escritura innecesaria en cada guardado y depende del orden de planificación del microtask.
- **Solución técnica concreta:** Verificar `if (savingRef.current) return;` antes de invocar `saveServiceLogDraft` dentro de `handleSignatureChange`, o pasar una bandera `{ persistDraft: false }` cuando `flushSignature()` sea invocado desde `handleSave()`.

#### N-03 · `ClientFormModal` re-ejecuta el efecto de foco/scroll ante re-renders del padre (`onClose` inline) o cambio de `saving`
- **Ubicación:** `frontend/src/components/ClientFormModal.tsx:64-121`; `frontend/src/pages/NewServiceLogPage.tsx:167`
- **Heurística / Eje:** Heurística #3 (Control y libertad) y #9 (Recuperación de errores) · **Eje 1 (Ergonomía) y Eje 4 (Estabilidad)**
- **Qué ocurre:** El `useEffect` que ejecuta el foco inicial (`nameInputRef.current?.focus()`), captura `previousFocusRef` y bloquea el scroll del `body` depende de `[open, saving, onClose]`. Como `NewServiceLogPage.tsx:167` pasa `onClose={() => wizard.setQuickClientModalOpen(false)}` inline, cualquier actualización de estado en el padre (p. ej. cambio de `isOnline` o fin de una sincronización en segundo plano) o un error al guardar (`saving: true → false`) desmonta y re-ejecuta el efecto, robando el foco del campo actual de vuelta a `#client-name`.
- **Solución técnica concreta:** Separar el efecto de apertura/cierre (`[open]` para `body.style.overflow`, `previousFocusRef` y foco inicial) del listener de teclado, manteniendo `onCloseRef` y `savingRef` para no reiniciar el foco al cambiar `saving` o al re-renderizar el padre.

#### N-04 · Selector rápido de asignaciones en Paso 1 recorta en 4 tarjetas sin opción `"Ver todas"`
- **Ubicación:** `frontend/src/features/service-log-wizard/ClientEquipmentStep.tsx:121, 137`
- **Heurística / Eje:** Heurística #6 (Reconocimiento antes que recuerdo) · **Eje 1 (Velocidad de captura)**
- **Qué ocurre:** El contador muestra `pendingAssignments.length` (p. ej. `7`), pero el grid renderiza `pendingAssignments.slice(0, 4)` sin botón para expandir las restantes ni enlace directo a `/assignments`.
- **Solución técnica concreta:** Añadir toggle `"Ver todas (N)"` cuando `pendingAssignments.length > 4` (consistente con la lista de clientes del mismo paso).

---

### Bajo

#### N-05 · Botones duplicados en vista previa de `SignaturePad` y falta de focus trap en Drawer de `SyncStatusBadge`
- **Ubicación:** `frontend/src/components/SignaturePad.tsx:403-420`; `frontend/src/components/SyncStatusBadge.tsx:188-199`
- **Heurística / Eje:** Heurística #8 (Diseño minimalista) · **Eje 3 (Jerarquía visual y accesibilidad)**
- **Qué ocurre:** Cuando `showSavedPreview === true`, `SignaturePad` muestra simultáneamente `"Volver a firmar"` y `"Limpiar"`, ambos ejecutando exactamente `handleClear`. Además, el Drawer de `SyncStatusBadge` cierra con `Escape` pero aún no implementa bloqueo de scroll del `body` ni focus trap como `ClientFormModal`.
- **Solución técnica concreta:** En vista previa de firma, mostrar únicamente `"Volver a firmar"` (o diferenciar `"Quitar firma"`), y añadir `body` scroll lock al Drawer al moverlo a `createPortal` en `N-01`.

---

## 4. Top 3 Prioridades de Cierre (Hotfix Rápido)

1. **`N-01` (Alto):** Renderizar el Drawer de `SyncStatusBadge.tsx` en `createPortal(..., document.body)` con bloqueo de scroll del `body` (~5 min).
2. **`N-03` (Medio):** Aislar el `useEffect` de foco inicial y `body` scroll lock de `ClientFormModal.tsx` a `[open]` usando refs para `onClose`/`saving` (~5 min).
3. **`N-02` + `N-04` (Medio):** Evitar escritura redundante de borrador en `handleSignatureChange` cuando `savingRef.current === true`, y agregar `"Ver todas"` en asignaciones pendientes cuando superen 4 (~5 min).

---

## 5. Veredicto Operativo

**Veredicto: LISTO PARA USO DIARIO EN CAMPO TRAS APLICAR EL HOTFIX MENOR DE `N-01` Y `N-03` (~15 minutos).**

La evolución de **5.8 / 10 → 9.0 / 10** cierra por completo los riesgos críticos de pérdida de datos offline, desincronización de firmas, auto-zoom en iOS, targets táctiles diminutos, opacidad/contraste en modo oscuro y arquitectura monolítica. El único problema visible de alto impacto en operación móvil es **`N-01`** (el solapamiento de `WizardFooterBar` sobre el pie del Drawer de Cola Offline por el *stacking context* de `<header>`), cuya corrección con `createPortal` es puntual y sin riesgo de regresión.
