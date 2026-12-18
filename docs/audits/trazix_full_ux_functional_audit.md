# Auditoría Integral de Funcionalidad y UX/UI — TRAZIX

**Fecha de auditoría:** 17 de diciembre de 2026  
**Rama / Estado evaluado:** `feat/workshop-module` (post-Fases 5–9: Taller Interno, rol `RECEPTION`, widget de taller en Tablero Operativo, Configuración de Empresa con logo/favicon/PDFs dinámicos y rebranding a **TRAZIX**)  
**Metodología:** Evaluación heurística estructurada (**10 Heurísticas de Jakob Nielsen** vía skill `ux-heuristics-audit`), auditoría de contraste matemático **WCAG 2.1 AA** (OKLCH → sRGB en modo claro `paper` y oscuro `graphite`), ergonomía móvil (`360px`) y tableta (`768px–1023px`), cumplimiento de `design.md` y `frontend/src/tokens.css`, auditoría de código extremo a extremo **Frontend ↔ Backend** (contratos API, máquina de estados, permisos por rol, seguridad, offline-first) y trazabilidad contra los reportes previos en `docs/audits/`.  
**Alcance de esta entrega:** Exclusivamente diagnóstico y plan de remediación en 3 fases. No se ha modificado ningún archivo en `backend/` ni `frontend/`.

---

## 1. Resumen Ejecutivo

### 1.1 Puntuación General de Madurez (Funcional y UX/UI)

TRAZIX presenta una **base arquitectónica y visual muy sólida**: el sistema de diseño `Console` (`tokens.css` OKLCH) se respeta de forma estricta (**0 colores Tailwind crudos**, **0 `dark:` ad-hoc** y **0 `z-index` arbitrarios** en `frontend/src/`), todos los pares tipográficos sólidos cumplen **WCAG AA (≥ 4.5:1)** en claro y oscuro, la infraestructura offline-first (Dexie v3 + cola de sincronización) es madura y la segregación multi-tenant principal funciona correctamente.

No obstante, la integración acelerada de las Fases 5–9 (Taller Interno, rol `RECEPTION`, personalización de empresa y rebranding) introdujo **brechas críticas de integridad de datos, seguridad y contratos entre frontend y backend**, además de regresiones puntuales en ergonomía móvil (`360px`), modo oscuro (`bg-ink/*`) y consistencia de roles.

| Dimensión / Módulo | Madurez Funcional | Madurez UX/UI | Calificación Global | Diagnóstico Sintético |
| :--- | :---: | :---: | :---: | :--- |
| **1. Navegación, Auth y Branding Global** | 7.6 / 10 | 7.5 / 10 | **7.6 / 10** | Sin FOUC, permisos de rutas alineados y excelente `LoginPage`; afectado por refresh JWT en `5xx`, residuos locales en logout/cambio de rol, velo blanco de modales en modo oscuro y saturación del header/bottom bar a `360px`. |
| **2. Módulo de Taller Interno (`/workshop`)** | 6.8 / 10 | 7.2 / 10 | **7.0 / 10** | Permisos FE↔BE coherentes, buen generador Code128B y `NewWorkshopOrderModal` robusto; penalizado por falta de máquina de estados en backend, corrupción CSS `escapejs` en PDF, correlativo multi-tenant global, pérdida de fotos en fallo parcial y Kanban estrangulado en `xl`. |
| **3. Tablero Operativo y Campo** | 7.5 / 10 | 8.0 / 10 | **7.8 / 10** | Flujo offline-first, `SignaturePad` invariante y manejo de blobs muy maduros; impactado por pérdida de borrador al vincular asignación en Paso 1 de `/new`, fuga de `RECEPTION` en selector de técnicos de `/assignments`, falta de bloqueo backend en `CLOSED` y `WorkshopSummaryWidget` no accionable. |
| **4. Administración, Empresa y Reportes** | 7.2 / 10 | 7.8 / 10 | **7.5 / 10** | Propagación reactiva de empresa/logo/favicon y agregación offline bien construidas; afectado por XSS/SSRF en subida de SVG, exposición/SSRF de `webhook_url`, CSV injection, omisión de `AUTH_PASSWORD_VALIDATORS` y UI de `ClientsPage` desalineada para `RECEPTION`. |
| **TRAZIX Global Ponderado** | **7.3 / 10** | **7.6 / 10** | **7.5 / 10** | **Listo para operación controlada tras ejecutar Fase 1; alcanzará nivel de producción robusta (≥ 9.0/10) al completar Fases 2 y 3.** |

### 1.2 Conteo de Hallazgos por Severidad y por Módulo

> Criterio de severidad (Nielsen): combinación de **Frecuencia × Impacto × Persistencia**. Se excluyeron observaciones cosméticas sin costo real para el usuario o la operación.

| Módulo | Crítico | Alto | Medio | Bajo | Total |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **1. Navegación, Autenticación y Branding Global** | 0 | 5 | 6 | 2 | **13** |
| **2. Módulo de Taller Interno (`/workshop` y `/workshop/:id`)** | 4 | 8 | 4 | 2 | **18** |
| **3. Tablero Operativo y Operación en Campo** | 2 | 4 | 4 | 2 | **12** |
| **4. Administración, Personalización y Reportes** | 1 | 5 | 6 | 2 | **14** |
| **Total Consolidado** | **7** | **22** | **20** | **8** | **57** |

**Distribución por Fase de Remediación:**
- **Fase 1 (Funcionalidad Crítica, Integridad y Permisos):** `20` hallazgos (`7` Críticos, `11` Altos, `2` Medios).
- **Fase 2 (Flujos Core de UX, Accesibilidad y Consistencia Inter-módulo):** `24` hallazgos (`7` Altos, `12` Medios, `5` Bajos).
- **Fase 3 (Pulido Visual con `pbakaus/impeccable` y Cierre de Calidad):** `13` hallazgos (`4` Altos, `6` Medios, `3` Bajos).

### 1.3 Top 3 Prioridades Globales (Mayor Frecuencia × Impacto)

1. **Blindar seguridad e integridad de datos en backend (`CRIT-01`, `CRIT-03`, `CRIT-07`, `HIGH-14`, `HIGH-18`):** Cerrar el vector Stored XSS/SSRF de logotipos `.svg`, restringir `webhook_url`, imponer máquina de estados e inmutabilidad real en órdenes `DELIVERED`/`CANCELLED` y bitácoras `CLOSED`, y aislar el correlativo `#A1001` por organización.
2. **Eliminar pérdidas de datos y flujos rotos en operación diaria (`CRIT-02`, `CRIT-04`, `CRIT-05`, `CRIT-06`, `HIGH-01`):** Corregir la pérdida de borradores al vincular asignaciones en `/new`, filtrar `RECEPTION` del selector de técnicos en `/assignments`, conservar fotos fallidas en Taller, corregir el pie corrupto del PDF (`|escapejs` en CSS) y evitar cierres de sesión por errores `5xx`.
3. **Corregir degradaciones de UX móvil y modo oscuro (`HIGH-04`, `HIGH-05`, `HIGH-11`, `HIGH-12`, `HIGH-15`):** Introducir token `--color-scrim` para eliminar el velo blanco de modales/lightboxes en modo oscuro, evitar el colapso horizontal a `360px` en header/bottom bar, recuperar targets táctiles `≥ 44px`, dar anchura legible al Kanban y volver accionable `WorkshopSummaryWidget` con soporte de query params en `/workshop`.

### 1.4 Trazabilidad de Auditorías Previas (`docs/audits/`)

| Auditoría Previa | Estado Actual | Detalle de Hallazgos Abiertos o Regresionados |
| :--- | :--- | :--- |
| `admin_auth_ux_audit_v2.md` | 17 base resueltos · **3 menores abiertos** | `N-01` (`UsersSkeleton` `h-8` → `LOW-07`), `N-02` (enlaces `tel:`/`mailto:` móviles en `ClientsDirectory` → `LOW-07`), `N-03` (advertencia de purga en modal de logout → `HIGH-02`). Regresión post-v2: `ClientsPage` con badge/filtros de Admin para `RECEPTION` (`HIGH-20`) y bloque muerto en `UsersKpiStrip` 5 celdas (`MED-18`). |
| `executive_reports_ux_audit_v2.md` | 19 base resueltos · **3 menores abiertos** | `N-01` (`buildDatePresets` estático a medianoche), `N-02` (botón `×` `36px` en `ReportsScopeSummary`), `N-03` (nota de truncado en banner fallback) → consolidados en `LOW-07`. |
| `dashboard_pwa_ux_audit_v2.md` | Base resuelta · **3 menores abiertos** | `N-01` (`isInitialLoading` ventana 1 frame → `LOW-05`), `N-02` (`DraftsBanner` sin scroll-lock/focus trap → `HIGH-17`), `N-03` (`"1 bitácora resguardadas"` → `LOW-05`). |
| `assignments_ux_audit_v2.md` | Base resuelta · **3 menores abiertos** + 1 regresión crítica | `N-01` (micro-controles `22px` y clipboard HTTP → `MED-11`), `N-02` (chip `"Hoy"` en tab `"Todas"` → `LOW-05`), `N-03` (doble envío sin `useRef` → `LOW-05`). Regresión post-v2: usuarios `RECEPTION` en selector de técnicos (`CRIT-06`). |
| `new_service_log_ux_audit_v2.md` | **5/5 resueltos** | Todos los `N-01..N-05` resueltos. Se detectó un nuevo bug crítico en la clave de borrador `'new'` vs `'assignment:<id>'` (`CRIT-05`). |
| `log_detail_ux_audit_v2.md` | **3/3 resueltos** (1 parcial) | `N-01` y `N-03` resueltos; `N-02` resolvió portal/scroll-lock pero dejó `CloseLogConfirmModal` y `NotifyReportModal` sin focus trap ni restauración de foco (`HIGH-17`). |
| `workshop_module_ux_audit.md` | **10 resueltos · 7 parciales** | Siguen parcialmente abiertos: `C-01` (`CRIT-01`, `HIGH-10`, `HIGH-13`), `C-03` (`HIGH-13`), `C-04` (`HIGH-11`), `M-01` (`MED-07`), `M-03` (`HIGH-12`), `M-06` (`CRIT-04`, `HIGH-11`), `m-05` (`HIGH-11`, `LOW-04`). |

---

## 2. Catálogo Detallado de Hallazgos y Soluciones

---

### Módulo 1: Navegación, Autenticación y Branding Global

> **Lo que funciona bien ✓:** Cero FOUC entre modo claro y oscuro (`frontend/index.html:20-37` + `ThemeContext.tsx`); 100% de los pares tipográficos sólidos en `tokens.css` superan WCAG AA (≥ 4.5:1); `LoginPage.tsx` tiene manejo ejemplar de estados offline, errores HTTP, foco al primer campo inválido y primer pliegue compacto en `360px`; `ProtectedRoute`, `AdminRoute`, `AdminOrReceptionRoute` y `FieldOpsRoute` espejan correctamente los permisos del backend; modales de logout y drawer de sync usan `createPortal` + `z-modal`.

#### HIGH-01 · Interceptor JWT 401 destruye la sesión ante errores `5xx` y entra en bucle "zombi 401" sin `refreshToken`
- **ID y Severidad:** `HIGH-01` — **Alto** | **Tipo:** `Funcional` / `Permisos-Seguridad`
- **Heurística / Criterio:** Resiliencia Offline-First · Heurística #5 (Prevención de errores) y #9 (Recuperación de errores)
- **Archivo(s) y componente(s):** `frontend/src/services/api.ts` (`refreshAccessToken`, líneas `78-91`; interceptor de respuesta, líneas `107-127`)
- **Descripción del problema:** Al fallar la renovación del token JWT, el bloque `catch` ejecuta `notifyAuthExpired()` siempre que `axios.isAxiosError(refreshError) && refreshError.response` exista, sin filtrar códigos de estado. Un reinicio de contenedor o error temporal `500`/`502`/`503`/`504` durante el refresh expulsa inmediatamente al técnico en campo pese a que su refresh token (30 días) sigue vigente. Inversamente, si `bitacora_refresh_token` se corrompe o falta mientras existe `bitacora_access_token`, `refreshAccessToken()` lanza un `Error` plano (no `AxiosError`), por lo que `notifyAuthExpired()` nunca corre y el usuario queda atrapado recibiendo `401` indefinidamente.
- **Solución técnica y UX/UI concreta:** En `frontend/src/services/api.ts`: (1) si `!refresh`, disparar `notifyAuthExpired()` antes de rechazar la promesa; (2) en el `catch` del refresh, llamar `notifyAuthExpired()` únicamente cuando `axios.isAxiosError(refreshError) && [400, 401, 403].includes(refreshError.response?.status ?? 0)`, preservando la sesión ante errores `5xx` o caídas de red. No requiere refactorización visual con `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-02 · Residuo de datos sensibles en dispositivo compartido y tras cambio/degradación de rol (IndexedDB + Workbox `media-cache`)
- **ID y Severidad:** `HIGH-02` — **Alto** | **Tipo:** `Permisos-Seguridad` / `Funcional`
- **Heurística / Criterio:** Aislamiento multi-usuario/multi-tenant · Heurística #5 (Prevención de errores) · Seguimiento `admin_auth_ux_audit_v2.md` (`N-03`)
- **Archivo(s) y componente(s):** `frontend/src/components/Layout.tsx` (acción logout, línea `172`; modal logout, líneas `774-786`), `frontend/src/context/AuthContext.tsx` (`login` y `fetchMe`, líneas `118-144`), `frontend/src/db/indexedDb.ts` (`clearOfflineData`), `frontend/vite.config.ts` (`media-cache`, líneas `65-77`)
- **Descripción del problema:** (1) `Layout.tsx:172` siempre ejecuta `await logout(false)`, volviendo código muerto a `logout(true)`: al cerrar sesión con `0` pendientes, clientes, bitácoras, fotos y firmas permanecen en IndexedDB en tabletas compartidas. (2) Cuando `pendingCount > 0`, el modal de logout sigue sin advertir (`N-03`) que iniciar sesión con otra cuenta purgará esos datos locales. (3) Al cambiar de cuenta, `clearOfflineData()` no borra `caches.delete('media-cache')`, dejando `/media/*` cacheadas por 14 días en Workbox. (4) Si un admin degrada el rol del mismo usuario (`ADMIN → TECHNICIAN` o `→ RECEPTION`), `AuthContext` no purga tablas locales de bitácoras/asignaciones que el usuario ya no debería ver.
- **Solución técnica y UX/UI concreta:** (1) En `Layout.tsx:172`, si `pendingCount === 0` y no existen borradores (`db.serviceLogDrafts.count() === 0`), ejecutar `await logout(true)` automáticamente; si hay pendientes, mostrar en `Layout.tsx:784` la advertencia explícita de que otro usuario al iniciar sesión purgará los pendientes. (2) En `clearOfflineData()` (`indexedDb.ts`), ejecutar `await window.caches?.delete('media-cache')`. (3) En `AuthContext.tsx`, si `fetchMe` detecta cambio de `organization?.id` o degradación de `role` (especialmente hacia `RECEPTION` o pérdida de `ADMIN`), limpiar las tablas de campo en IndexedDB (preservando solo pendientes propios si corresponde) y limpiar `media-cache`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-03 · Fallos de descarga (`lastPullError`) invisibles en `SyncStatusBadge` y exposición de cola de campo al rol `RECEPTION`
- **ID y Severidad:** `HIGH-03` — **Alto** | **Tipo:** `Funcional` / `UX-UI` / `Permisos-Seguridad`
- **Heurística / Criterio:** Heurística #1 (Visibilidad del estado del sistema), #2 (Coincidencia con el mundo real) y #9 (Diagnóstico de errores)
- **Archivo(s) y componente(s):** `frontend/src/components/SyncStatusBadge.tsx` (líneas `36-49, 125-142, 172-228, 284-325, 398-511`), `frontend/src/hooks/useSyncQueue.ts` (líneas `519-539, 591-651`), `frontend/src/components/Layout.tsx` (líneas `337, 449`)
- **Descripción del problema:** (1) `SyncStatusBadge` no consume `lastPullError` de `useSync()`. Cuando falla la descarga del servidor (`500`/`403`) con `0` pendientes locales, `useSyncQueue` limpia `lastSyncMessage` a `null`, el badge permanece en verde `"Online"` y el drawer dice `"Todo sincronizado"`, ocultando completamente el fallo. (2) Aunque el sidebar oculta "Cola Offline" para `RECEPTION`, el header sigue renderizando `<SyncStatusBadge />` con tooltips `"Sincronizando bitácoras…"` y copy de `"bitácoras ni asignaciones"`; además `syncSingleLog` y `syncSingleAssignment` no verifican `if (clientsOnly) return 'not_found';`, pudiendo disparar `403` ante residuos locales.
- **Solución técnica y UX/UI concreta:** (1) Consumir `lastPullError` en `SyncStatusBadge.tsx`, mostrando estado visual de alerta en el badge y un banner `role="alert"` dentro del drawer con botón `"Reintentar"`. (2) Leer `isReception` en `SyncStatusBadge.tsx`: para `RECEPTION`, mostrar un indicador compacto de red + actualización de catálogo de clientes sin abrir el drawer de bitácoras/asignaciones (y sin consultar `db.serviceLogs`/`db.serviceAssignments`). (3) Añadir `if (clientsOnly) return 'not_found';` al inicio de `syncSingleLog` y `syncSingleAssignment` en `useSyncQueue.ts`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-04 · Inversión de backdrops de modales y lightboxes a velo blanco brillante en Modo Oscuro (`bg-ink/40..80`)
- **ID y Severidad:** `HIGH-04` — **Alto** | **Tipo:** `UX-UI` / `Accesibilidad`
- **Heurística / Criterio:** Heurística #8 (Diseño estético y minimalista) · Consistencia de modo dual (`design.md` / `tokens.css`)
- **Archivo(s) y componente(s):** `frontend/src/tokens.css` (líneas `15, 60`), `frontend/tailwind.config.js`, y todos los overlays: `Layout.tsx:725`, `SyncStatusBadge.tsx:240`, `CameraCapture.tsx:550` (`bg-ink/80`), `PhotoLightboxModal.tsx:100` (`bg-ink/70`), `DraftsBanner.tsx:147`, `AssignmentFormModal.tsx:466`, `CancelAssignmentModal.tsx:108`, `NewServiceLogPage.tsx:125`, `ClientFormModal.tsx:371`, `CloseLogConfirmModal.tsx:66`, `NotifyReportModal.tsx:98`, `NewWorkshopOrderModal.tsx`, `WorkshopDeliveryConfirmModal.tsx`, `UserFormModal.tsx`, `ResetPasswordModal.tsx`, `ToggleUserStatusModal.tsx`, `ToggleClientStatusModal.tsx`
- **Descripción del problema:** En modo oscuro (`.dark`), `--color-ink` se invierte a `oklch(95% 0.005 250)` (casi blanco). Al usar `bg-ink/40`, `bg-ink/70` y `bg-ink/80` como fondo de overlays, todos los modales, drawers y lightboxes de fotos pintan un velo **blanco translúcido deslumbrante** sobre el fondo grafito en lugar de oscurecer el fondo, dañando la separación figura/fondo y la legibilidad de fotografías técnicas en ambientes oscuros.
- **Solución técnica y UX/UI concreta:** Declarar un token invariante `--color-scrim` en `frontend/src/tokens.css` (`:root { --color-scrim: oklch(14% 0.010 250); }`, `.dark { --color-scrim: oklch(6% 0.008 250); }`), mapearlo en `frontend/tailwind.config.js` como `scrim`, y reemplazar todos los `bg-ink/40`, `bg-ink/70` y `bg-ink/80` de overlays por `bg-scrim/50` (modales/drawers) y `bg-scrim/80` (lightboxes). **Requiere refactorización visual con `pbakaus/impeccable`** para validar contraste de bordes (`border-rule-2`) y elevación percibida en ambos modos.
- **Fase asignada:** `Fase 3`

#### HIGH-05 · Colapso horizontal en Header móvil (`360px`) y desborde de píldora `"Nueva"` en la barra inferior
- **ID y Severidad:** `HIGH-05` — **Alto** | **Tipo:** `UX-UI`
- **Heurística / Criterio:** Ergonomía móvil `360px` · Heurística #8 (Diseño estético y minimalista) y #5 (Prevención de errores de toque)
- **Archivo(s) y componente(s):** `frontend/src/components/Layout.tsx` (header móvil, líneas `414-482`; bottom bar, líneas `627-659`), `frontend/src/components/SyncStatusBadge.tsx` (líneas `171-229`)
- **Descripción del problema:** (1) En viewports de `360px` (`336px` internos), los controles derechos del header (`SyncStatusBadge` + botón manual de sincronizar + `ThemeSwitcher` + avatar) ocupan `226px` en reposo y hasta `300px` al sincronizar, reduciendo la zona de marca/empresa a `28–56px` y aplastando `OrgBrandMark`. (2) En la barra inferior (`grid-cols-5`, `68.8px`/celda), la píldora central `"Nueva"` con `px-3 whitespace-nowrap` mide `~82px`, desbordando su celda y pegándose a los destinos táctiles adyacentes.
- **Solución técnica y UX/UI concreta:** (1) En `< sm`, mover el botón de sincronización manual dentro del drawer de `SyncStatusBadge` (ahorrando `50px`) y compactar la etiqueta del badge a ícono + contador con `aria-label` completo. (2) Rediseñar el botón `"Nueva"` del bottom bar con layout vertical consistente (`flex-col` dentro de una cápsula `w-full max-w-[64px] h-11`) o usar `grid-cols-[1fr_1fr_auto_1fr_1fr]` con `gap-1` verificando ausencia de colisión a `360px`. **Requiere refactorización visual con `pbakaus/impeccable`**.
- **Fase asignada:** `Fase 3`

#### MED-01 · Rebranding incompleto a TRAZIX en Manifest PWA, íconos en `frontend/public/` y subtítulo duplicado en sidebar
- **ID y Severidad:** `MED-01` — **Medio** | **Tipo:** `UX-UI`
- **Heurística / Criterio:** Heurística #4 (Consistencia y estándares) · Cumplimiento de identidad TRAZIX y `design.md`
- **Archivo(s) y componente(s):** `frontend/vite.config.ts` (líneas `21-22`), `frontend/public/favicon.svg`, `frontend/public/apple-touch-icon.png`, `frontend/public/pwa-192x192.png`, `frontend/public/pwa-512x512.png`, `frontend/src/components/Layout.tsx` (líneas `218, 237-242`), `design.md` (línea `1`)
- **Descripción del problema:** El manifiesto PWA conserva la paleta Slate heredada (`theme_color: '#0f172a'`, `background_color: '#f8fafc'`), y los 4 activos de `frontend/public/` conservan el ícono azul/verde antiguo de "Bitácora de Servicio" en vez del sistema Console (`#101216`/`#f7f6f2` + ámbar) de TRAZIX. Además, si una organización no tiene nombre guardado, el sidebar muestra `"TRAZIX"` y justo debajo `"TRAZIX · Servicio en Sitio"`.
- **Solución técnica y UX/UI concreta:** Actualizar `theme_color: '#101216'` y `background_color: '#f7f6f2'` en `vite.config.ts`; regenerar los 4 íconos de `frontend/public/` con el isotipo y paleta TRAZIX; omitir el prefijo `"TRAZIX · "` en `Layout.tsx:241` cuando `organizationName === 'TRAZIX'`; actualizar el título de `design.md:1`. **Requiere refactorización visual con `pbakaus/impeccable`** para los íconos/isotipo TRAZIX.
- **Fase asignada:** `Fase 3`

#### MED-02 · Menú de perfil móvil/tableta duplica rutas, oculta `Taller` para `ADMIN` y carece de teclado WAI-ARIA Menu
- **ID y Severidad:** `MED-02` — **Medio** | **Tipo:** `UX-UI` / `Accesibilidad`
- **Heurística / Criterio:** Heurística #6 (Reconocimiento antes que recuerdo), #4 (Consistencia) · WAI-ARIA Menu Button
- **Archivo(s) y componente(s):** `frontend/src/components/Layout.tsx` (líneas `88-104, 457-571, 591-710`)
- **Descripción del problema:** (1) Para `TECHNICIAN` y `RECEPTION`, el avatar ilumina el punto activo al estar en `/workshop` aunque `Taller` ya está en el bottom bar (doble indicador activo), y el menú de `RECEPTION` repite `Taller`, `Clientes` y `Salir` (todos duplicados del bottom bar). (2) Para `ADMIN` en `< lg`, un módulo operativo diario como `Taller` (`/workshop`) queda oculto detrás de las iniciales de perfil, mientras `Usuarios` ocupa un lugar fijo en el bottom bar. (3) El menú declara `role="menu"`/`role="menuitem"` pero usa `mousedown` (inestable en iOS), no gestiona foco inicial, no soporta flechas ni restaura foco al botón al pulsar `Escape`.
- **Solución técnica y UX/UI concreta:** (1) En la barra inferior móvil de `ADMIN`, priorizar `Taller` en lugar de `Usuarios` (moviendo `Usuarios`, `Reportes` y `Empresa` al menú secundario) y mostrar en el menú de perfil solo rutas **ausentes** del bottom bar de cada rol, iluminando el indicador del botón únicamente en esas rutas. (2) Cambiar `mousedown` por `pointerdown`, implementar soporte de teclado (`ArrowDown`/`ArrowUp`/`Home`/`End` + restauración de foco en `Escape`) o convertirlo a popover disclosure semántico con `aria-expanded` sin `role="menu"`. **Requiere refactorización visual con `pbakaus/impeccable`** (ajuste menor de etiqueta/ícono del botón de menú para `ADMIN`).
- **Fase asignada:** `Fase 2`

#### MED-03 · `useDynamicFavicon`: título de pestaña estático (WCAG 2.4.2), SVG en `apple-touch-icon` y sin fallback ante error de carga
- **ID y Severidad:** `MED-03` — **Medio** | **Tipo:** `Funcional` / `Accesibilidad`
- **Heurística / Criterio:** WCAG 2.1 SC 2.4.2 Page Titled (Nivel A) · Compatibilidad iOS Safari y offline
- **Archivo(s) y componente(s):** `frontend/src/hooks/useDynamicFavicon.ts` (líneas `19-60`), `frontend/src/components/Layout.tsx` (líneas `193-216`)
- **Descripción del problema:** (1) `document.title` nunca incluye la sección activa (`Taller Interno`, `Reportes`, `Clientes`, `Iniciar sesión`), dificultando navegar entre múltiples pestañas e incumpliendo WCAG 2.4.2. (2) Si el logo de empresa es `.svg`, se asigna a `<link rel="apple-touch-icon">`, formato ignorado por iOS Safari. (3) Si el logo falla al cargar (404 u offline sin caché), el favicon queda roto porque no se precarga ni revierte a `/favicon.svg`; además mutar `link.href` in-place no siempre refresca el ícono en Safari.
- **Solución técnica y UX/UI concreta:** (1) Pasar el título de la ruta activa (`routeTitle`) para componer `${routeTitle} · ${orgName} — TRAZIX`. (2) Aplicar `logoUrl` a `apple-touch-icon` solo para formatos raster (`png`/`jpeg`/`webp`), conservando `/apple-touch-icon.png` si el logo es SVG. (3) Precargar `logoUrl` con `new Image()` (cancelable en cleanup), reemplazar el nodo `<link>` al actualizar y revertir a `/favicon.svg` en `onerror`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### MED-04 · Contraste insuficiente (`< 3.0:1`) en `--color-rule-2` (WCAG 1.4.11) y reglas riesgosas en `base.css`
- **ID y Severidad:** `MED-04` — **Medio** | **Tipo:** `Accesibilidad` / `UX-UI`
- **Heurística / Criterio:** WCAG 2.1 SC 1.4.11 Non-text Contrast (≥ 3.0:1) · Mantenibilidad del sistema de diseño
- **Archivo(s) y componente(s):** `frontend/src/tokens.css` (líneas `19, 64`), `frontend/src/index.css` (líneas `59, 127`), `frontend/src/base.css` (líneas `8-9, 20-29`)
- **Descripción del problema:** (1) `--color-rule-2` (borde de `.field-input` y `.btn-secondary`) tiene un contraste de **`2.41:1`** sobre `paper-2` en claro (aún menor sobre `paper-3`) y **`2.10:1`** en oscuro, fallando WCAG 1.4.11 (`3.0:1`) y dificultando distinguir campos bajo luz solar en campo. (2) `base.css` impone `h1 { max-width: 20ch }`, `h2 { max-width: 30ch }`, `h3 { max-width: 40ch }` (afectando actualmente 10 encabezados sin `max-w-none`) y mantiene reglas muertas `[data-slot]` que aplican `grayscale(1)` y `display: none !important` a hermanos si algún componente futuro usa `data-slot`.
- **Solución técnica y UX/UI concreta:** Ajustar `--color-rule-2` a `oklch(65% 0.012 250)` en claro (≥ 3.2:1) y `oklch(50% 0.012 250)` en oscuro (≥ 3.1:1); eliminar `max-width` en `h1/h2/h3` y el bloque muerto `[data-slot]` en `base.css`. **Requiere refactorización visual con `pbakaus/impeccable`** para calibrar visualmente la jerarquía entre `rule` y `rule-2`.
- **Fase asignada:** `Fase 3`

#### MED-05 · Ausencia de Skip Link en `Layout.tsx` y objetivos táctiles reducidos a `36px` en tableta (`640px–1023px`)
- **ID y Severidad:** `MED-05` — **Medio** | **Tipo:** `Accesibilidad` / `UX-UI`
- **Heurística / Criterio:** WCAG 2.1 SC 2.4.1 Bypass Blocks (Nivel A) · Ergonomía táctil en tableta (`≥ 44px`)
- **Archivo(s) y componente(s):** `frontend/src/components/Layout.tsx` (líneas `228-231, 465, 576-582, 755`), `frontend/src/components/ThemeSwitcher.tsx` (líneas `26, 37`), `frontend/src/components/SyncStatusBadge.tsx` (líneas `175, 218, 278`), `frontend/src/pages/LoginPage.tsx` (líneas `253, 352`)
- **Descripción del problema:** (1) No existe enlace `"Saltar al contenido principal"` ni `id="main-content"` en `<main>`, obligando a usuarios de teclado a tabular 12–15 controles del sidebar/header en cada cambio de vista. (2) Los controles de cabecera y cierre (`X`/ojo) reducen su altura a `36px` en `sm:` (`640px`), pese a que entre `640px` y `1023px` (tabletas táctiles en campo/taller) la app sigue operando en layout táctil móvil (`< lg`).
- **Solución técnica y UX/UI concreta:** Añadir `<a href="#main-content" className="sr-only focus:not-sr-only ...">Saltar al contenido principal</a>` al inicio de `Layout.tsx` con `id="main-content" tabIndex={-1}` en `<main>`, y elevar el quiebre de compactación de `sm:` a `lg:` (o `@media (pointer: coarse)`) en botones de cabecera y modales. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### MED-06 · Sin sincronización multi-pestaña de sesión y refresh tokens JWT de 30 días no revocables
- **ID y Severidad:** `MED-06` — **Medio** | **Tipo:** `Permisos-Seguridad` / `Funcional`
- **Heurística / Criterio:** OWASP ASVS V3 (Gestión de sesiones) · Integridad multi-pestaña
- **Archivo(s) y componente(s):** `frontend/src/context/AuthContext.tsx` (líneas `45-68`), `backend/core/settings.py` (líneas `199-206`), `backend/core/auth.py` (líneas `29-35`), `backend/logs/views.py` (líneas `231-242`)
- **Descripción del problema:** (1) `AuthContext` no escucha eventos `window.addEventListener('storage')`: si se cambia de cuenta en Pestaña 1, Pestaña 2 conserva el estado React/rol de la Cuenta A mientras `api.ts` ya envía el JWT de la Cuenta B. (2) `BLACKLIST_AFTER_ROTATION = False` y no existe `/api/v1/auth/logout/`: un refresh token sustraído o rotado sigue válido 30 días incluso tras cerrar sesión, desactivar usuario o ejecutar `reset-password`.
- **Solución técnica y UX/UI concreta:** (1) Suscribir `AuthProvider` al evento `storage` sobre `bitacora_access_token` y `bitacora_user` para sincronizar cierre o cambio de sesión entre pestañas. (2) Habilitar `rest_framework_simplejwt.token_blacklist` con `BLACKLIST_AFTER_ROTATION = True`, crear `POST /api/v1/auth/logout/` (invocado best-effort desde `AuthContext.logout` si hay red), y revocar tokens activos (`OutstandingToken`) al desactivar usuario o restablecer contraseña. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### LOW-01 · Desalineación `is_superuser` vs `isAdmin` y doble salto de redirección al iniciar sesión como `RECEPTION`
- **ID y Severidad:** `LOW-01` — **Bajo** | **Tipo:** `Funcional` / `Permisos-Seguridad`
- **Heurística / Criterio:** Consistencia de roles Frontend ↔ Backend
- **Archivo(s) y componente(s):** `backend/logs/permissions.py` (líneas `4-10`), `backend/logs/serializers.py` (líneas `152-166`), `frontend/src/context/AuthContext.tsx` (línea `170`), `frontend/src/pages/LoginPage.tsx` (líneas `117-120, 162-166`)
- **Descripción del problema:** Backend otorga permisos de admin a `user.is_superuser`, pero `UserMeSerializer` no expone `is_superuser` y frontend evalúa solo `user?.role === 'ADMIN'`. Adicionalmente, `LoginPage` siempre navega a `'/'` tras autenticar, provocando un salto extra `'/' → FieldOpsRoute → '/workshop'` para usuarios `RECEPTION`.
- **Solución técnica y UX/UI concreta:** Exponer `is_superuser` en `UserMeSerializer` (evaluando `user?.role === 'ADMIN' || Boolean(user?.is_superuser)` en `AuthContext`) y hacer que `login()` retorne `User` para que `LoginPage` navegue directamente a `/workshop` cuando `loggedUser.role === 'RECEPTION'` y `redirectTo === '/'`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### LOW-02 · `syncDrawerOpen` permanece abierto tras expiración de sesión o cierre de sesión
- **ID y Severidad:** `LOW-02` — **Bajo** | **Tipo:** `Funcional` / `UX-UI`
- **Heurística / Criterio:** Heurística #1 (Visibilidad del estado) y #3 (Control del usuario)
- **Archivo(s) y componente(s):** `frontend/src/context/SyncContext.tsx` (líneas `13-25`)
- **Descripción del problema:** `syncDrawerOpen` reside en `SyncProvider` por encima de `ProtectedRoute` y no se resetea cuando `isAuthenticated` cambia a `false`. Si la sesión expira mientras el drawer está abierto, al volver a iniciar sesión el drawer aparece abierto inesperadamente.
- **Solución técnica y UX/UI concreta:** Agregar `useEffect(() => { if (!isAuthenticated) setSyncDrawerOpen(false); }, [isAuthenticated]);` en `SyncProvider`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

---

### Módulo 2: Módulo de Taller Interno (`/workshop` y `/workshop/:id`)

> **Lo que funciona bien ✓:** Cero colores Tailwind hardcodeados, cero sombras y 100% WCAG AA en pares sólidos OKLCH; matriz de permisos `ADMIN`/`RECEPTION`/`TECHNICIAN` espejada entre `utils.ts` y `workshop/permissions.py`; generador vectorial Code128B sin dependencias externas (`barcode.py`); propagación dinámica de `Organization` a la boleta PDF (`pdf_config.py`); `NewWorkshopOrderModal` con focus trap, scroll lock, `isDirty` y creación anidada de clientes; selector `<select>` táctil con rollback optimista en Kanban/Lista.

#### CRIT-01 · Backend no bloquea edición de órdenes `DELIVERED`/`CANCELLED` ni controla transiciones; reapertura corrompe firmas y UI permite editar/entregar `CANCELLED`
- **ID y Severidad:** `CRIT-01` — **Crítico** | **Tipo:** `Funcional` / `Permisos-Seguridad`
- **Heurística / Criterio:** Integridad de máquina de estados y auditoría · Heurística #5 (Prevención de errores)
- **Archivo(s) y componente(s):** `backend/workshop/views.py` (`perform_update` L199-216, `change_status` L224-270, `WorkshopOrderItemViewSet` y `WorkshopOrderPhotoViewSet` L319-387), `backend/workshop/serializers.py` (`WorkshopOrderDetailSerializer` L214-261), `frontend/src/pages/WorkshopOrderDetailPage.tsx` (L183-186, L586), `frontend/src/features/workshop/detail/WorkshopSignaturesSection.tsx` (L119, L214)
- **Descripción del problema:** (1) `WorkshopOrderDetailSerializer` no marca `status`, `delivered_at`, `delivered_to_name`, `delivery_signature` ni `intake_signature` como `read_only_fields`, permitiendo saltar `/status/` mediante `PATCH /orders/{id}/`. (2) Ningún endpoint bloquea editar ficha, ítems o fotos en órdenes `DELIVERED` o `CANCELLED`. (3) `change_status` permite cualquier salto arbitrario (`CANCELLED → DELIVERED`, `DELIVERED → IN_PROGRESS`) sin invalidar `delivered_at`/`delivery_signature`, permitiendo alterar montos y re-entregar con la firma previa del cliente intacta. (4) En frontend, `canEditOrderContent` solo excluye `DELIVERED`, permitiendo editar y hasta **"Entregar y firmar" órdenes `CANCELLED`**.
- **Solución técnica y UX/UI concreta:** En backend: (1) añadir `status` y `delivered_at` a `read_only_fields` en `WorkshopOrderDetailSerializer`; (2) rechazar con `409 Conflict` cualquier mutación (`PATCH` orden, CRUD ítems/fotos) si `order.status in (DELIVERED, CANCELLED)`; (3) definir tabla de transiciones válidas en `change_status` (prohibir `CANCELLED → DELIVERED`; restringir reapertura desde estados terminales solo a `ADMIN` con `notes` obligatorio y limpiando `delivered_at`/`delivery_signature`/`delivered_to_name` al reabrir desde `DELIVERED`). En frontend: calcular `canEditOrderContent = canModify && order.status !== 'DELIVERED' && order.status !== 'CANCELLED'`, ocultar firma/entrega en `CANCELLED` y bloquear el selector de estado para no-admin cuando la orden sea terminal. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### CRIT-02 · Filtro `|escapejs` dentro de CSS `@page` corrompe el pie de página del PDF de Taller
- **ID y Severidad:** `CRIT-02` — **Crítico** | **Tipo:** `Funcional`
- **Heurística / Criterio:** Integridad documental PDF · Heurística #2 (Correspondencia con el mundo real)
- **Archivo(s) y componente(s):** `backend/workshop/templates/workshop/workshop_order_pdf.html` (regla `@page @bottom-left`, líneas `10-15`), `backend/workshop/pdf.py`
- **Descripción del problema:** La plantilla usa `content: "{{ company.name|escapejs }} · Orden de Taller #{{ order.order_number|escapejs }} · TRAZIX";`. `escapejs` de Django emite escapes JavaScript `\u0026`, `\u002D`, `\u0027`, `\u0022` que **no son válidos en cadenas CSS**. WeasyPrint imprime texto corrupto literal (ej. `PC u0026 Chips` o `Techu002DLab`) en el pie de página de cada boleta cuya empresa tenga `&`, `-`, `'` o `"`.
- **Solución técnica y UX/UI concreta:** En `backend/workshop/pdf.py`, construir un helper `_escape_css_string(value)` que elimine saltos de línea y escape únicamente `\` (`\\`) y `"` (`\"`), pasando `pdf_footer_left` ya saneado al contexto (o usando un template filter dedicado `escapecss`) en lugar de `|escapejs`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### CRIT-03 · Correlativo `sequence_number`/`order_number` global entre organizaciones con lock por organización
- **ID y Severidad:** `CRIT-03` — **Crítico** | **Tipo:** `Funcional` / `Permisos-Seguridad`
- **Heurística / Criterio:** Aislamiento multi-tenant y concurrencia transaccional en PostgreSQL
- **Archivo(s) y componente(s):** `backend/workshop/models.py` (`WorkshopOrder.sequence_number`, `order_number`, `barcode_value`, `save`, líneas `47-57, 123-128, 191-215`)
- **Descripción del problema:** `sequence_number` y `order_number` tienen `unique=True` global y `save()` calcula `Max("sequence_number")` sobre toda la tabla mientras `select_for_update()` solo bloquea la fila de `self.organization`. Esto provoca: (1) colisiones concurrentes (`IntegrityError`) entre organizaciones distintas; (2) fuga de información de volumen multi-tenant (los folios de la Org A saltan `#A1001 → #A1008`).
- **Solución técnica y UX/UI concreta:** Crear migración reemplazando `unique=True` por `UniqueConstraint(fields=["organization", "sequence_number"])` y `UniqueConstraint(fields=["organization", "order_number"])` (y `UniqueConstraint(fields=["organization", "barcode_value"])`), y filtrar `WorkshopOrder.objects.filter(organization_id=self.organization_id).aggregate(Max("sequence_number"))` dentro de `transaction.atomic()` con `Organization.objects.select_for_update().get(pk=self.organization_id)`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### CRIT-04 · Fallo parcial al subir fotos en Taller descarta silenciosamente las fotos que fallaron y cierra el cargador
- **ID y Severidad:** `CRIT-04` — **Crítico** | **Tipo:** `Funcional` / `UX-UI`
- **Heurística / Criterio:** Heurística #5 (Prevención de errores) y #9 (Recuperación de errores) · Seguimiento `workshop_module_ux_audit.md` (`M-06`)
- **Archivo(s) y componente(s):** `frontend/src/pages/WorkshopOrderDetailPage.tsx` (`handleUploadPhotos`, líneas `415-456`), `frontend/src/features/workshop/detail/WorkshopPhotoGallerySection.tsx` (`handleSubmitUpload`, líneas `131-142`)
- **Descripción del problema:** Cuando el técnico sube un lote de fotos y algunas tienen éxito pero otras fallan por corte de red (`uploadedCount > 0 && failedCount > 0`), `handleUploadPhotos` retorna `true`. `WorkshopPhotoGallerySection` interpreta `true` como éxito total, limpia `setPendingPhotos([])` y cierra el panel, borrando irreversiblemente las fotos fallidas de memoria.
- **Solución técnica y UX/UI concreta:** Cambiar el contrato de `onUploadPhotos` para retornar `{ uploadedIds: string[]; failedCount: number }`. En `WorkshopPhotoGallerySection`, filtrar `setPendingPhotos((prev) => prev.filter((p) => !uploadedIds.includes(p.id)))` y cerrar el cargador (`setShowUploader(false)`) únicamente cuando `failedCount === 0`, permitiendo reintentar solo las fallidas. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-06 · Desbordamiento numérico HTTP 500 en ítems de cotización + parseo erróneo de comas de miles y precio borrado como `Q 0.00`
- **ID y Severidad:** `HIGH-06` — **Alto** | **Tipo:** `Funcional`
- **Heurística / Criterio:** Heurística #5 (Prevención de errores) y #9 (Diagnóstico de errores)
- **Archivo(s) y componente(s):** `backend/workshop/models.py` (líneas `232-252, 264-273`), `backend/workshop/serializers.py` (`WorkshopOrderItemSerializer`, líneas `58-66`), `frontend/src/features/workshop/detail/WorkshopItemsTable.tsx` (líneas `30-34, 98-108, 139-152, 190-204, 651`)
- **Descripción del problema:** (1) En backend, `quantity * unit_price` puede superar `max_digits=12, decimal_places=2` (`9,999,999,999.99`), lanzando **HTTP 500 `DataError`** desde PostgreSQL. (2) En frontend, `parseNonNegativeNumber` hace `raw.replace(',', '.')`, convirtiendo `"1,250.00"` silenciosamente en `1.25`. (3) Borrar el precio en edición inline guarda `Q 0.00` sin error, y el `<form>` de alta carece de `noValidate`.
- **Solución técnica y UX/UI concreta:** En `WorkshopOrderItemSerializer.validate()`, validar que `subtotal <= Decimal("9999999999.99")` y que el total acumulado de la orden no supere el límite. En `WorkshopItemsTable.tsx`, añadir `noValidate`, exigir `editPrice.trim() !== ''`, rechazar entradas con formato ambiguo o parsear separadores de miles correctamente (`1,250.00` → `1250`), y añadir validación de tope superior. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-07 · PDF atribuye reparación al recepcionista sin técnico asignado y `WorkshopEquipmentCard` oculta técnicos inactivos o ajenos como `"Sin asignar"`
- **ID y Severidad:** `HIGH-07` — **Alto** | **Tipo:** `Funcional` / `Permisos-Seguridad`
- **Heurística / Criterio:** Heurística #1 (Visibilidad del estado), #2 (Mundo real) y #5 (Prevención de errores)
- **Archivo(s) y componente(s):** `backend/workshop/pdf.py` (líneas `56-61`), `backend/workshop/templates/workshop/workshop_order_pdf.html` (líneas `594, 864-865`), `frontend/src/pages/WorkshopOrderDetailPage.tsx` (líneas `199-219`), `frontend/src/features/workshop/detail/WorkshopEquipmentCard.tsx` (líneas `118, 180-182, 365-386`)
- **Descripción del problema:** (1) `pdf.py:56` usa `technician = order.assigned_technician or order.created_by`: si Recepción ingresó una orden sin técnico asignado, la boleta PDF imprime al recepcionista como `"Técnico"` y en `"Firma del Técnico"`. (2) En `WorkshopEquipmentCard`, si el técnico asignado fue desactivado (o si un técnico edita una orden que él creó pero luego Admin reasignó a otro colega), su UUID no está en `assignableTechnicians` y el `<select>` muestra visualmente `"Sin asignar"`, pudiendo desasignar accidentalmente al guardar.
- **Solución técnica y UX/UI concreta:** (1) En `pdf.py`, usar solo `order.assigned_technician` con fallback `"Sin asignar"` (y opcionalmente mostrar `order.created_by` como `"Recibido por"`). (2) En `WorkshopOrderDetailPage`/`WorkshopEquipmentCard`, inyectar siempre al `order.assigned_technician` actual en las opciones si no está presente (con etiqueta `(Inactivo)` si aplica), restringir la reasignación de técnico a `isAdmin || isReception` (o auto-asignación si `assigned_technician === null`) y espejar la restricción en `WorkshopOrderDetailSerializer.validate_assigned_technician`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-08 · Truncado silencioso en 625 órdenes (`fetchAllWorkshopOrders`), sobre-prefetch en `list` y sobrescritura de error de refresco con banner `'ok'`
- **ID y Severidad:** `HIGH-08` — **Alto** | **Tipo:** `Funcional`
- **Heurística / Criterio:** Heurística #1 (Visibilidad del estado del sistema) y #9 (Diagnóstico de errores)
- **Archivo(s) y componente(s):** `frontend/src/services/workshopApi.ts` (líneas `87-106`), `backend/workshop/views.py` (líneas `90-92`), `frontend/src/pages/WorkshopOrderDetailPage.tsx` (líneas `352-354, 372-374, 389-391, 429-441, 467-469`)
- **Descripción del problema:** (1) `fetchAllWorkshopOrders` corta en `page <= 25` (`625` órdenes) sin informar al usuario que faltan registros; además `list` prefetchea `status_history__changed_by` aunque `WorkshopOrderListSerializer` no lo usa. (2) En `WorkshopOrderDetailPage`, tras crear/editar/borrar un ítem o foto, si `loadOrder(..., { silent: true })` falla, la siguiente línea ejecuta incondicionalmente `setFeedback({ type: 'ok', ... })`, pisando el error y dejando totales viejos en pantalla.
- **Solución técnica y UX/UI concreta:** (1) En backend `WorkshopOrderViewSet.get_queryset()`, prefetchear `status_history__changed_by` solo cuando `self.action != "list"`, usar `Count` annotations para contadores de lista y devolver `{ items, complete, totalCount }` desde `fetchAllWorkshopOrders` con banner de aviso en UI cuando `!complete`. (2) Hacer que `loadOrder` retorne `boolean`; si falla el refresco tras mutación exitosa, mostrar aviso informativo `"Cambio guardado, pero no pudimos refrescar la orden. Pulsa Actualizar."`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-09 · Impresión PDF bloqueada por popups tras `await` + comportamiento offline roto en `/workshop` y `/workshop/:id`
- **ID y Severidad:** `HIGH-09` — **Alto** | **Tipo:** `Funcional` / `UX-UI`
- **Heurística / Criterio:** Heurística #1 (Visibilidad del estado), #4 (Estándares de plataforma) y #9 (Recuperación de errores)
- **Archivo(s) y componente(s):** `frontend/src/pages/WorkshopOrderDetailPage.tsx` (líneas `172-178, 480-525, 571-578`), `frontend/src/features/workshop/useWorkshopBoard.ts` (líneas `189-199`), `frontend/src/db/indexedDb.ts`
- **Descripción del problema:** (1) `window.open(url, '_blank')` se ejecuta después de `await downloadWorkshopOrderPdf(...)` (0.5–5s), perdiendo el gesto de usuario y activando bloqueadores de popups en Safari iOS/macOS; además el `ObjectURL` se revoca a los 60s rompiendo la impresión diferida. (2) Abrir `/workshop` sin red lanza la petición de todas formas, pinta un cuadro rojo de error sobre el aviso offline con `"Reintentar"` deshabilitado, y al volver internet no recarga automáticamente (mismo fallo en `/workshop/:id`, donde `"Reintentar"` tampoco se deshabilita offline).
- **Solución técnica y UX/UI concreta:** (1) Pre-abrir la ventana síncronamente antes del `await` en `mode === 'print'` (`const win = window.open('', '_blank')`, asignar `win.location.href = url` tras descargar o cerrar en error) y revocar el ObjectURL solo al desmontar o tras 5–10 min. (2) Omitir la petición inicial si `!isOnline` mostrando estado offline limpio, añadir auto-recarga al transicionar `isOnline: false → true` en ambos views, deshabilitar `"Reintentar"` si `!isOnline`, y evaluar caché Dexie de solo lectura (`db.workshopOrders`) para consulta offline. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### HIGH-10 · `WorkshopDeliveryConfirmModal` sin focus trap y conflicto de tecla `Escape` con `CameraCapture` dentro de `NewWorkshopOrderModal`
- **ID y Severidad:** `HIGH-10` — **Alto** | **Tipo:** `Accesibilidad` / `UX-UI`
- **Heurística / Criterio:** WCAG 2.1 SC 2.1.2 / WAI-ARIA Dialog Pattern · Heurística #3 (Control y libertad)
- **Archivo(s) y componente(s):** `frontend/src/features/workshop/WorkshopDeliveryConfirmModal.tsx` (líneas `32-54`), `frontend/src/features/workshop/NewWorkshopOrderModal.tsx` (líneas `277-289`), `frontend/src/components/CameraCapture.tsx` (líneas `150-157, 544-594`)
- **Descripción del problema:** (1) `WorkshopDeliveryConfirmModal` no implementa trampa de foco `Tab`/`Shift+Tab` ni restaura el foco al disparador al cerrarse. (2) Al abrir una foto en pantalla completa dentro de `NewWorkshopOrderModal` y pulsar `Escape`, el listener global de `CameraCapture` y el de `NewWorkshopOrderModal` disparan simultáneamente, abriendo el diálogo `"¿Descartar esta orden?"` o cerrando el modal padre entero.
- **Solución técnica y UX/UI concreta:** Integrar el hook compartido `useDialogA11y` (focus trap + `previousFocusRef`) en `WorkshopDeliveryConfirmModal`; montar el visor de `CameraCapture` en `createPortal` (o reutilizar `PhotoLightboxModal`) con manejo `Escape` en fase `capture` llamando `e.stopImmediatePropagation()` para que no alcance al modal padre. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### HIGH-11 · Confirmación de borrado de foto desborda en `360px` y 12+ botones móviles de Taller miden `< 44px`
- **ID y Severidad:** `HIGH-11` — **Alto** | **Tipo:** `UX-UI` / `Accesibilidad`
- **Heurística / Criterio:** Ergonomía táctil WCAG 2.5.5 / `design.md` (`≥ 44px` en `< 640px`) · Seguimiento `workshop_module_ux_audit.md` (`C-04`, `M-06`, `m-05`)
- **Archivo(s) y componente(s):** `frontend/src/features/workshop/detail/WorkshopPhotoGallerySection.tsx` (L298, L309, L353, L399, L409-438), `WorkshopEquipmentCard.tsx` (L204, L238, L249, L591), `WorkshopItemsTable.tsx` (L387, L395, L408, L417), `WorkshopOrderSidebar.tsx` (L205, L213, L315), `WorkshopKanbanBoard.tsx` (L132), `WorkshopSignaturesSection.tsx` (L331), `WorkshopOrderDetailPage.tsx` (L593-599)
- **Descripción del problema:** (1) En `360px`, la grilla `grid-cols-2` de fotos produce tarjetas de `~155×116px`: al pulsar eliminar, la confirmación inline con `Cancelar` + `Eliminar` lado a lado se recorta dentro de `overflow-hidden`. (2) Clases explícitas (`min-h-[36px]`, `min-h-[40px]`, `min-h-[42px]`, `h-9 w-9`) sobreescriben la regla móvil `44px` de `index.css` en más de 12 controles frecuentes de Taller.
- **Solución técnica y UX/UI concreta:** Elevar todos los botones móviles afectados a `min-h-[44px]` / `h-11 w-11` (reduciendo con `sm:`/`lg:` en escritorio) y presentar la confirmación de borrado de foto en móvil apilada (`flex-col`) o mediante una franja/diálogo compacto fuera de la miniatura para evitar recorte en `360px`. **Requiere refactorización visual con `pbakaus/impeccable`**.
- **Fase asignada:** `Fase 3`

#### HIGH-12 · Kanban `xl:grid-cols-5` estrangula tarjetas a `~149px` y nomenclatura ambigua (`"Entrega"` vs `"Listo"`) induce cierres accidentales
- **ID y Severidad:** `HIGH-12` — **Alto** | **Tipo:** `UX-UI`
- **Heurística / Criterio:** Heurística #4 (Consistencia y estándares), #5 (Prevención de errores) y #8 (Estética y minimalismo) · Seguimiento `workshop_module_ux_audit.md` (`M-03`)
- **Archivo(s) y componente(s):** `frontend/src/features/workshop/WorkshopKanbanBoard.tsx` (L141), `frontend/src/types/workshop.ts` (L177-184, L200-236), `frontend/src/features/workshop/WorkshopOrderList.tsx` (L105, L185), `backend/workshop/models.py` (L32-38)
- **Descripción del problema:** (1) En laptops `1280–1366px`, `max-w-6xl` + `xl:grid-cols-5` deja solo `~149px` útiles por tarjeta Kanban, truncando clientes/equipos a ~14 caracteres; en `768–1279px`, `md:grid-cols-3` parte el flujo en 2 filas rompiendo el drag-and-drop horizontal. (2) Las abreviaciones forzadas usan `"Entrega"` para `READY_FOR_DELIVERY` y `"Listo"` para `DELIVERED`: un técnico que busca `"Listo"` pensando en *"Listo para entrega"* dispara `DELIVERED` (cierre). Además backend/PDF dicen `"En proceso"`/`"Pendiente de aprobación"` mientras la UI dice `"En progreso"`/`"Pendiente confirmación"`.
- **Solución técnica y UX/UI concreta:** (1) Dotar a cada columna Kanban de ancho mínimo `min-w-[232px]` dentro de un contenedor `overflow-x-auto snap-x` en `< 2xl` (o permitir ancho ampliado en `/workshop`). (2) Unificar un único glosario en `backend/workshop/models.py`, `WORKSHOP_STATUS_LABELS` y `WORKSHOP_KANBAN_COLUMNS`: `Nuevo`, `En progreso`, `Pendiente confirmación`, `Lista para entrega`, `Entregado`, `Cancelado` (eliminando `"Listo"` como alias de `DELIVERED`). **Requiere refactorización visual con `pbakaus/impeccable`**.
- **Fase asignada:** `Fase 3`

#### HIGH-13 · Asimetría en reglas de entrega, dropdown de Sidebar atascado al cancelar y ausencia de campo `intake_signed_by_name`
- **ID y Severidad:** `HIGH-13` — **Alto** | **Tipo:** `Funcional` / `UX-UI`
- **Heurística / Criterio:** Heurística #4 (Consistencia), #2 (Mundo real) y #1 (Visibilidad) · Seguimiento `workshop_module_ux_audit.md` (`C-01`, `C-03`)
- **Archivo(s) y componente(s):** `frontend/src/features/workshop/WorkshopDeliveryConfirmModal.tsx` (L176-188), `frontend/src/features/workshop/detail/WorkshopSignaturesSection.tsx` (L88-98, L165-167), `frontend/src/features/workshop/detail/WorkshopOrderSidebar.tsx` (L57-61, L89-92), `frontend/src/features/workshop/useWorkshopBoard.ts` (L475-481), `frontend/src/features/workshop/NewWorkshopOrderModal.tsx` (L395-405), `backend/workshop/models.py`, `backend/workshop/templates/workshop/workshop_order_pdf.html` (L882-888)
- **Descripción del problema:** (1) El tablero permite entregar sin firma (`WorkshopDeliveryConfirmModal`), pero `/workshop/:id` exige firma obligatoria sin alternativa. (2) En `/workshop/:id`, elegir `Entregado` en el sidebar y cancelar el panel de firma deja el `<select>` atascado en `"Entregado"`. (3) En `useWorkshopBoard.ts:475`, `setPendingDeliveryOrder(null)` se llama antes del `await`, inutilizando `isSubmitting`. (4) El nombre de quien firma la recepción (`signedByName`) sigue pegándose a `general_notes` en lugar de guardarse en un campo propio, por lo que ficha y PDF atribuyen la firma de ingreso al contacto principal del cliente aunque haya firmado un mensajero.
- **Solución técnica y UX/UI concreta:** (1) Unificar la regla de entrega (p. ej. exigir firma por defecto con opción controlada "Entregar sin firma" solo si negocio lo permite, consistente en Tablero y Detalle) y esperar la promesa antes de cerrar `WorkshopDeliveryConfirmModal`. (2) Reiniciar `selectedStatus` en `WorkshopOrderSidebar` al cancelar `showDeliveryPanel`. (3) Añadir `intake_signed_by_name = models.CharField(max_length=150, blank=True)` en `WorkshopOrder`, enviarlo desde `NewWorkshopOrderModal` y priorizarlo en `WorkshopSignaturesSection` y `workshop_order_pdf.html`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### MED-07 · Imposible filtrar `DELIVERED`/`CANCELLED` en `/workshop`, KPI `"Nuevas"` engañoso y discrepancia de alcance Dashboard vs Taller para `TECHNICIAN`
- **ID y Severidad:** `MED-07` — **Medio** | **Tipo:** `UX-UI` / `Funcional`
- **Heurística / Criterio:** Heurística #4 (Consistencia), #6 (Reconocimiento) y #7 (Flexibilidad y eficiencia) · Seguimiento `workshop_module_ux_audit.md` (`M-01`)
- **Archivo(s) y componente(s):** `frontend/src/features/workshop/WorkshopKpiStrip.tsx` (L26-59), `frontend/src/features/workshop/WorkshopFiltersBar.tsx` (L79-145), `frontend/src/features/workshop/WorkshopKanbanBoard.tsx` (L115-138), `backend/workshop/views.py` (L84-126)
- **Descripción del problema:** (1) No existe forma de filtrar únicamente órdenes `DELIVERED` o `CANCELLED` en la vista Lista, y el contador `"Mostrando X de Y"` en Kanban incluye canceladas que no se muestran en columnas. (2) La tarjeta KPI `"Nuevas"` muestra `counts.urgentCount` global de todo el taller aunque haya `0` nuevas. (3) Para `TECHNICIAN`, `/orders/summary/` (widget del Dashboard) cuenta solo `assigned_technician=request.user`, mientras `/workshop` lista toda la organización, generando cifras distintas sin explicación clara.
- **Solución técnica y UX/UI concreta:** Añadir un selector compacto de estado (incluyendo `Entregado` y `Cancelado`) en `WorkshopFiltersBar`; mover el conteo global de urgentes al chip `"Solo urgentes (N)"` y mostrar en `"Nuevas"` solo urgentes de estado `NEW`; reflejar canceladas excluidas en el resumen del Kanban; y etiquetar claramente `"Mis órdenes asignadas"` en el widget del Dashboard para técnicos (o alinear el filtro). **Requiere refactorización visual con `pbakaus/impeccable`** (ajuste de `WorkshopKpiStrip` y `WorkshopFiltersBar`).
- **Fase asignada:** `Fase 3`

#### MED-08 · `"Descartar"` borra diagnóstico sin confirmación y `/workshop/:id` carece de guardia al navegar fuera con cambios sin guardar
- **ID y Severidad:** `MED-08` — **Medio** | **Tipo:** `UX-UI`
- **Heurística / Criterio:** Heurística #5 (Prevención de errores) y #3 (Control y libertad) · Seguimiento `workshop_module_ux_audit.md` (`C-05`)
- **Archivo(s) y componente(s):** `frontend/src/features/workshop/detail/WorkshopDiagnosisSection.tsx` (L57-61, L171-181), `frontend/src/features/workshop/detail/WorkshopEquipmentCard.tsx` (L68-99), `frontend/src/pages/WorkshopOrderDetailPage.tsx`
- **Descripción del problema:** Un toque accidental en `"Descartar"` dentro de Diagnóstico Técnico borra párrafos completos al instante sin confirmación; y salir de `/workshop/:id` vía `"Volver al tablero"` o barra de navegación pierde cambios no guardados en Diagnóstico o Ficha del equipo.
- **Solución técnica y UX/UI concreta:** Implementar confirmación inline de 2 pasos en `"Descartar"` de `WorkshopDiagnosisSection`, y conectar `useBlocker` + `beforeunload` en `WorkshopOrderDetailPage` cuando cualquiera de sus secciones reporte `isDirty`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### MED-09 · PIN del equipo en texto plano en PDF, archivos huérfanos en disco sin límite base64 y `recalculate_total()` sin `updated_at`
- **ID y Severidad:** `MED-09` — **Medio** | **Tipo:** `Permisos-Seguridad` / `Funcional`
- **Heurística / Criterio:** Privacidad de credenciales, higiene de almacenamiento y auditoría de timestamps
- **Archivo(s) y componente(s):** `backend/workshop/templates/workshop/workshop_order_pdf.html` (L651-654), `backend/workshop/models.py` (L105-118, L174-180, L283-317), `backend/workshop/serializers.py` (L18-35, L69-83), `backend/workshop/pdf.py` (L77)
- **Descripción del problema:** (1) Aunque la UI enmascara `equipment_password` (`••••••••`), la boleta PDF entregable al cliente lo imprime en texto claro. (2) Eliminar fotos deja archivos huérfanos en `MEDIA_ROOT`, y `WorkshopBase64OrImageField` no impone límite de tamaño (riesgo de payloads desmedidos). (3) `recalculate_total()` usa `.update(total_amount=total)` sin actualizar `updated_at`, rompiendo el ordenamiento por actividad reciente.
- **Solución técnica y UX/UI concreta:** (1) Enmascarar `equipment_password` en la boleta PDF por defecto (`"Registrada (uso interno)"`), con parámetro opcional `?include_password=1` solo para copia interna. (2) Añadir señal `post_delete` (vía `transaction.on_commit`) para borrar el archivo físico y limitar tamaño en `WorkshopBase64OrImageField` (≤ 5 MB fotos, ≤ 1 MB firmas). (3) Actualizar `updated_at=timezone.now()` en `recalculate_total()` y usar `computed_total` en `pdf.py`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### MED-10 · Validación nativa mezclada con validación custom (`noValidate`) y labels/teclado numérico incompletos en edición de Taller
- **ID y Severidad:** `MED-10` — **Medio** | **Tipo:** `Accesibilidad` / `UX-UI`
- **Heurística / Criterio:** Heurística #4 (Consistencia) y #9 (Errores) · WCAG 1.3.1 (Labels) · Seguimiento `workshop_module_ux_audit.md` (`M-05`)
- **Archivo(s) y componente(s):** `frontend/src/features/workshop/detail/WorkshopEquipmentCard.tsx` (L300), `frontend/src/features/workshop/detail/WorkshopItemsTable.tsx` (L297-325, L495, L507, L688, L706)
- **Descripción del problema:** Los `<form>` de `WorkshopEquipmentCard` y `WorkshopItemsTable` omiten `noValidate`, mezclando burbujas del navegador con alertas propias; en edición móvil de ítems, los `<label>` de `Unidades` y `Precio (Q)` no tienen `htmlFor`, y los campos numéricos carecen de `inputMode="decimal"`.
- **Solución técnica y UX/UI concreta:** Añadir `noValidate` a ambos formularios, enlazar `htmlFor`/`id` únicos en edición móvil de ítems y agregar `inputMode="decimal"` en todos los inputs de cantidad y precio. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### LOW-03 · Micro-etiquetas `text-[10px]`, clase `.measured` aplicada a nombres propios y contraste bajo en placeholders del PDF
- **ID y Severidad:** `LOW-03` — **Bajo** | **Tipo:** `UX-UI` / `Accesibilidad`
- **Heurística / Criterio:** Cumplimiento tipográfico `design.md` y legibilidad impresa WCAG AA
- **Archivo(s) y componente(s):** `frontend/src/features/workshop/detail/WorkshopOrderSidebar.tsx` (L369, L376, L386-395, L406, L410-419), `WorkshopSignaturesSection.tsx` (L179), `WorkshopOrderCard.tsx` (L89), `backend/workshop/templates/workshop/workshop_order_pdf.html` (L312, L487)
- **Descripción del problema:** Cinco etiquetas usan `10px` (difícil de leer en móvil/impresión), `.measured` (monoespaciada) envuelve nombres propios en el historial de estados en lugar de solo las fechas, y `.muted-empty`/`.signature-placeholder` del PDF usan `#94a3b8` sobre blanco (`2.56:1`).
- **Solución técnica y UX/UI concreta:** Subir `text-[10px]` a `text-[11px]`, restringir `.measured` a los `<span>` de fecha/hora, y oscurecer `#94a3b8` a `#64748b` (`4.76:1`) en `workshop_order_pdf.html`. **Requiere refactorización visual con `pbakaus/impeccable`**.
- **Fase asignada:** `Fase 3`

#### LOW-04 · Redondeo binario en subtotales, detalles de plantilla PDF y limpieza de props/efectos en Taller
- **ID y Severidad:** `LOW-04` — **Bajo** | **Tipo:** `Funcional` / `Accesibilidad`
- **Heurística / Criterio:** Precisión numérica y calidad de implementación · Seguimiento `workshop_module_ux_audit.md` (`m-05`)
- **Archivo(s) y componente(s):** `frontend/src/features/workshop/detail/WorkshopItemsTable.tsx` (L98-108), `backend/workshop/templates/workshop/workshop_order_pdf.html` (L579-584, L685-687), `backend/workshop/pdf_config.py` (L27-62), `frontend/src/features/workshop/detail/WorkshopEquipmentCard.tsx` (L225-255), `frontend/src/features/workshop/NewWorkshopOrderModal.tsx` (L183-229), `frontend/src/pages/WorkshopOrderDetailPage.tsx` (L711)
- **Descripción del problema:** (1) La vista previa de subtotales usa punto flotante binario (puede diferir `Q 0.01` vs `Decimal ROUND_HALF_UP`). (2) En el PDF, `website` sin `phone`/`email` imprime un `·` huérfano, `backup_notes` aparece en rama `else` redundante y las tarifas en cláusulas están hardcodeadas (`Q5.00`, `Q150.00`, `Q390.00`). (3) `discardConfirmOpen` en `WorkshopEquipmentCard` no enfoca el botón seguro; `NewWorkshopOrderModal` reinicia por cambio de `resetForm`; y `isAdmin={isAdmin || isReception}` en `WorkshopEquipmentCard` tiene nombre engañoso.
- **Solución técnica y UX/UI concreta:** Calcular vista previa en centavos enteros; armar `company_contact_parts` en `pdf.py`, limpiar la rama `else` y parametrizar tarifas en `pdf_config.py`; enfocar `"Seguir editando"` al abrir confirmación en `WorkshopEquipmentCard`; resetear `NewWorkshopOrderModal` con `prevOpenRef` y renombrar la prop a `canReassignTechnician`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

---

### Módulo 3: Tablero Operativo y Operación en Campo

> **Lo que funciona bien ✓:** Transacciones atómicas Dexie v3 con prioridad subida→pull y TTL de clientes; `SignaturePad` con superficie invariante claro/oscuro (`> 8:1`) y escalado DPR; separación clara entre estado de negocio y estado de sincronización (`StatusBadges.tsx`); `dateLocal.ts` y `assignmentSchedule.ts` sin desfases UTC; descarga segura de PDFs (`extractBlobApiError`); resolución completa de todos los bloqueantes v2 de `/new` y `/logs/:id`.

#### CRIT-05 · Pérdida silenciosa de borrador local y borrador huérfano al vincular asignación manualmente en Paso 1 de `/new`
- **ID y Severidad:** `CRIT-05` — **Crítico** | **Tipo:** `Funcional`
- **Heurística / Criterio:** Heurística #5 (Prevención de errores) · Integridad Offline-First
- **Archivo(s) y componente(s):** `frontend/src/features/service-log-wizard/useServiceLogWizard.ts` (L78-79, L240-248, L316, L431-434, L861), `frontend/src/features/dashboard/DraftsBanner.tsx` (L80-82), `frontend/src/hooks/useAssignments.ts` (L81-82, L697)
- **Descripción del problema:** Al abrir `/new` sin query param, `draftKey` es `'new'`. Si el técnico vincula manualmente una asignación en Paso 1 (`selectPendingAssignment`), el borrador se guarda bajo la clave `'new'` con `assignmentId: <id>`. Sin embargo, `DraftsBanner` y `AssignmentsPage` reanudan el borrador navegando a `/new?assignment=<id>`, donde `draftKey` pasa a ser `'assignment:<id>'`: `getServiceLogDraft('assignment:<id>')` devuelve `undefined`, perdiendo silenciosamente hallazgos, checklist, fotos y firma; además al guardar la bitácora se borra `'assignment:<id>'` y el borrador `'new'` queda huérfano permanentemente en `DraftsBanner`.
- **Solución técnica y UX/UI concreta:** (1) En `selectPendingAssignment`, migrar el borrador en Dexie de `'new'` a `'assignment:' + assignment.id` y actualizar la URL con `navigate(\`/new?assignment=${encodeURIComponent(assignment.id)}\`, { replace: true })`. (2) Al cargar el wizard, si `getServiceLogDraft(draftKey)` es `undefined` y existe `assignmentParam`, buscar fallback por `d.assignmentId === assignmentParam`. (3) Al guardar exitosamente, eliminar también cualquier borrador `'new'` cuyo `assignmentId` coincida. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### CRIT-06 · Selector de técnicos en `/assignments` incluye rol `RECEPTION` disfrazado como `(Técnico)` y falla con HTTP 400
- **ID y Severidad:** `CRIT-06` — **Crítico** | **Tipo:** `Funcional` / `Permisos-Seguridad`
- **Heurística / Criterio:** Heurística #5 (Prevención de errores) y #2 (Correspondencia con el mundo real) · Regresión post-v2
- **Archivo(s) y componente(s):** `frontend/src/hooks/useAssignments.ts` (L14, L182, L221-237, L431, L478), `frontend/src/components/assignments/AssignmentFormModal.tsx` (L185-196), referencia backend: `backend/logs/serializers.py` (L534-539) y `backend/logs/views.py` (`OrganizationTechnicianViewSet`, L170-188)
- **Descripción del problema:** `useAssignments.ts` llama `fetchOrganizationUsers()` (`/api/v1/users/`) en vez de `fetchOrganizationTechnicians()` (`/api/v1/technicians/`). No filtra `u.role !== 'RECEPTION'`, y `AssignmentFormModal.tsx:188` aplica `u.role === 'ADMIN' ? 'Admin' : 'Técnico'`, mostrando a personal de Recepción como `(Técnico)`. Al guardar la asignación, el backend rechaza con `400 Bad Request`.
- **Solución técnica y UX/UI concreta:** Reemplazar `fetchOrganizationUsers` por `fetchOrganizationTechnicians` en `useAssignments.ts`, añadir filtro defensivo `u.role !== 'RECEPTION'` en `activeTechnicians` y `techFilterOptions`, y mapear explícitamente las 3 etiquetas de rol en `AssignmentFormModal.tsx`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-14 · Backend no impide modificar, reabrir, subir fotos ni sobrescribir firmas en bitácoras `CLOSED`
- **ID y Severidad:** `HIGH-14` — **Alto** | **Tipo:** `Permisos-Seguridad` / `Funcional`
- **Heurística / Criterio:** Integridad de auditoría / defensa en profundidad (validación existente solo en UI)
- **Archivo(s) y componente(s):** `backend/logs/views.py` (`create` L400-412, `update` L462-473, `upload_photo` L506-548, `upload_signature` L561-578), `backend/logs/serializers.py` (L339-435), `frontend/src/hooks/useSyncQueue.ts` (L336-388)
- **Descripción del problema:** La UI promete inmutabilidad al cerrar una bitácora (`CloseLogConfirmModal`), pero el backend permite que el dueño haga `PUT`/`PATCH` reabriendo a `DRAFT`, altere `findings`/`work_done`, suba fotos o sobrescriba `signature_image` y `signed_by_name` en una bitácora `CLOSED`. *(Nota crítica de implementación: `useSyncQueue.ts:336-388` actualmente sube `upsertServiceLog` con `status: 'CLOSED'` antes de `uploadServicePhoto` y `uploadServiceSignature`.)*
- **Solución técnica y UX/UI concreta:** (1) Ajustar `useSyncQueue.ts` para que, si un registro nuevo local llega a cola ya como `CLOSED` con fotos/firma pendientes, primero haga `upsertServiceLog` en estado `SYNCED`/`SIGNED`, suba fotos y firma, y por último haga `PATCH { status: 'CLOSED' }`. (2) En `ServiceLogViewSet`, rechazar con `409 Conflict` toda mutación (`create` upsert, `update`, `upload_photo`, `upload_signature`) cuando la instancia existente ya tenga `status == CLOSED`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-15 · `WorkshopSummaryWidget` no es accionable, `useWorkshopBoard` ignora query params y errores de recarga quedan ocultos
- **ID y Severidad:** `HIGH-15` — **Alto** | **Tipo:** `Funcional` / `UX-UI`
- **Heurística / Criterio:** Heurística #1 (Visibilidad del estado), #4 (Consistencia con `DashboardKpiStrip`) y #7 (Eficiencia)
- **Archivo(s) y componente(s):** `frontend/src/features/dashboard/WorkshopSummaryWidget.tsx` (L26-55, L135-245), `frontend/src/features/workshop/useWorkshopBoard.ts` (L72-76)
- **Descripción del problema:** (1) Las 4 tarjetas métricas del widget son `<div>` estáticos no clicables; solo existe el enlace general `"Ir al Taller"`. (2) `useWorkshopBoard.ts` no lee `useSearchParams()`, impidiendo deep-links como `/workshop?status=READY_FOR_DELIVERY` o `/workshop?urgent=1`. (3) Si el widget ya tenía datos y falla una recarga posterior (ej. al reconectar), `hasError` no se muestra porque la rama de error exige `summary === null`. (4) En `360px`, el desglose `0 nuevas · 3 en proc. · 2 pend.` con `truncate` se corta antes de `pend.`.
- **Solución técnica y UX/UI concreta:** (1) Leer y sincronizar `status`, `urgent`, `technician` y `search` con `useSearchParams()` en `useWorkshopBoard.ts`. (2) Convertir las celdas de `WorkshopSummaryWidget` en `<Link>` clicables hacia `/workshop`, `/workshop?urgent=1`, `/workshop?status=READY_FOR_DELIVERY` y `/workshop?status=DELIVERED`. (3) Mostrar aviso compacto de error + botón `"Reintentar"` cuando `summary !== null && hasError`, y usar `flex-wrap` en el desglose de `Activas` para `360px`. **Requiere refactorización visual con `pbakaus/impeccable`** (tarjetas interactivas coherentes con `DashboardKpiStrip`).
- **Fase asignada:** `Fase 2`

#### HIGH-16 · Race condition en `CameraCapture` sobrescribe/resucita fotos al comprimir + `NextAssignmentCard` no marca `IN_PROGRESS`
- **ID y Severidad:** `HIGH-16` — **Alto** | **Tipo:** `Funcional`
- **Heurística / Criterio:** Heurística #5 (Prevención de errores) y #1 (Visibilidad del estado)
- **Archivo(s) y componente(s):** `frontend/src/components/CameraCapture.tsx` (L113-119, L159-237, L295, L456), `frontend/src/features/dashboard/NextAssignmentCard.tsx` (L28, L84-90), `frontend/src/features/service-log-wizard/useServiceLogWizard.ts` (L240-248)
- **Descripción del problema:** (1) En `CameraCapture.tsx:229`, tras el `await` de compresión (1–3s), `onChange([...photos, ...addedPhotos])` usa la prop `photos` del closure inicial: si el técnico editó notas o borró una foto mientras otra se comprimía, esos cambios se sobrescriben y la foto borrada resucita. Además `URL.createObjectURL` se invoca durante el render (impuro bajo React 18). (2) Pulsar `"Iniciar bitácora"` en `NextAssignmentCard` (o vincular en Paso 1 de `/new`) navega sin actualizar la asignación `PENDING` a `IN_PROGRESS` (a diferencia de `useAssignments.ts:673-695`), dejando al supervisor viendo la orden como pendiente/vencida toda la visita.
- **Solución técnica y UX/UI concreta:** (1) Usar `photosRef.current` al emitir `onChange` tras comprimir en `CameraCapture` y migrar la gestión de ObjectURLs a `useEffect` (hook compartido `useBlobUrls`). (2) Extraer un helper `markAssignmentInProgressOfflineFirst` y ejecutarlo desde `NextAssignmentCard` y al vincular una orden `PENDING` en `useServiceLogWizard`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-17 · Seis diálogos/lightboxes de Campo carecen de focus trap (`Tab`) y/o portal + scroll-lock + restauración de foco
- **ID y Severidad:** `HIGH-17` — **Alto** | **Tipo:** `Accesibilidad`
- **Heurística / Criterio:** WCAG 2.1 AA SC 2.1.2 / 2.4.3 · WAI-ARIA Dialog Pattern · Seguimiento `dashboard_pwa_ux_audit_v2.md` (`N-02`) y `log_detail_ux_audit_v2.md` (`N-02`)
- **Archivo(s) y componente(s):** `frontend/src/components/CameraCapture.tsx` (L544-594), `frontend/src/pages/NewServiceLogPage.tsx` (L119-163), `frontend/src/features/dashboard/DraftsBanner.tsx` (L18-27, L137-215), `frontend/src/components/log-detail/PhotoLightboxModal.tsx` (L40-77), `frontend/src/components/log-detail/CloseLogConfirmModal.tsx` (L30-52), `frontend/src/components/log-detail/NotifyReportModal.tsx` (L44-66)
- **Descripción del problema:** Estos 6 diálogos `role="dialog" aria-modal="true"` permiten que `Tab` escape al fondo inactivo; además `CameraCapture` y el diálogo `useBlocker` de `NewServiceLogPage` no usan `createPortal` ni bloquean scroll del `body` (y dentro de modales padre el lightbox de `CameraCapture` puede recortarse).
- **Solución técnica y UX/UI concreta:** Crear un hook reutilizable `useDialogA11y` (portal + scroll lock con contador de modales activos + focus trap + `Escape` + restauración de foco) y aplicarlo en los 6 diálogos. En `CameraCapture`, reutilizar `PhotoLightboxModal` directamente para unificar portal, navegación `Prev`/`Next` y teclado. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### MED-11 · Micro-controles táctiles `~22px` en `AssignmentCard`/`AssignmentFormModal` + banner de error fuera de vista en `ClientFormModal`
- **ID y Severidad:** `MED-11` — **Medio** | **Tipo:** `UX-UI` / `Accesibilidad`
- **Heurística / Criterio:** Ergonomía móvil `≥ 44px` · Heurística #9 (Diagnóstico de errores) · Seguimiento `assignments_ux_audit_v2.md` (`N-01`)
- **Archivo(s) y componente(s):** `frontend/src/components/assignments/AssignmentCard.tsx` (L143-151, L237-244, L265-290), `frontend/src/components/assignments/AssignmentFormModal.tsx` (L652-660), `frontend/src/components/ClientFormModal.tsx` (L442-467, L632-660)
- **Descripción del problema:** (1) `tel:`, `"Abrir en Maps"`, `"Copiar"` y `"Sin fecha"` miden `~22–24px` de alto en móvil, provocando fallos de toque; además `handleCopyAddress` usa solo `navigator.clipboard` sin fallback para HTTP local. (2) En `ClientFormModal`, el banner de error de servidor se ubica al tope del cuerpo scrollable (fuera del viewport móvil cuando el usuario pulsa `"Guardar"` en el footer fijo, a diferencia de `AssignmentFormModal`).
- **Solución técnica y UX/UI concreta:** Subir los controles táctiles móviles a `min-h-[40px]`–`min-h-[44px]` (`sm:` compacto en escritorio), extraer un helper `copyTextWithFallback` compartido con `LogAuditSidebar`, y anclar el banner `{error}` de `ClientFormModal` dentro del footer fijo justo sobre los botones de acción. **Requiere refactorización visual con `pbakaus/impeccable`** (espaciado limpio de metadatos en `AssignmentCard` a `360px`).
- **Fase asignada:** `Fase 2`

#### MED-12 · `LogDetailPage` sin protección al navegar fuera con cambios sin guardar y `SignaturePad.handleClear()` rompe reescalado al rotar
- **ID y Severidad:** `MED-12` — **Medio** | **Tipo:** `Funcional` / `UX-UI`
- **Heurística / Criterio:** Heurística #5 (Prevención de errores) · Ergonomía móvil/tablet
- **Archivo(s) y componente(s):** `frontend/src/pages/LogDetailPage.tsx` (L115-140), `frontend/src/components/SignaturePad.tsx` (L187, L219-229, L280-288)
- **Descripción del problema:** (1) `LogDetailPage` no usa `useBlocker` ni `beforeunload` cuando `isEditDirty || hasUnsavedSignature`, perdiendo ediciones o firma diferida si el usuario toca atrás o el menú. (2) `SignaturePad.handleClear()` pone `canvasCssSizeRef.current.width = 0` aunque el canvas ya esté montado (`!showSavedPreview`); si se vuelve a firmar y se rota la tableta, `scaleX` queda en `1` y recorta/descentra la firma.
- **Solución técnica y UX/UI concreta:** (1) Añadir `useBlocker` + `beforeunload` en `LogDetailPage` cuando `(isEditDirty || hasUnsavedSignature) && !actions.updatingLog`. (2) En `SignaturePad.handleClear()`, resetear `canvasCssSizeRef.current.width = 0` únicamente cuando `showSavedPreview === true`; en caso contrario, actualizarlo con `containerRef.current?.clientWidth`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### MED-13 · Inputs sin nombre accesible (`aria-label`), falta de `<h1>` en `/new` y ausencia de zoom en `PhotoLightboxModal`
- **ID y Severidad:** `MED-13` — **Medio** | **Tipo:** `Accesibilidad` / `UX-UI`
- **Heurística / Criterio:** WCAG 2.1 AA 1.3.1 / 2.4.6 / 4.1.2 · Heurística #7 (Flexibilidad y eficiencia)
- **Archivo(s) y componente(s):** `frontend/src/components/assignments/AssignmentsFilterBar.tsx` (L82-92), `frontend/src/features/service-log-wizard/ClientEquipmentStep.tsx` (L193, L280-294, L360), `frontend/src/features/service-log-wizard/ServiceChecklistStep.tsx` (L75, L115, L188-201), `frontend/src/components/CameraCapture.tsx` (L520-527), `frontend/src/pages/NewServiceLogPage.tsx` (L13-33, L136), `frontend/src/components/log-detail/PhotoLightboxModal.tsx` (L133-162)
- **Descripción del problema:** (1) Cuatro `<input>` carecen de `<label>`/`aria-label`, dependiendo solo de `placeholder`. (2) `/new` no tiene `<h1>` y 5 `<h2>` heredan `max-width: 30ch`. (3) `PhotoLightboxModal` no ofrece zoom (1x/2x), impidiendo inspeccionar números de serie o etiquetas pequeñas sin descargar la imagen.
- **Solución técnica y UX/UI concreta:** Añadir `aria-label` descriptivo a los 4 inputs, agregar un `<h1>` (`sr-only` o visible) en `WizardHeader.tsx` + `max-w-none` en los `<h2>`, e incorporar un toggle de zoom (`100% ↔ 200%` con doble clic/teclas `+`/`-` y contenedor `overflow-auto`) en `PhotoLightboxModal`. **Requiere refactorización visual con `pbakaus/impeccable`** (integración limpia del control de zoom en la barra del lightbox).
- **Fase asignada:** `Fase 2`

#### MED-14 · Reloj estático en `useDashboardData` y comparación lexicográfica de timestamps ISO
- **ID y Severidad:** `MED-14` — **Medio** | **Tipo:** `Funcional`
- **Heurística / Criterio:** Heurística #1 (Visibilidad del estado) · Consistencia temporal
- **Archivo(s) y componente(s):** `frontend/src/features/dashboard/useDashboardData.ts` (L262, L274, L310, L322, L392), `frontend/src/features/service-log-wizard/useServiceLogWizard.ts` (L120)
- **Descripción del problema:** A diferencia de `useAssignments.ts` (que actualiza `nowTick` cada 60s), `useDashboardData` calcula `new Date()` solo al mutar datos, por lo que `"Tu próxima visita"` no cambia a `"Vencida"` ni se refresca `"Visitas de hoy"` al cruzar medianoche. Además, las comparaciones `>` y `localeCompare` sobre cadenas ISO fallan al mezclar timestamps con `Z` (locales) y offsets (`-06:00` de Django).
- **Solución técnica y UX/UI concreta:** Agregar `nowTick` (60s + `visibilitychange`) en `useDashboardData.ts` y reemplazar comparaciones lexicográficas de fechas por `Date.parse()`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### LOW-05 · Pendientes menores v2 de Dashboard/Asignaciones y prioridad inconsistente en `NextAssignmentCard`
- **ID y Severidad:** `LOW-05` — **Bajo** | **Tipo:** `UX-UI` / `Funcional`
- **Heurística / Criterio:** Heurísticas #1, #2, #4 y #5 · Seguimiento `dashboard_pwa_ux_audit_v2.md` (`N-01`, `N-03`) y `assignments_ux_audit_v2.md` (`N-02`, `N-03`)
- **Archivo(s) y componente(s):** `frontend/src/features/dashboard/useDashboardData.ts` (L156, L219-220, L269-275), `frontend/src/features/dashboard/SyncQueueAlert.tsx` (L71-76), `frontend/src/hooks/useAssignments.ts` (L266-268, L550, L618, L666, L728), `frontend/src/components/assignments/AssignmentFormModal.tsx` (L359)
- **Descripción del problema:** (1) `hasCompletedInitialSync` no entra en `isInitialLoading` (destello de 1 frame). (2) Concordancia `"1 bitácora resguardadas"`. (3) Chip `"Hoy"` muestra conteo solo de activas pero en tab `"Todas"` lista también completadas/canceladas. (4) Guardias anti-doble envío dependen de estado React en vez de `useRef` síncrono. (5) `NextAssignmentCard` ordena solo por fecha sin priorizar `IN_PROGRESS` como `compareAssignmentsPriority` en `/assignments`.
- **Solución técnica y UX/UI concreta:** Incluir `!hasCompletedInitialSync` en `isInitialLoading`; corregir concordancia singular/plural; alinear conteo del chip `"Hoy"` al tab activo; convertir `savingForm`/`busyId` a guards `useRef`; y reutilizar `compareAssignmentsPriority` en `useDashboardData.ts`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### LOW-06 · Consistencia menor en `LogEditPanel`, `NotifyReportModal` e IDs únicos en `SignaturePad`
- **ID y Severidad:** `LOW-06` — **Bajo** | **Tipo:** `UX-UI` / `Accesibilidad`
- **Heurística / Criterio:** Heurística #4 (Consistencia) · WCAG 4.1.1 (IDs únicos)
- **Archivo(s) y componente(s):** `frontend/src/components/log-detail/LogEditPanel.tsx` (L125-164), `frontend/src/components/log-detail/NotifyReportModal.tsx` (L7-27, L190-192), `frontend/src/components/SignaturePad.tsx` (L322, L331, L338, L344)
- **Descripción del problema:** `LogEditPanel` omite `maxLength={2000}` y contadores presentes en el wizard; `NotifyReportModal` no recibe `isOnline` para avisar/deshabilitar si cae la red tras abrir el modal; y `SignaturePad` usa `id="signed-by-name"` estático (riesgo de colisión si se montan dos firmas simultáneas).
- **Solución técnica y UX/UI concreta:** Reutilizar límites y contadores `.measured` en `LogEditPanel`, pasar `isOnline` a `NotifyReportModal`, y generar IDs con `useId()` en `SignaturePad`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

---

### Módulo 4: Administración, Personalización y Reportes

> **Lo que funciona bien ✓:** Aislamiento multi-tenant y permisos `ADMIN` en `OrganizationView`, `OrganizationUserManagementViewSet` y `ExecutiveReportView` (bloqueando `TECHNICIAN` y `RECEPTION` con `403`); exclusión correcta de `RECEPTION` en `/api/v1/technicians/`; protección `isSelf` en Usuarios; limpieza de logo anterior en disco y propagación reactiva `AuthContext → Layout + useDynamicFavicon + localStorage`; revocación correcta de `ObjectURL` en `OrganizationSettingsPage`; soporte offline en Reportes Ejecutivos con drill-down sincronizado por URL y validación de MIME/tamaño en descargas.

#### CRIT-07 · Stored XSS vía logotipo SVG, serving sin sandbox en `/media/`, SSRF/LFI en WeasyPrint y fallo de `ImageField` en Django Admin
- **ID y Severidad:** `CRIT-07` — **Crítico** | **Tipo:** `Permisos-Seguridad` / `Funcional`
- **Heurística / Criterio:** OWASP XSS / SSRF / XML Security · Integridad de modelos Django
- **Archivo(s) y componente(s):** `backend/logs/serializers.py` (`_SVG_UNSAFE_PATTERN`, `OrganizationLogoField`, L17-20, L46-65), `nginx/default.conf` (L67-71, L170-174), `backend/reports/tasks.py` (L100-102, L125-127), `backend/workshop/pdf.py` (L109-111), `backend/logs/models.py` (L32-34)
- **Descripción del problema:** (1) La sanitización de SVG en `OrganizationLogoField` usa un regex básico fácilmente evadible con entidades HTML (`java&#x0a;script:`), `<use href="data:...">`, `<a xlink:href="data:text/html;...">`, `<set attributeName="onload">`, `<style>@import</style>` o `<!DOCTYPE ...>`. (2) Nginx sirve `/media/` en el **mismo origen** de la PWA (donde `localStorage` guarda los JWT) sin `Content-Security-Policy: sandbox` ni `X-Content-Type-Options: nosniff`, permitiendo Stored XSS y robo de tokens al abrir el SVG en una pestaña. (3) WeasyPrint usa `url_fetcher` por defecto: un SVG con `<image href="file:///etc/passwd"/>` o URL interna habilita LFI/SSRF al generar cualquiera de los 3 PDFs. (4) `Organization.logo` es `models.ImageField`, por lo que guardar en Django Admin una organización con logo `.svg` falla en Pillow.
- **Solución técnica y UX/UI concreta:** (1) Opción recomendada: aceptar únicamente imágenes raster (`PNG`, `JPG`, `WEBP`) re-codificadas con Pillow (eliminando metadatos/payloads), **o** si SVG es obligatorio, validar con `defusedxml` + allowlist estricta de etiquetas/atributos vectoriales prohibiendo referencias externas/scripts/styles/DOCTYPE. (2) En `nginx/default.conf`, añadir `X-Content-Type-Options: nosniff` en `/media/` y `Content-Security-Policy "default-src 'none'; style-src 'unsafe-inline'; sandbox"` para `*.svg`. (3) Implementar un `url_fetcher` restringido en `reports/tasks.py` y `workshop/pdf.py` que solo permita rutas dentro de `settings.MEDIA_ROOT` y `data:image/` locales. (4) Si se conserva SVG, migrar `Organization.logo` a `models.FileField`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-18 · `webhook_url` expuesto a todos los roles (`TECHNICIAN`/`RECEPTION`) y editable sin protección SSRF
- **ID y Severidad:** `HIGH-18` — **Alto** | **Tipo:** `Permisos-Seguridad` / `Funcional`
- **Heurística / Criterio:** Principio de menor privilegio · OWASP A10 (SSRF)
- **Archivo(s) y componente(s):** `backend/logs/serializers.py` (`OrganizationSerializer` L92-106, `UserMeSerializer` L152-166), `backend/logs/views.py` (`OrganizationView`, L109-139), `backend/reports/tasks.py` (L241-245), `frontend/src/pages/OrganizationSettingsPage.tsx` (L50-56)
- **Descripción del problema:** `OrganizationSerializer` expone `webhook_url` (que frecuentemente contiene tokens/secretos de integración) tanto en `/api/v1/auth/me/` como en `GET /api/v1/organization/` y `localStorage` para técnicos y recepción. Además, `tasks.py:241` hace `requests.post(webhook_url)` dentro de la red Docker sin validar esquemas ni bloquear IPs internas/loopback/metadata (`127.0.0.1`, `10.x`, `169.254.169.254`, `redis`, `db`).
- **Solución técnica y UX/UI concreta:** Excluir `webhook_url` de `UserMeSerializer` y ocultarlo en `OrganizationSerializer` cuando `not is_org_admin(request.user)`. Validar `webhook_url` exigiendo `https://` en producción y bloqueando IPs privadas, loopback y link-local tras resolución DNS (en validación y antes de `requests.post`). Definir si se expone en una sección "Integraciones" solo para `ADMIN` o se marca `read_only` en el API público. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-19 · CSV Injection en Reporte Ejecutivo y omisión de `AUTH_PASSWORD_VALIDATORS` al crear/restablecer contraseñas
- **ID y Severidad:** `HIGH-19` — **Alto** | **Tipo:** `Permisos-Seguridad` / `Funcional`
- **Heurística / Criterio:** OWASP CSV Injection · Cumplimiento de política de contraseñas (`settings.py:114-119`)
- **Archivo(s) y componente(s):** `backend/reports/views.py` (L348-390), `backend/logs/serializers.py` (`OrganizationUserCreateSerializer` L194, L227-239; `UserResetPasswordSerializer` L279-280), `backend/logs/views.py` (L231-242)
- **Descripción del problema:** (1) La exportación CSV con BOM UTF-8 escribe sin saneo `client.name`, `tech_name`, `signed_by_name`, `findings` y `work_done`: textos que comiencen con `=`, `+`, `-`, `@`, `\t` o `\r` (incluyendo listas técnicas como `- Cambio de fusible`) son interpretados como fórmulas por Excel/LibreOffice. (2) Al crear usuarios o restablecer contraseñas, los serializers solo validan `min_length=8` sin invocar `validate_password()`, permitiendo contraseñas débiles como `12345678` o `password`.
- **Solución técnica y UX/UI concreta:** (1) Crear `_sanitize_csv_cell(value)` anteponiendo `'` a celdas que inicien con `("=", "+", "-", "@", "\t", "\r")` en `ExecutiveReportView`. (2) Invocar `django.contrib.auth.password_validation.validate_password(password, user=...)` en `OrganizationUserCreateSerializer` y `UserResetPasswordSerializer` (pasando `target_user` en el contexto de `reset_password`). No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### HIGH-20 · `ClientsPage` muestra insignia `"Admin"`, KPI/filtros `"Inactivos"` muertos y copy de campo para el rol `RECEPTION`
- **ID y Severidad:** `HIGH-20` — **Alto** | **Tipo:** `Permisos-Seguridad` / `UX-UI`
- **Heurística / Criterio:** Heurística #1 (Visibilidad), #2 (Mundo real) y #4 (Consistencia) · Regresión post-v2
- **Archivo(s) y componente(s):** `frontend/src/features/clients/ClientsHeader.tsx` (L23-25), `ClientsKpiStrip.tsx` (L46-56), `ClientsFiltersBar.tsx` (L50-76), `frontend/src/pages/ClientsPage.tsx` (L14, L26-34, L78-94), `ClientsEmptyOrErrorState.tsx` (L84-87), `frontend/src/components/ClientFormModal.tsx` (L564)
- **Descripción del problema:** Aunque el backend (`ClientViewSet`) y el gating `canToggleStatus={isAdmin}` evitan que `RECEPTION` dispare 403, la UI de `/clients` sigue asumiendo acceso exclusivo de `ADMIN`: muestra la insignia falsa **`Admin`**, presenta el KPI **`Inactivos`** (siempre `0`) y las pestañas `Activos`/`Inactivos` (inútiles porque la API solo retorna activos a `RECEPTION`), advierte offline sobre `"cambiar el estado de clientes"` y habla solo de `"bitácoras en campo"` omitiendo Taller.
- **Solución técnica y UX/UI concreta:** Propagar `isAdmin` a `ClientsHeader`, `ClientsKpiStrip`, `ClientsFiltersBar` y `ClientsEmptyOrErrorState`: mostrar el badge `"Admin"` solo si `isAdmin` (`lg:hidden`), ocultar KPI/pestañas de estado inactivo para `RECEPTION` (mostrando contador claro de clientes activos), y actualizar textos offline/empty/modal para cubrir Campo y Taller. **Requiere refactorización visual con `pbakaus/impeccable`** (rebalanceo de `ClientsKpiStrip` y `ClientsFiltersBar` para `RECEPTION`).
- **Fase asignada:** `Fase 2`

#### HIGH-21 · `OrganizationSettingsPage` pierde cambios sin guardar al reconectar red y carece de guardia de salida
- **ID y Severidad:** `HIGH-21` — **Alto** | **Tipo:** `Funcional` / `UX-UI`
- **Heurística / Criterio:** Heurística #5 (Prevención de errores) · Consistencia con formularios `isDirty`
- **Archivo(s) y componente(s):** `frontend/src/pages/OrganizationSettingsPage.tsx` (L135-186, L194-206)
- **Descripción del problema:** `loadOrganization` depende de `[isOnline, syncAuthOrganization]` y en `useEffect` sobreescribe incondicionalmente `form`, `selectedLogoFile` y `removeLogo`: si ocurre un micro-corte (`offline → online`) mientras el admin edita la empresa o sube un logo, todo el progreso se borra en silencio. Además, aunque calcula `hasChanges`, no protege la navegación con `useBlocker` ni `beforeunload`.
- **Solución técnica y UX/UI concreta:** Guardar `hasChangesRef.current` para que una reconexión no sobreescriba un formulario sucio (mostrando aviso `"Conexión recuperada; pulsa Actualizar si deseas descartar tus cambios"`), y agregar `useBlocker(hasChanges && !saving)` + `beforeunload`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### HIGH-22 · `DELETE /api/v1/clients/{id}/` expone crash HTTP 500 (`ProtectedError`) si el cliente tiene historial
- **ID y Severidad:** `HIGH-22` — **Alto** | **Tipo:** `Funcional`
- **Heurística / Criterio:** Robustez de API REST e integridad referencial (`on_delete=models.PROTECT`)
- **Archivo(s) y componente(s):** `backend/logs/views.py` (`ClientViewSet`, L142-167), `backend/logs/models.py` (L131-136, L262-267), `backend/workshop/models.py` (L58-63)
- **Descripción del problema:** A diferencia de `OrganizationUserManagementViewSet` (que deshabilita `DELETE`), `ClientViewSet` permite `DELETE` para `ADMIN` sin capturar `ProtectedError`, produciendo HTTP 500 cuando el cliente tiene bitácoras, asignaciones u órdenes de taller.
- **Solución técnica y UX/UI concreta:** Restringir `http_method_names = ["get", "post", "patch", "head", "options"]` en `ClientViewSet` (alineado al modelo soft-delete `is_active=False`) o capturar `ProtectedError` en `destroy()` devolviendo `409 Conflict` con mensaje claro. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 1`

#### MED-15 · Filtro de fechas del Reporte Ejecutivo usa `started_at__date` (no sargable, zona fija) y diverge del agregador offline
- **ID y Severidad:** `MED-15` — **Medio** | **Tipo:** `Funcional`
- **Heurística / Criterio:** Consistencia online/offline y rendimiento SQL (`["organization", "-started_at"]`)
- **Archivo(s) y componente(s):** `backend/reports/views.py` (L301-309, L346), `backend/core/settings.py` (L122-124), `frontend/src/features/reports/offlineReportAggregator.ts` (L45-50)
- **Descripción del problema:** `started_at__date__gte/lte` aplica `DATE()` en PostgreSQL (impidiendo usar el índice compuesto) en la zona horaria fija del servidor (`America/Mexico_City`), mientras `offlineReportAggregator.ts` agrupa usando la zona horaria local del navegador, generando conteos distintos en cortes nocturnos para clientes en otras zonas horarias.
- **Solución técnica y UX/UI concreta:** Convertir `date_from`/`date_to` en rangos `datetime` timezone-aware (`started_at__gte=start_dt`, `started_at__lt=next_day_dt`) para aprovechar el índice B-tree, y aceptar opcionalmente un parámetro `tz` (IANA validado con `zoneinfo.ZoneInfo`) enviado por el frontend. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### MED-16 · Reporte Ejecutivo no aclara exclusión de Taller, imprime enums en inglés en el PDF y diverge en etiquetas online vs offline
- **ID y Severidad:** `MED-16` — **Medio** | **Tipo:** `Funcional` / `UX-UI`
- **Heurística / Criterio:** Heurística #2 (Mundo real) y #4 (Consistencia)
- **Archivo(s) y componente(s):** `frontend/src/features/reports/ReportsHeader.tsx` (L49-58), `backend/reports/views.py` (L222-236), `backend/reports/templates/reports/executive_report_pdf.html` (L11, L250-251, L266, L276, L299, L375), `backend/logs/models.py` (L115-121) vs `frontend/src/types/index.ts` (L288, L297-302)
- **Descripción del problema:** (1) Ni la UI ni el PDF aclaran que el Reporte Ejecutivo cubre solo **Servicio en Sitio (Bitácoras)** y excluye **Taller Interno**. (2) El resumen de filtros del PDF imprime enums crudos (`"Estado: SIGNED · Servicio: PREVENTIVE"`) y `"Técnico específico · Cliente específico"` sin nombres reales; la tabla imprime `"Preventivo (PREVENTIVE)"`, `"cliente(s)"`, `"sinc."` y omite aviso cuando el detalle se trunca a 200 registros. (3) Backend y frontend discrepan en etiquetas (`"Levantamiento / Inspección"` vs `"Levantamiento"`, masculino vs femenino en estados), cambiando al pasar a modo offline.
- **Solución técnica y UX/UI concreta:** Indicar explícitamente `"Servicio en Sitio (Bitácoras)"` en subtítulo UI y PDF; resolver nombres reales y etiquetas `get_display` en `_build_filters_summary_text`; limpiar códigos crudos, `(s)` y `sinc.` del PDF añadiendo nota si `summary.total_logs > 200`; y unificar etiquetas entre `models.py` y `types/index.ts`. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 2`

#### MED-17 · Fallos de contraste WCAG AA por `opacity-70` en filas inactivas y `opacity-80` en contadores de filtros
- **ID y Severidad:** `MED-17` — **Medio** | **Tipo:** `Accesibilidad` / `UX-UI`
- **Heurística / Criterio:** WCAG 2.1 AA (≥ 4.5:1 en texto `12px`)
- **Archivo(s) y componente(s):** `frontend/src/features/clients/ClientsDirectory.tsx` (L75, L180), `frontend/src/features/users/UsersDirectory.tsx` (L91, L204), `frontend/src/features/clients/ClientsFiltersBar.tsx` (L72), `frontend/src/features/users/UsersFiltersBar.tsx` (L77, L105)
- **Descripción del problema:** `opacity-70` en filas inactivas degrada `text-muted` sobre `bg-paper-2` a **`3.40:1`** (claro) y **`4.03:1`** (oscuro), además de atenuar el botón `"Activar"`. `opacity-80` en contadores de pestañas activas degrada `text-accent` sobre `bg-accent-soft` a **`3.25:1`** y `text-accent-ink` sobre `bg-accent` a **`4.03:1`** en modo claro (todos por debajo de `4.5:1`).
- **Solución técnica y UX/UI concreta:** Sustituir `opacity-70` en filas inactivas por un matiz de fondo (`bg-paper-3/45`) manteniendo texto y botón `"Activar"` al 100% de opacidad; eliminar `opacity-80` en contadores de `ClientsFiltersBar` y `UsersFiltersBar`. **Requiere refactorización visual con `pbakaus/impeccable`**.
- **Fase asignada:** `Fase 3`

#### MED-18 · `UsersKpiStrip` (5 celdas en `.panels`) deja un bloque muerto sólido de `--color-rule` en móvil y tableta
- **ID y Severidad:** `MED-18` — **Medio** | **Tipo:** `UX-UI`
- **Heurística / Criterio:** Heurística #8 (Diseño estético y minimalista) · `design.md` (hairline `.panels`) · Regresión post-v2
- **Archivo(s) y componente(s):** `frontend/src/features/users/UsersKpiStrip.tsx` (L34-97), `frontend/src/index.css` (L34-47)
- **Descripción del problema:** Al agregar el 5.º KPI (`Recepción`) dentro de `.panels grid-cols-2 sm:grid-cols-3 lg:grid-cols-5`, sobra 1 celda vacía en móvil (`2×3`) y 1 celda vacía en tableta (`3×2`), dejando un rectángulo sólido del color de fondo del grid (`--color-rule`) en la esquina inferior derecha.
- **Solución técnica y UX/UI concreta:** Aplicar `col-span-2 sm:col-span-3 lg:col-span-1` al primer KPI (`Total usuarios`) para que la grilla cierre sin huecos en móvil (`1 + 2×2`), tableta (`1 + 4` con `sm:grid-cols-4` o `1 + 3`) y escritorio (`5` columnas). **Requiere refactorización visual con `pbakaus/impeccable`**.
- **Fase asignada:** `Fase 3`

#### MED-19 · Defectos en vista previa/dropzone de `OrganizationSettingsPage`, copy desactualizado de `RECEPTION` en Usuarios y filtro de Cliente sin respaldo en Reportes
- **ID y Severidad:** `MED-19` — **Medio** | **Tipo:** `Funcional` / `UX-UI`
- **Heurística / Criterio:** Heurística #1 (Visibilidad), #2 (Mundo real) y #9 (Errores)
- **Archivo(s) y componente(s):** `frontend/src/pages/OrganizationSettingsPage.tsx` (L208, L333-338, L548-610, L679-749, L818), `frontend/src/features/users/UsersHeader.tsx` (L23), `UserFormModal.tsx` (L677), `ToggleUserStatusModal.tsx` (L194-210), `frontend/src/features/reports/ReportsFiltersBar.tsx` (L172-185), `useExecutiveReport.ts` (L92)
- **Descripción del problema:** (1) En `OrganizationSettingsPage`: la pestaña simulada muestra `"TRAZIX — TRAZIX"` si el nombre se vacía; las 3 imágenes de vista previa no tienen `onError` (ícono roto offline); `onDragLeave` parpadea al cruzar hijos; `#org-email` carece de `maxLength={254}`; errores 400 de servidor no se mapean a `fieldErrors`; y `"Restaurar actual"` no se deshabilita offline. (2) En Usuarios, `UsersHeader`, `UserFormModal` y `ToggleUserStatusModal` omiten al rol `RECEPTION` o mencionan erróneamente `"recibir asignaciones"` para cuentas de recepción. (3) En Reportes, el `<select>` de clientes solo lee `localClients` sin fusionar `report.by_client` ni fallback para `filters.client`.
- **Solución técnica y UX/UI concreta:** Corregir título simulado, `onError`, check `relatedTarget` en `onDragLeave`, `maxLength={254}`, mapeo de errores 400 por campo y estado offline de `"Restaurar actual"` en `OrganizationSettingsPage`; actualizar copy de los 3 roles en Usuarios; y crear `clientOptions` resiliente en `useExecutiveReport.ts`. **Requiere refactorización visual con `pbakaus/impeccable`** (pulido de zona de carga y vista previa de empresa).
- **Fase asignada:** `Fase 3`

#### MED-20 · Referencia ARIA rota en edición de `UserFormModal` e inconsistencias de diseño/a11y en módulos administrativos
- **ID y Severidad:** `MED-20` — **Medio** | **Tipo:** `Accesibilidad` / `UX-UI`
- **Heurística / Criterio:** WCAG 4.1.2 (ARIA válido) · Consistencia con `design.md`
- **Archivo(s) y componente(s):** `frontend/src/features/users/UserFormModal.tsx` (L546-561), `frontend/src/pages/OrganizationSettingsPage.tsx` (L353, L356, L450-465, L476, L660), `frontend/src/features/users/UsersHeader.tsx` (L15, L18), `frontend/src/pages/ClientsPage.tsx` (L27), `UsersPage.tsx` (L26), `ReportsStatusBanners.tsx` (L41)
- **Descripción del problema:** (1) En modo edición de `UserFormModal`, `#user-username` mantiene `aria-describedby="user-username-hint"` aunque ese nodo no se renderiza (`!isEdit`). (2) En `OrganizationSettingsPage`, 2 `<h2>` carecen de `max-w-none` y el skeleton omite `motion-reduce:animate-none`. (3) `OrganizationSettingsPage` y `UsersHeader` usan `tracking-[-0.02em]` en vez de `--tracking-display` (`-0.03em`) y duplican el badge `"Admin"` en escritorio (`lg+`, donde ya está en `Layout`). (4) Banners offline de Clientes, Usuarios y Reportes omiten `role="status"`.
- **Solución técnica y UX/UI concreta:** Condicionar `aria-describedby` en `UserFormModal` a `!isEdit`; añadir `max-w-none`, `motion-reduce:animate-none`, `tracking-[-0.03em]`, `lg:hidden` en badges `"Admin"`, y `role="status"` en los banners offline. **Requiere refactorización visual con `pbakaus/impeccable`** (unificación de cabeceras administrativas).
- **Fase asignada:** `Fase 2`

#### LOW-07 · Pendientes menores abiertos de auditorías v2 (Admin y Reportes) y detalles de robustez en `ExecutiveReportView`
- **ID y Severidad:** `LOW-07` — **Bajo** | **Tipo:** `UX-UI` / `Funcional`
- **Heurística / Criterio:** Heurísticas #1, #4 y #7 · Seguimiento `admin_auth_ux_audit_v2.md` (`N-01`, `N-02`) y `executive_reports_ux_audit_v2.md` (`N-01`, `N-02`, `N-03`)
- **Archivo(s) y componente(s):** `frontend/src/features/users/UsersSkeleton.tsx` (L56-58), `frontend/src/features/clients/ClientsDirectory.tsx` (L199-234), `frontend/src/features/reports/useExecutiveReport.ts` (L321), `ReportsScopeSummary.tsx` (L73-84), `ReportsStatusBanners.tsx` (L85-106), `ReportsFiltersBar.tsx` (L143-147), `UsersDirectory.tsx` (L108-112, L242-247), `backend/reports/views.py` (L301-345), `backend/reports/tests.py`
- **Descripción del problema:** Permanecen abiertos 5 ajustes v2 (`UsersSkeleton` `h-8` vs `h-9`; enlaces `mailto:`/`tel:` móviles sin holgura táctil en `ClientsDirectory`; `buildDatePresets()` memorizado solo al montar; botón `×` `36px` en chips de `ReportsScopeSummary`; falta nota de truncamiento en banner fallback de Reportes). Además: técnicos inactivos en `ReportsFiltersBar` no muestran `(Inactivo)`; correos en `UsersDirectory` son `<span>` en vez de `mailto:`; `ExecutiveReportView` ignora silenciosamente fechas malformadas/invertidas y falta test explícito `RECEPTION → 403` en `reports/tests.py`.
- **Solución técnica y UX/UI concreta:** Aplicar los 5 ajustes v2, añadir `(Inactivo)` en selector de técnicos y `mailto:` en Usuarios, validar `date_from`/`date_to`/`export` devolviendo `400` en `ExecutiveReportView`, y añadir test de regresión `RECEPTION → 403` en `backend/reports/tests.py`. **Requiere refactorización visual con `pbakaus/impeccable`** (chips táctiles de `ReportsScopeSummary` y enlaces móviles de `ClientsDirectory`).
- **Fase asignada:** `Fase 3`

#### LOW-08 · Nombres de archivo heredados (`bitacora_`), remitente `bitacora@localhost` y 4 etiquetas fiscales distintas entre PDFs y Configuración
- **ID y Severidad:** `LOW-08` — **Bajo** | **Tipo:** `Funcional` / `UX-UI`
- **Heurística / Criterio:** Heurística #4 (Consistencia y estándares) · Rebranding TRAZIX
- **Archivo(s) y componente(s):** `backend/logs/views.py` (L490), `backend/reports/views.py` (L259, L388, L404), `backend/reports/tasks.py` (L135, L196), `backend/core/settings.py` (L227), `frontend/src/hooks/useLogDetailActions.ts` (L102), `frontend/src/features/reports/useExecutiveExport.ts` (L100), `backend/reports/templates/reports/service_log_pdf.html` (L402), `executive_report_pdf.html` (L240), `workshop_order_pdf.html` (L577), `OrganizationSettingsPage.tsx` (L522)
- **Descripción del problema:** Actas PDF descargan/adjuntan como `bitacora_0001.pdf`, `DEFAULT_FROM_EMAIL` es `bitacora@localhost`, y el identificador fiscal aparece con 4 nombres distintos (`RFC / NIF:`, `RFC / Tax ID:`, `NIT / RFC:`, `NIT / RFC / Identificación fiscal`).
- **Solución técnica y UX/UI concreta:** Estandarizar prefijos de exportación a `trazix_acta_0001.pdf` y `trazix_reporte_ejecutivo_YYYYMMDD.{pdf,csv}`, actualizar el default de `DEFAULT_FROM_EMAIL` (`noreply@trazix.local`) y unificar la etiqueta fiscal (`NIT / RFC:`) en las 3 plantillas PDF. No requiere `pbakaus/impeccable`.
- **Fase asignada:** `Fase 3`

---

## 3. Plan de Remediación en 3 Fases

### Fase 1 — Correcciones Críticas de Funcionalidad, Integridad y Permisos

- **Objetivo:** Eliminar todos los riesgos de seguridad (XSS/SSRF/CSV injection/contraseñas/sesiones), blindar la integridad transaccional y máquina de estados en backend (Taller y Bitácoras `CLOSED`), y resolver bugs críticos que causan pérdida de datos, crashes HTTP 500 o fallos operativos en campo y recepción.
- **Lista de IDs cubiertos (20 IDs):**
  - **Críticos (7):** `CRIT-01`, `CRIT-02`, `CRIT-03`, `CRIT-04`, `CRIT-05`, `CRIT-06`, `CRIT-07`
  - **Altos (11):** `HIGH-01`, `HIGH-02`, `HIGH-03`, `HIGH-06`, `HIGH-07`, `HIGH-08`, `HIGH-14`, `HIGH-16`, `HIGH-18`, `HIGH-19`, `HIGH-22`
  - **Medios (2):** `MED-06`, `MED-09`
- **Archivos impactados:**
  - **Backend:** `backend/core/settings.py`, `backend/core/auth.py`, `backend/logs/models.py`, `backend/logs/serializers.py`, `backend/logs/views.py`, `backend/reports/views.py`, `backend/reports/tasks.py`, `backend/workshop/models.py` (+ migración de `UniqueConstraint`), `backend/workshop/serializers.py`, `backend/workshop/views.py`, `backend/workshop/pdf.py`, `backend/workshop/templates/workshop/workshop_order_pdf.html`, `nginx/default.conf`, y suites de prueba `backend/logs/tests.py`, `backend/reports/tests.py`, `backend/workshop/tests.py`.
  - **Frontend:** `frontend/src/services/api.ts`, `frontend/src/services/workshopApi.ts`, `frontend/src/context/AuthContext.tsx`, `frontend/src/db/indexedDb.ts`, `frontend/src/hooks/useSyncQueue.ts`, `frontend/src/hooks/useAssignments.ts`, `frontend/src/components/Layout.tsx`, `frontend/src/components/SyncStatusBadge.tsx`, `frontend/src/components/CameraCapture.tsx`, `frontend/src/components/assignments/AssignmentFormModal.tsx`, `frontend/src/features/dashboard/NextAssignmentCard.tsx`, `frontend/src/features/service-log-wizard/useServiceLogWizard.ts`, `frontend/src/pages/WorkshopOrderDetailPage.tsx`, `frontend/src/features/workshop/detail/WorkshopEquipmentCard.tsx`, `frontend/src/features/workshop/detail/WorkshopItemsTable.tsx`, `frontend/src/features/workshop/detail/WorkshopPhotoGallerySection.tsx`, `frontend/src/features/workshop/detail/WorkshopSignaturesSection.tsx`.
- **Criterios de aceptación verificables:**
  1. Subir un `.svg` con payload XSS (`<use>`, `xlink:href`, entidades HTML) es rechazado (o SVG deshabilitado); `/media/` responde con `X-Content-Type-Options: nosniff` (y CSP sandbox si aplica SVG); WeasyPrint bloquea `file://` fuera de `MEDIA_ROOT` y URLs externas.
  2. `webhook_url` no aparece en `/api/v1/auth/me/` ni en `GET /organization/` para `TECHNICIAN`/`RECEPTION`, y rechaza IPs privadas/loopback con `400`.
  3. Crear/editar ítems o fotos o hacer `PATCH` sobre una `WorkshopOrder` en `DELIVERED`/`CANCELLED` devuelve `409 Conflict`; intentar `PATCH`/`PUT`/foto/firma sobre un `ServiceLog` `CLOSED` devuelve `409 Conflict`; la cola offline sube fotos y firma antes de cerrar una bitácora.
  4. Crear órdenes de taller simultáneas en 2 organizaciones distintas genera `#A1001` independiente por organización sin `IntegrityError`; una empresa con `&` y `-` en el nombre imprime el pie del PDF de Taller sin secuencias `u0026`/`u002D`.
  5. Vincular una asignación manualmente en Paso 1 de `/new`, salir y reanudar desde `DraftsBanner` o `/assignments` restaura el 100% del borrador y no deja borrador `'new'` huérfano; iniciar desde `NextAssignmentCard` marca la asignación `IN_PROGRESS`.
  6. En `/assignments`, el selector de técnicos y filtros no muestran usuarios `RECEPTION`; en `WorkshopPhotoGallerySection`, un fallo parcial conserva las fotos fallidas en pantalla; en `CameraCapture`, editar/borrar durante compresión no sobrescribe ni resucita fotos.
  7. Un error `502`/`503` durante refresh JWT no expulsa al usuario; logout con `0` pendientes purga IndexedDB y `media-cache`; cambio de cuenta en otra pestaña sincroniza `AuthContext`; `DELETE /api/v1/clients/{id}/` no produce 500; contraseñas débiles (`12345678`) son rechazadas por `AUTH_PASSWORD_VALIDATORS`; celdas CSV que inician con `=`, `+`, `-`, `@` se escapan con `'`.
  8. `SyncStatusBadge` muestra `lastPullError` en banner `role="alert"` y adapta su vista/guards para `RECEPTION`.

---

### Fase 2 — Flujos Core de UX, Ergonomía Móvil y Consistencia Inter-módulo

- **Objetivo:** Unificar accesibilidad de diálogos (focus trap/portal/scroll-lock), corregir flujos de navegación y estado offline de Taller y Empresa, volver accionable el widget de Taller con deep-links, alinear completamente el rol `RECEPTION` en Clientes y cerrar inconsistencias funcionales/temporales inter-módulo.
- **Lista de IDs cubiertos (24 IDs):**
  - **Altos (7):** `HIGH-09`, `HIGH-10`, `HIGH-13`, `HIGH-15`, `HIGH-17`, `HIGH-20`, `HIGH-21`
  - **Medios (12):** `MED-02`, `MED-03`, `MED-05`, `MED-08`, `MED-10`, `MED-11`, `MED-12`, `MED-13`, `MED-14`, `MED-15`, `MED-16`, `MED-20`
  - **Bajos (5):** `LOW-01`, `LOW-02`, `LOW-04`, `LOW-05`, `LOW-06`
- **Archivos impactados:**
  - **Backend:** `backend/logs/serializers.py`, `backend/logs/models.py`, `backend/workshop/models.py` (+ migración `intake_signed_by_name`), `backend/workshop/serializers.py`, `backend/workshop/pdf.py`, `backend/workshop/pdf_config.py`, `backend/workshop/templates/workshop/workshop_order_pdf.html`, `backend/reports/views.py`, `backend/reports/templates/reports/executive_report_pdf.html`.
  - **Frontend:** Nuevo hook compartido `frontend/src/hooks/useDialogA11y.ts`, `frontend/src/hooks/useDynamicFavicon.ts`, `frontend/src/context/AuthContext.tsx`, `frontend/src/context/SyncContext.tsx`, `frontend/src/components/Layout.tsx`, `frontend/src/components/ThemeSwitcher.tsx`, `frontend/src/components/SyncStatusBadge.tsx`, `frontend/src/components/SignaturePad.tsx`, `frontend/src/components/CameraCapture.tsx`, `frontend/src/components/ClientFormModal.tsx`, `frontend/src/pages/LoginPage.tsx`, `frontend/src/pages/NewServiceLogPage.tsx`, `frontend/src/pages/LogDetailPage.tsx`, `frontend/src/pages/ClientsPage.tsx`, `frontend/src/pages/OrganizationSettingsPage.tsx`, `frontend/src/pages/WorkshopOrderDetailPage.tsx`, `frontend/src/features/dashboard/WorkshopSummaryWidget.tsx`, `useDashboardData.ts`, `DraftsBanner.tsx`, `SyncQueueAlert.tsx`, `frontend/src/features/workshop/useWorkshopBoard.ts`, `NewWorkshopOrderModal.tsx`, `WorkshopDeliveryConfirmModal.tsx`, `detail/WorkshopDiagnosisSection.tsx`, `detail/WorkshopEquipmentCard.tsx`, `detail/WorkshopItemsTable.tsx`, `detail/WorkshopOrderSidebar.tsx`, `detail/WorkshopSignaturesSection.tsx`, `frontend/src/components/assignments/*`, `frontend/src/components/log-detail/*`, `frontend/src/features/clients/*`, `frontend/src/features/users/UserFormModal.tsx`, `UsersHeader.tsx`, `frontend/src/features/reports/*`, `frontend/src/types/index.ts`.
- **Criterios de aceptación verificables:**
  1. Todos los modales y lightboxes de la aplicación (incluidos `WorkshopDeliveryConfirmModal`, `DraftsBanner`, `PhotoLightboxModal`, `CloseLogConfirmModal`, `NotifyReportModal`, `NewServiceLogPage` blocker y `CameraCapture`) montan en portal, bloquean scroll del `body`, atrapan `Tab`/`Shift+Tab`, cierran sin colisión con `Escape` y restauran foco al disparador.
  2. `Layout.tsx` expone Skip Link funcional (`#main-content`), `document.title` refleja la sección activa en todas las rutas (WCAG 2.4.2), `apple-touch-icon` no recibe SVG, y en tableta (`640–1023px`) los controles principales mantienen `≥ 44px`.
  3. Hacer clic en las métricas de `WorkshopSummaryWidget` navega a `/workshop` con filtros aplicados (`?status=`, `?urgent=1`); el error de recarga es visible aun con datos previos; abrir `/workshop` o `/workshop/:id` offline muestra estado limpio y se auto-recarga al volver la red; imprimir PDF funciona en Safari sin bloqueo de popups.
  4. `ClientsPage` para `RECEPTION` no muestra badge `"Admin"` ni filtros/KPI `"Inactivos"` muertos; `OrganizationSettingsPage` y `LogDetailPage` y `WorkshopOrderDetailPage` protegen cambios sin guardar ante reconexión y salida (`useBlocker`/`beforeunload`); `SignaturePad` conserva escala al rotar tras limpiar.
  5. Reporte Ejecutivo utiliza rango `datetime` indexable alineado con el agregador offline, aclara alcance `"Servicio en Sitio"`, y su PDF imprime nombres reales de filtros sin enums crudos en inglés.
  6. `intake_signed_by_name` se persiste y se imprime correctamente en la boleta PDF y en `WorkshopSignaturesSection`; los 4 inputs sin nombre accesible tienen `aria-label` y `PhotoLightboxModal` soporta zoom `1x`/`2x`.

---

### Fase 3 — Pulido Visual con `pbakaus/impeccable` y Cierre de Calidad

- **Objetivo:** Ejecutar una pasada integral de refinamiento visual y de tokens (`tokens.css` en modo claro `paper` y oscuro `graphite`) asistida por **`pbakaus/impeccable`**, resolviendo el velo blanco de overlays en modo oscuro, el colapso móvil a `360px`, la ergonomía de Kanban/tarjetas, los fallos de contraste WCAG AA/1.4.11, los activos de rebranding TRAZIX y la deuda visual remanente de auditorías v2, cerrando con verificación completa de regresión.
- **Lista de IDs cubiertos (13 IDs):**
  - **Altos (4):** `HIGH-04`, `HIGH-05`, `HIGH-11`, `HIGH-12`
  - **Medios (6):** `MED-01`, `MED-04`, `MED-07`, `MED-17`, `MED-18`, `MED-19`
  - **Bajos (3):** `LOW-03`, `LOW-07`, `LOW-08`
  - *(Además se aplica verificación visual final sobre los ajustes de `MED-02`, `HIGH-15`, `HIGH-20`, `MED-11`, `MED-13` y `MED-20` implementados en Fase 2).*
- **Archivos impactados:**
  - **Tokens, Base y Branding:** `frontend/src/tokens.css`, `frontend/src/base.css`, `frontend/tailwind.config.js`, `frontend/vite.config.ts`, `frontend/public/favicon.svg`, `frontend/public/apple-touch-icon.png`, `frontend/public/pwa-192x192.png`, `frontend/public/pwa-512x512.png`, `design.md`.
  - **Frontend UI:** `frontend/src/components/Layout.tsx`, `frontend/src/components/SyncStatusBadge.tsx`, todos los modales/lightboxes (`bg-scrim/*`), `frontend/src/types/workshop.ts`, `frontend/src/features/workshop/WorkshopKanbanBoard.tsx`, `WorkshopOrderCard.tsx`, `WorkshopOrderList.tsx`, `WorkshopKpiStrip.tsx`, `WorkshopFiltersBar.tsx`, `detail/WorkshopPhotoGallerySection.tsx`, `detail/WorkshopEquipmentCard.tsx`, `detail/WorkshopItemsTable.tsx`, `detail/WorkshopOrderSidebar.tsx`, `detail/WorkshopSignaturesSection.tsx`, `frontend/src/pages/OrganizationSettingsPage.tsx`, `frontend/src/features/clients/ClientsDirectory.tsx`, `ClientsFiltersBar.tsx`, `frontend/src/features/users/UsersKpiStrip.tsx`, `UsersDirectory.tsx`, `UsersFiltersBar.tsx`, `UsersSkeleton.tsx`, `UsersHeader.tsx`, `UserFormModal.tsx`, `ToggleUserStatusModal.tsx`, `frontend/src/features/reports/ReportsScopeSummary.tsx`, `ReportsStatusBanners.tsx`, `ReportsFiltersBar.tsx`, `useExecutiveReport.ts`, `useExecutiveExport.ts`, `frontend/src/hooks/useLogDetailActions.ts`.
  - **Backend (copy/PDFs/exportaciones):** `backend/workshop/models.py`, `backend/workshop/templates/workshop/workshop_order_pdf.html`, `backend/reports/templates/reports/service_log_pdf.html`, `backend/reports/templates/reports/executive_report_pdf.html`, `backend/reports/views.py`, `backend/reports/tasks.py`, `backend/logs/views.py`, `backend/core/settings.py`, `backend/reports/tests.py`.
- **Criterios de aceptación verificables (Checklist de Cierre de Calidad):**
  1. **Modo Oscuro y Contraste WCAG AA:** Todos los modales y lightboxes usan `bg-scrim/*` sin velo blanco en `.dark`; `--color-rule-2` cumple ≥ `3.0:1` (WCAG 1.4.11) en claro y oscuro; filas inactivas y contadores de filtros cumplen ≥ `4.5:1` sin `opacity-70`/`opacity-80`.
  2. **Ergonomía `360px` / Tableta / Escritorio:** En `360px` no hay aplastamiento del logo/nombre en el header ni desborde de la píldora `"Nueva"` en el bottom bar; 100% de botones móviles de Taller y `ReportsScopeSummary` cumplen `≥ 44px`; confirmación de borrado de foto no se recorta en `360px`; `UsersKpiStrip` no deja celdas vacías `--color-rule` en ningún breakpoint; columnas Kanban mantienen ancho legible (`≥ 232px`) y glosario único sin ambigüedad `"Entrega"` vs `"Listo"`.
  3. **Rebranding y Consistencia Documental TRAZIX:** Manifiesto PWA e íconos en `frontend/public/` usan paleta Console TRAZIX; los 3 PDFs unifican etiqueta fiscal (`NIT / RFC:`), prefijo de archivo `trazix_*` y contraste impreso ≥ `4.5:1`.
  4. **Validación automatizada obligatoria (cero regresiones):**
     - **Suite Backend:** `docker compose exec -T backend python manage.py test logs reports workshop -v 2` → **100% verde**, incorporando pruebas nuevas para `CRIT-01`..`CRIT-03`, `CRIT-07`, `HIGH-06`, `HIGH-14`, `HIGH-18`, `HIGH-19`, `HIGH-22` y `RECEPTION → 403` en `/api/v1/reports/executive/`.
     - **Build Producción Frontend:** `docker compose build frontend` (`tsc -b` + `vite build` + PWA manifest) → **0 errores de TypeScript ni de empaquetado**.
     - **Matriz manual de regresión (claro + oscuro en `360px`, `768px` y `1366px`):** recorrido E2E con los 3 roles (`ADMIN`, `TECHNICIAN`, `RECEPTION`) en estados online y offline cubriendo Login, Dashboard + Widget Taller, Asignaciones, Wizard `/new` (borradores), Detalle de Bitácora, Kanban/Detalle de Taller, PDFs, Clientes, Usuarios, Empresa (logo/favicon) y Reportes Ejecutivos.
