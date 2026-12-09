# Auditoría UX/UI Heurística — Bloque 6: Gestión de Clientes, Usuarios y Autenticación

**Fecha:** 2026-12-09  
**Alcance (solo lectura — sin cambios de código):**
- **Diseño, tokens y layout:** [design.md](file:///home/david/workspace/python/bitacora-pwa/design.md), [tokens.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css), [base.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/base.css), [index.css](file:///home/david/workspace/python/bitacora-pwa/frontend/src/index.css), [tailwind.config.js](file:///home/david/workspace/python/bitacora-pwa/frontend/tailwind.config.js), [Layout.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx), [ThemeSwitcher.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/ThemeSwitcher.tsx), [App.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/App.tsx)
- **Catálogos y administración:** [ClientsPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx) (538 líneas), [ClientFormModal.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/ClientFormModal.tsx) (407 líneas — compartido también con [NewServiceLogPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/NewServiceLogPage.tsx)), [UsersPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx) (1,023 líneas, incluyendo modales embebidos de creación/edición y restablecimiento de contraseña)
- **Autenticación y sesión:** [LoginPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/LoginPage.tsx) (227 líneas — única vista de acceso; no existen vistas de registro público ni recuperación autoservicio en `frontend/src/pages/`), [AuthContext.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/context/AuthContext.tsx), [authStorage.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/authStorage.ts)
- **Capa API y Offline-First:** [api.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts), [useSyncQueue.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts), [SyncContext.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/context/SyncContext.tsx), [indexedDb.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/db/indexedDb.ts), [types/index.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/types/index.ts)
- **Contratos de backend verificados:** [backend/core/auth.py](file:///home/david/workspace/python/bitacora-pwa/backend/core/auth.py), [backend/core/settings.py](file:///home/david/workspace/python/bitacora-pwa/backend/core/settings.py), [backend/logs/models.py](file:///home/david/workspace/python/bitacora-pwa/backend/logs/models.py), [backend/logs/serializers.py](file:///home/david/workspace/python/bitacora-pwa/backend/logs/serializers.py), [backend/logs/views.py](file:///home/david/workspace/python/bitacora-pwa/backend/logs/views.py)

**Contexto operativo:** PWA Offline-First de bitácoras de servicio en sitio (escritorio `≥ 1024px` y móvil táctil `360px`–`430px`, tema claro `paper` y tema oscuro `graphite`).
- **Audiencia:** Administradores de organización (`/clients`, `/users`, `/login`) y técnicos de campo (`/login`, cierre de sesión en `Layout`, creación rápida de cliente desde `/new`).
- **Tareas principales:** Mantener el catálogo de clientes sincronizado para captura offline, administrar cuentas/roles/contraseñas de la organización sin errores operativos y autenticar/renovar sesión de forma segura y resiliente en entornos con red intermitente.

**Marco de evaluación:** 10 Heurísticas de Usabilidad de Jakob Nielsen + 4 ejes críticos del Bloque 6.  
**Estado:** Solo lectura — pendiente de revisión y aprobación antes de ejecutar la Fase 1.

---

## 1. Resumen Ejecutivo

### Diagnóstico general por submódulo

Los tres submódulos comparten una base visual disciplinada con tokens semánticos OKLCH (`tokens.css`) y respetan el tamaño `16px` anti-zoom iOS en `.field-input` (`index.css`). Sin embargo, a diferencia de los bloques ya refactorizados (`DashboardPage`, `AssignmentsPage`, `ExecutiveReportsPage`), **Clientes, Usuarios y Autenticación arrastran deuda crítica en estabilidad de red, seguridad operativa de acciones sensibles, capas de modales (`z-index`), estados vacíos/error y ergonomía móvil**:

1. **Gestión de Clientes (`/clients` y `ClientFormModal.tsx`):**
   - Cuenta con lectura offline fluida desde IndexedDB (`useLiveQuery`) y un `ClientFormModal` parcialmente endurecido (`z-modal`, `Escape`, focus trap y `AbortController`).
   - **Brechas críticas:** el botón manual `"Actualizar"` llama `refreshClients()` **sin `{ force: true }`**, por lo que durante los 5 minutos de TTL (`CLIENTS_REFRESH_TTL_MS`) **no consulta al servidor pero muestra éxito falso** (`"Catálogo de clientes actualizado"`). Activar/desactivar un cliente se ejecuta en un solo toque sin confirmación ni contexto de impacto; `ClientFormModal` carece de `createPortal`, protección `isDirty`, candado síncrono `useRef`, validación de teléfono/longitudes y errores inline por campo; y el listado sufre flash de estado vacío en la primera carga, omite botón `"Limpiar filtros"` y expone targets de `22px`–`36px` en móvil.
2. **Gestión de Usuarios (`/users`):**
   - Es el archivo más vulnerable del bloque: un **monolito de 1,023 líneas (~40 KB)** con 22 `useState` en un solo componente.
   - **Brechas críticas:** sus dos modales embebidos (Crear/Editar usuario y Restablecer contraseña) usan `z-50` (`50`) sin `createPortal`, quedando **debajo del header (`z-sticky: 200`) y de la barra inferior/sidebar (`z-sticky-nav: 300`)**, sin `max-h-[90dvh]` ni cuerpo desplazable, sin `Escape`, focus trap ni protección `isDirty`. Carece de `AbortController` en `GET /users/` y mutaciones, no tiene guard síncrono `useRef`, desactiva cuentas en un solo toque sin confirmación, no valida formato de `username`/`email` ni ofrece ver/ocultar contraseña, y colapsa estados de error de red, modo offline y catálogo vacío en el mismo mensaje `"Sin usuarios para los filtros actuales"` sin botón `"Reintentar"`. Además descarta `last_login` y `date_joined` que el backend ya entrega.
3. **Autenticación y Sesión (`/login`, `AuthContext.tsx`, `App.tsx`, `Layout.tsx`):**
   - La persistencia síncrona de sesión para apertura offline y el interceptor JWT con cola de refresh única (`refreshPromise`) están bien resueltos en la base.
   - **Brechas críticas:** `ProtectedRoute` descarta la ruta solicitada al redirigir a `/login` (rompe deep-linking) y la expiración de sesión por 401 redirige silenciosamente sin explicar el motivo. En dispositivos compartidos, hacer `logout(false)` borra `USER_KEY` de `localStorage`, haciendo que `previousUser` sea `null` en el siguiente `login()` y **evitando que se ejecute `clearOfflineData()`** (los borradores y caché del usuario anterior permanecen visibles para el nuevo usuario). En `LoginPage`, faltan `useRef` contra doble envío, `AbortController`, validación inline por campo, guía de recuperación para el usuario bloqueado y ergonomía de primer pliegue en `360px`–`430px` (el toggle de contraseña mide `28px`).

> **Nota de alcance verificada en backend:** Ni Clientes ni Usuarios exponen eliminación física en la API (`OrganizationUserManagementViewSet` limita `http_method_names = ["get", "post", "patch", "head", "options"]` y `ServiceLog.client` usa `on_delete=models.PROTECT`); el ciclo de vida es exclusivamente de activación/desactivación lógica (`is_active`). Asimismo, no existen endpoints ni vistas de registro público o recuperación de contraseña por correo; el alta y el restablecimiento los gestiona el administrador de la organización.

### Puntaje por eje crítico (escala 1–10)

| Eje crítico de evaluación | Puntaje | Estado | Principal cuello de botella |
| :--- | :---: | :---: | :--- |
| **1. Integridad de formularios, validaciones y acciones sensibles** | **4.5 / 10** | Crítico | Modales de `UsersPage` en `z-50` sin portal/scroll/`Escape`/`isDirty`; `ClientFormModal` sin portal/`isDirty`/longitudes; desactivación de clientes y usuarios en un solo toque sin confirmación; sin guard `useRef` contra doble envío; sin toggle de contraseña en Usuarios; fuga potencial de IndexedDB tras `logout(false)` en dispositivos compartidos y pérdida de ruta post-login. |
| **2. Jerarquía visual, modularización, temas y ergonomía móvil (`360px`–`430px`)** | **5.5 / 10** | Mejorable | `UsersPage.tsx` monolítico (1,023 líneas); modales de Usuarios recortados en móvil por header/bottom-nav; múltiples targets táctiles `< 44px` (`!min-h-[34px]`, `min-h-[36px]`, iconos de `22px`–`28px`); `h2` sin `max-w-none` rompe centrado en estados vacíos; inconsistencias de badge `"Admin"`, backdrop `bg-paper/80` y primer pliegue sobrecargado en `LoginPage` móvil. |
| **3. Búsqueda, filtros y trazabilidad** | **6.0 / 10** | Mejorable | Búsqueda multi-campo y filtros de estado/rol presentes, pero faltan contador de resultados `"Mostrando X de Y"`, botón `"Limpiar filtros"` (en barra y estado vacío), conteos/`aria-pressed` en filtros de Usuarios, KPIs interactivos, visualización de `last_login`/`date_joined` y accesos rápidos `tel:`/`mailto:`. |
| **4. Estados de carga, vacíos, errores y comportamiento Offline-First** | **4.5 / 10** | Crítico | Sin `AbortController` en `UsersPage`, `ClientsPage` ni `AuthContext`; bug de `handleRefresh()` sin `{ force: true }` en Clientes (falso éxito durante 5 min de TTL); en Usuarios error HTTP, offline y vacío real se ven igual sin botón `"Reintentar"`; flash de estado vacío en Clientes y destrucción de tabla al refrescar Usuarios. |
| **Promedio global** | **5.1 / 10** | **Requiere Fase 1 antes de despliegue** | Priorizar estabilidad API/`AbortController`, modales `z-modal` con portal/`isDirty`, confirmaciones de impacto, validaciones y aislamiento de sesión/caché antes de modularizar y pulir móvil. |

### Top 3 prioridades inmediatas (Mayor frecuencia × impacto)

1. **Corregir modales rotos (`z-50` → `createPortal` + `z-modal`), añadir confirmaciones de impacto al desactivar/activar y blindar formularios (`isDirty`, `useRef`, validaciones)** ([UsersPage.tsx:191-215, 695-1020](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L695-L1020), [ClientsPage.tsx:87-115](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L87-L115), [ClientFormModal.tsx:138-206](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/ClientFormModal.tsx#L138-L206)) — Resuelve el bloqueo real en móvil donde el header/bottom-nav tapan los modales de Usuarios y elimina la desactivación accidental en un toque.
2. **Blindar ciclo de vida de red (`AbortController`), corregir el falso refresco de Clientes (`force: true`), diferenciar estados error/offline/vacío con `"Reintentar"` y cerrar la fuga de caché tras logout** ([ClientsPage.tsx:41-85](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L41-L85), [UsersPage.tsx:65-86, 431-456](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L65-L86), [AuthContext.tsx:49-89](file:///home/david/workspace/python/bitacora-pwa/frontend/src/context/AuthContext.tsx#L49-L89), [api.ts:253-340](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts#L253-L340)) — Elimina race conditions, falsos positivos de actualización, estados engañosos y riesgo de datos cruzados entre cuentas en equipos compartidos.
3. **Modularizar `UsersPage` y `ClientsPage` en `features/*`, completar filtros/trazabilidad (`Limpiar filtros`, contador, `last_login`) y llevar todos los controles móviles (`360px`–`430px`) a `≥ 44px`** ([UsersPage.tsx:352-691](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L352-L691), [ClientsPage.tsx:223-521](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L223-L521), [LoginPage.tsx:85-224](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/LoginPage.tsx#L85-L224)) — Reduce deuda de mantenimiento, agiliza la operación diaria y garantiza ergonomía táctil conforme a `design.md`.

### Qué funciona bien ✓

- **Disciplina de tokens semánticos OKLCH en claro y oscuro** ([tokens.css:1-86](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css#L1-L86), [ClientsPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx), [UsersPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx), [LoginPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/LoginPage.tsx)): Cero colores hexadecimales ni paletas hardcodeadas (`slate`/`gray`); ambos temas (`paper` y `graphite`) mantienen superficies limpias sin sombras innecesarias *(Heurística #4 y #8)*.
- **Inputs `16px` anti-zoom iOS preservados en todo el bloque** ([index.css:195-199](file:///home/david/workspace/python/bitacora-pwa/frontend/src/index.css#L195-L199)): Ningún input de Clientes, Usuarios ni Login sobreescribe `.field-input` con `text-xs`, evitando el auto-zoom de iOS Safari en `< 640px` *(Heurística #4 y #7)*.
- **Arquitectura dual tabla escritorio / tarjetas móvil en Clientes y Usuarios** ([ClientsPage.tsx:316-519](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L316-L519), [UsersPage.tsx:460-690](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L460-L690)): En `360px`–`430px` los listados cambian automáticamente a tarjetas apiladas sin overflow horizontal oculto, y los teléfonos/usernames/KPIs ya aplican `.measured` (`tabular-nums`) *(Heurística #4 y #8)*.
- **Resiliencia JWT offline-first y refresco serializado sin falsos deslogueos** ([api.ts:71-126](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts#L71-L126), [AuthContext.tsx:35-39](file:///home/david/workspace/python/bitacora-pwa/frontend/src/context/AuthContext.tsx#L35-L39)): La sesión se hidrata síncronamente desde `localStorage` para trabajar sin red, `refreshPromise` evita tormentas de 401 concurrentes, y el interceptor nunca cierra sesión ante errores de red sin respuesta HTTP *(Heurística #1 y #5)*.
- **Protección contra auto-bloqueo de administrador y modalidad offline de cierre de sesión** ([UsersPage.tsx:193, 562, 810, 857](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L193), [Layout.tsx:529-553](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L529-L553), [serializers.py:141-153](file:///home/david/workspace/python/bitacora-pwa/backend/logs/serializers.py#L141-L153)): El sistema impide que el admin actual se desactive o se quite su propio rol tanto en UI como en backend, y el modal de cierre de sesión en `Layout` advierte explícitamente cuando no hay red o existen registros pendientes *(Heurística #5)*.

---

## 2. Hallazgos Priorizados por Severidad

> **Criterio de severidad (Nielsen: frecuencia × impacto × persistencia):**  
> **Crítico:** Bloquea la tarea, provoca pérdida de datos/acciones accidentales irreversibles o corrompe el estado percibido.  
> **Alto:** Fricción frecuente o falla táctil/funcional seria; el usuario puede recuperarse pero pierde tiempo o confianza.  
> **Medio:** Fricción moderada, brecha de consistencia con `design.md`/`tokens.css` o limitación de trazabilidad/eficiencia.  
> **Bajo:** Pulido incremental de semántica, copy o simetría visual.

---

### Crítico

#### C-01 · Modales de `UsersPage` con `z-50` (tapados por header y bottom-nav), sin `createPortal`, sin scroll interno, sin `Escape` ni protección `isDirty`
- **Ubicación:** [UsersPage.tsx:695-899](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L695-L899), [UsersPage.tsx:902-1020](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L902-L1020), [tokens.css:9](file:///home/david/workspace/python/bitacora-pwa/frontend/src/tokens.css#L9), [Layout.tsx:131, 282, 405](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L282)
- **Módulo afectado:** Usuarios (`/users`)
- **Heurística / Eje:** Heurística #3 (Control y libertad del usuario), #4 (Consistencia y estándares), #5 (Prevención de errores) · **Ejes 1 y 2**
- **Qué ocurre:**
  1. Ambos modales (Crear/Editar usuario y Restablecer contraseña) se renderizan inline en el árbol de `<main>` con `fixed inset-0 z-50` (`z-index: 50`) en lugar de `createPortal(..., document.body)` con `z-modal` (`--z-modal: 400`). Como `<header>` usa `z-sticky` (`200`) y la barra inferior móvil + sidebar usan `z-sticky-nav` (`300`), **el chrome de navegación se dibuja por encima del modal y de su backdrop**.
  2. Ninguno de los dos modales define `max-h-[90dvh]`, cabecera/pie fijos ni `overflow-y-auto` en el cuerpo del formulario. En `360px`–`430px` (especialmente con el teclado virtual desplegado), el formulario de 6 campos queda recortado arriba por el header y abajo por la barra móvil, volviendo inaccesible el botón `"Crear usuario"`.
  3. Carecen de cierre por tecla `Escape`, focus trap (`Tab`/`Shift+Tab`), restauración de foco al cerrar y bloqueo de scroll del `body`.
  4. No existe estado `isDirty`: un toque accidental en el backdrop (`L700`, `L907`) o en `Cancelar` descarta todo lo escrito sin pedir confirmación.
- **Impacto real:** En móvil (`360px`–`430px`), crear o editar un usuario puede quedar **físicamente bloqueado** por la barra de navegación inferior; en escritorio el sidebar/header atraviesan el overlay rompiendo la modalidad y permitiendo perder datos capturados con un clic fuera del cuadro.
- **Solución técnica concreta:**
  1. Extraer `UserFormModal.tsx` y `ResetPasswordModal.tsx` en `frontend/src/features/users/` renderizados con `createPortal(..., document.body)` y contenedor `fixed inset-0 z-modal flex items-end justify-center bg-ink/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4`.
  2. Aplicar estructura de 3 zonas (`max-h-[90dvh] flex-col overflow-hidden rounded-t-card sm:rounded-card`): cabecera fija, `<form className="flex-1 space-y-4 overflow-y-auto p-5">` y pie fijo con `safe-bottom`.
  3. Implementar `Escape` + focus trap + retorno de foco + scroll-lock del `body` y snapshot inicial para `isDirty` con confirmación inline `"¿Descartar cambios?"` antes de cerrar (mismo patrón ya probado en [AssignmentFormModal.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/assignments/AssignmentFormModal.tsx)).

#### C-02 · Activación/desactivación inmediata de Clientes y Usuarios en un solo toque sin confirmación de impacto ni candado síncrono `useRef`
- **Ubicación:** [ClientsPage.tsx:87-115, 411-425, 502-514](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L87-L115), [UsersPage.tsx:191-215, 562-578, 669-685](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L191-L215)
- **Módulo afectado:** Clientes (`/clients`) y Usuarios (`/users`)
- **Heurística / Eje:** Heurística #5 (Prevención de errores) y #3 (Control y libertad del usuario) · **Eje 1 (Acciones sensibles)**
- **Qué ocurre:**
  1. Pulsar `"Desactivar"` o `"Activar"` en `ClientsPage` o `UsersPage` dispara de inmediato el `PATCH` al servidor sin diálogo de confirmación.
  2. En `UsersPage`, desactivar una cuenta bloquea el inicio de sesión del técnico/administrador y lo excluye de asignaciones activas; en `ClientsPage`, oculta al cliente del catálogo de los técnicos en campo (`backend/logs/views.py:117-118`).
  3. En tarjetas móviles (`360px`–`430px`), el botón `"Desactivar"` (`34px`–`36px` de altura) está pegado a `"Editar"` / `"Contraseña"`, elevando el riesgo de toque accidental (*slip*).
  4. `handleToggleActive` depende únicamente del estado React `togglingId` sin `useRef` síncrono ni `AbortController`: un doble toque rápido puede enviar dos `PATCH` concurrentes antes del re-render.
- **Impacto real:** Un administrador puede suspender accidentalmente la cuenta de un técnico en turno o sacar de catálogo a un cliente activo sin advertencia previa sobre el efecto operativo.
- **Solución técnica concreta:**
  1. Reemplazar el disparo directo por un modal de confirmación con `createPortal` + `z-modal` (`ConfirmStatusModal` reutilizable o específico por entidad) que indique:
     - Registro afectado (nombre del cliente / nombre completo + `@username` + rol).
     - Consecuencia concreta (*"Al desactivar a `@tecnico1`, no podrá iniciar sesión ni recibir nuevas asignaciones. Sus bitácoras históricas se conservan."* / *"Al desactivar 'Clínica Norte', dejará de aparecer para nuevas bitácoras en campo. El historial previo permanece intacto."*).
     - Botón `"Cancelar"` con foco inicial seguro y botón confirmatorio (`btn-danger` al desactivar, `btn-primary` al reactivar).
  2. Proteger la confirmación con candado síncrono `toggleLockRef = useRef(false)` y `AbortController`, más advertencia/bloqueo si `!isOnline`.

#### C-03 · Falta de `AbortController`, guard síncrono `useRef` y bug de falso refresco en `ClientsPage` (`force: true` omitido)
- **Ubicación:** [ClientsPage.tsx:41-49, 73-85](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L41-L85), [useSyncQueue.ts:143-178](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts#L143-L178), [UsersPage.tsx:65-86, 137-189, 224-251](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L65-L86), [api.ts:253-261, 312-340](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts#L253-L340), [AuthContext.tsx:49-67](file:///home/david/workspace/python/bitacora-pwa/frontend/src/context/AuthContext.tsx#L49-L67), [LoginPage.tsx:46-64](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/LoginPage.tsx#L46-L64)
- **Módulo afectado:** Clientes, Usuarios, Autenticación y Capa API/Sync
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #5 (Prevención de errores) · **Ejes 1 y 4**
- **Qué ocurre:**
  1. **Bug de falso refresco en Clientes:** `ClientsPage.tsx:78` invoca `await refreshClients()` **sin `{ force: true }`**. En `useSyncQueue.ts:150-158`, cuando `force` es `false` y han pasado menos de 5 minutos (`CLIENTS_REFRESH_TTL_MS`) con `cachedCount > 0`, la función **retorna inmediatamente sin llamar a la API**. `ClientsPage` muestra igualmente el mensaje verde `"Catálogo de clientes actualizado y cacheado offline."` sin haber consultado al servidor.
  2. **Ausencia de `AbortController`:**
     - `UsersPage.tsx:65-86` llama `fetchOrganizationUsers()` sin `AbortSignal` (pese a que `api.ts:312` ya lo soporta) y consulta `navigator.onLine` en lugar de `isOnline`. Llamadas solapadas (clic en `"Actualizar"` + reconexión) pueden sobrescribirse fuera de orden.
     - `ClientsPage.tsx:44, 78` no pasa `signal` a `refreshClients({ force, signal })`, aunque `RefreshClientsOptions` ya lo acepta.
     - `api.ts` no acepta `signal?: AbortSignal` en `loginRequest` (`L253`), `createOrganizationUser` (`L317`), `updateOrganizationUser` (`L324`) ni `resetOrganizationUserPassword` (`L332`).
     - `AuthContext.tsx:53` llama `fetchMe()` sin `AbortController.signal` y solo depende de `[user?.id]`, por lo que si la PWA arranca offline nunca refresca el perfil/rol al recuperar conexión.
  3. **Sin candado síncrono `useRef` contra doble envío:** `UsersPage.tsx:137` (`handleSubmitForm`), `UsersPage.tsx:224` (`handleSubmitReset`), `LoginPage.tsx:46` (`handleSubmit`) y `ClientsPage.tsx:73` (`handleRefresh`) no verifican un `useRef` síncrono (de hecho, `handleSubmitForm` y `handleSubmitReset` ni siquiera verifican `if (savingForm) return`!). Un doble toque o doble `Enter` rápido puede duplicar `POST /users/` o `POST /auth/login/`.
- **Impacto real:** El administrador cree haber sincronizado cambios recientes de otros administradores en Clientes cuando la app no hizo ninguna petición; en Usuarios o Login un doble clic genera errores espurios o peticiones duplicadas, y navegar entre vistas deja requests activos.
- **Solución técnica concreta:**
  1. En `ClientsPage`, pasar `{ force: true, signal }` en el refresco manual `handleRefresh` y `{ force: false, signal }` en la carga inicial, administrados con `AbortController` en `useRef` y abortados en cleanup.
  2. Añadir `signal?: AbortSignal` a `loginRequest`, `createOrganizationUser`, `updateOrganizationUser` y `resetOrganizationUserPassword` en `api.ts`.
  3. En `useUsersManagement`, usar `usersAbortRef = useRef<AbortController | null>(null)` para abortar consultas previas y al desmontar, ignorando `isAbortError(err)`.
  4. Agregar candados síncronos `useRef` en todos los submits (`LoginPage`, `ClientFormModal`, `UserFormModal`, `ResetPasswordModal`, `handleRefresh`, `handleToggleActive`).
  5. En `AuthContext.tsx`, pasar `AbortController.signal` a `fetchMe(signal)` y volver a disparar el refresco cuando `window` emita el evento `online`.

#### C-04 · Estados de error, modo offline y vacío real colapsados en `UsersPage` (sin `"Reintentar"`) + fallo silencioso en carga inicial de `ClientsPage`
- **Ubicación:** [UsersPage.tsx:65-82, 294-322, 431-456](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L431-L456), [ClientsPage.tsx:41-49, 285-312](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L285-L312)
- **Módulo afectado:** Usuarios (`/users`) y Clientes (`/clients`)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema), #3 (Control y libertad) y #9 (Ayudar a reconocer, diagnosticar y recuperarse de errores) · **Ejes 3 y 4**
- **Qué ocurre:**
  1. En `UsersPage.tsx`, si `GET /users/` falla en la carga inicial (HTTP 500, timeout o pérdida intermitente de red), `users` permanece `[]`. La página muestra un banner descartable en `role="status"` **sin botón `"Reintentar"`** y debajo renderiza el bloque vacío `"Sin usuarios para los filtros actuales — Ajusta la búsqueda o crea un nuevo usuario"`.
  2. Si el administrador entra a `/users` estando **sin conexión** (`!isOnline`), `loadUsers()` sale de inmediato (`L66`), dejando `users = []` y mostrando el mismo mensaje engañoso `"Sin usuarios para los filtros actuales"` en vez de un estado offline claro.
  3. Tampoco distingue vacío real (`users.length === 0`) de vacío por filtros (`users.length > 0 && filteredUsers.length === 0`), ni ofrece botón `"Limpiar filtros"` ni CTA `"Crear primer usuario"`.
  4. En `ClientsPage.tsx:44-47`, el `useEffect` inicial silencia cualquier fallo (`.catch(() => {})`): si la caché de IndexedDB está vacía (primer inicio o caché limpiada) y la API devuelve error, el usuario ve `"No hay clientes registrados"` en vez de un error con `"Reintentar"`.
- **Impacto real:** El administrador puede interpretar una caída del servidor o falta de red como pérdida total de sus usuarios o clientes, sin recibir una acción clara de recuperación junto al error.
- **Solución técnica concreta:**
  1. Separar explícitamente los estados en ambos módulos: `loadError` independiente de `feedback` (toast/banner de mutación), distinguiendo:
     - **Carga inicial:** skeleton estructural.
     - **Error bloqueante** (sin datos cargados y `loadError` activo): tarjeta `role="alert"` con causa legible (`extractApiError`) y botón primario `"Reintentar"`.
     - **Sin conexión sin caché** (`!isOnline` y sin registros locales): tarjeta informativa con icono `CloudOff` explicando que la gestión requiere red (y en Clientes que se actualizará al reconectar).
     - **Vacío real** (sin filtros activos y 0 registros): mensaje claro + botón `"Crear primer cliente/usuario"` (si `isOnline`).
     - **Vacío por filtros** (existen registros, 0 coincidencias): mensaje con resumen de filtros activos + botón `"Limpiar filtros"`.
  2. Si ocurre un error durante un refresco teniendo datos previos visibles, preservar la tabla/tarjetas y mostrar un banner `role="alert"` con botón `"Reintentar"`.

---

### Alto

#### A-01 · `ClientFormModal` sin `createPortal`, sin protección `isDirty`, sin candado `useRef`, sin validación de teléfono/longitudes y con backdrop de bajo contraste
- **Ubicación:** [ClientFormModal.tsx:14, 102-106, 138-207, 245-358](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/ClientFormModal.tsx#L138-L207), [backend/logs/models.py:85-90](file:///home/david/workspace/python/bitacora-pwa/backend/logs/models.py#L85-L90)
- **Módulo afectado:** Clientes (`/clients` y creación rápida en `/new`)
- **Heurística / Eje:** Heurística #3 (Control y libertad), #4 (Consistencia y estándares), #5 (Prevención de errores), #9 (Recuperación de errores) · **Ejes 1 y 2**
- **Qué ocurre:**
  1. `ClientFormModal` no usa `createPortal(..., document.body)` (`L199`): aunque hoy funciona con `z-modal`, queda expuesto a contextos de apilamiento de sus padres (`ClientsPage` y `NewServiceLogPage`).
  2. **Cero protección `isDirty`:** hacer clic en el backdrop (`L203`), pulsar `Escape` (`L103`) o tocar `Cancelar` cierra el formulario de golpe y pierde razón social, contacto, correo, teléfono y dirección recién escritos.
  3. `handleSubmit` (`L140`) solo chequea estado React `if (saving) return` (sin `useRef` síncrono) y el `<form>` (`L245`) no declara `noValidate`, mezclando tooltips nativos del navegador con errores propios.
  4. No valida longitudes máximas contra el modelo Django (`name <= 200`, `contact_name <= 150`, `phone <= 50`, `contact_email <= 254`) ni formato razonable de teléfono (permitiendo caracteres basura o textos de 2 dígitos), y no señala el campo exacto con `aria-invalid` + texto de error inline (todo cae a un único banner superior).
  5. Usa `bg-paper/80` como backdrop (`L206`) en vez de `bg-ink/40` ([Layout.tsx:494](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L494), [CancelAssignmentModal.tsx:108](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/assignments/CancelAssignmentModal.tsx#L108)): en modo claro, `bg-paper/80` es casi blanco sobre una tarjeta `bg-paper-2` también blanca, difuminando los bordes del modal.
- **Impacto real:** Pérdida accidental de datos capturados en campo (incluso al crear un cliente rápido en `/new`), errores HTTP 400 evitables por exceder longitudes o teléfonos mal formados, y separación figura-fondo deficiente en tema claro.
- **Solución técnica concreta:**
  1. Envolver el JSX de `ClientFormModal` en `createPortal(..., document.body)` y cambiar el backdrop a `bg-ink/40 backdrop-blur-[1px]`.
  2. Guardar snapshot inicial al abrir para calcular `isDirty` y mostrar barra de confirmación inline `"Tienes cambios sin guardar. ¿Descartar?"` al intentar cerrar por backdrop, `Escape` o `Cancelar`.
  3. Añadir `noValidate`, candado `submittingRef = useRef(false)`, `maxLength` alineados a `models.py`, validación inline por campo (`name`, `contactName`, `phone`, `contactEmail`, `address`) con `aria-invalid`/`aria-describedby` y foco automático al primer campo inválido.

#### A-02 · Validaciones incompletas, ausencia de ver/ocultar contraseña, jerga técnica y desincronización de perfil propio en `UsersPage`
- **Ubicación:** [UsersPage.tsx:137-189, 224-251, 734-896, 942-1017](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L734-L896), [api.ts:129-150](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts#L129-L150)
- **Módulo afectado:** Usuarios (`/users`) y capa API
- **Heurística / Eje:** Heurística #2 (Relación entre el sistema y el mundo real), #5 (Prevención de errores) y #9 (Recuperación de errores) · **Eje 1**
- **Qué ocurre:**
  1. `handleSubmitForm` (`L137-150`) no valida formato ni longitud de `username` (Django `AbstractUser` solo admite letras, dígitos y `@/./+/-/_`, sin espacios, hasta 150 chars), ni formato de `email`, ni longitudes de `first_name`/`last_name` (`150`) o `password` (`8–128`).
  2. Los 3 campos de contraseña (`Contraseña inicial` en `L844`, `Nueva contraseña` en `L959` y `Confirmar contraseña` en `L978`) **no tienen botón mostrar/ocultar contraseña** ni validación inline de longitud/coincidencia en tiempo real.
  3. `API_FIELD_LABELS` en [api.ts:129-150](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts#L129-L150) omite `username`, `password`, `email`, `first_name`, `last_name`, `role` e `is_active`. Cuando el backend rechaza un campo, el usuario ve mensajes crudos como `"username: Ya existe un usuario..."` o `"password: ..."`.
  4. El formulario expone jerga técnica/interna: etiqueta `"Username *"` (`L785`) y opciones de `<select>` `"Técnico (TECHNICIAN)"` y `"Administrador (ADMIN)"` (`L813-814`).
  5. Si el administrador edita sus propios datos (`editingUser.id === currentUser?.id` en `L154-166`), `UsersPage` actualiza su lista local pero **no refresca `AuthContext` ni `authStorage`**, dejando el nombre/iniciales desactualizados en sidebar y header.
  6. Ambos modales omiten bloquear el botón de envío y avisar cuando `!isOnline` (`L880`, `L1001`) si se pierde la red mientras el modal está abierto.
- **Impacto real:** Errores evitables al asignar credenciales a técnicos (sin poder ver la clave temporal escrita), mensajes de error parcialmente en inglés técnico y fallos silenciosos si cae la red durante la edición.
- **Solución técnica concreta:**
  1. Implementar validación inline con `noValidate` para `username` (`/^[a-zA-Z0-9._@+-]+$/`, min 3, max 150, sin espacios), `email` (regex), `first_name`/`last_name` (max 150) y `password` (8–128 chars + coincidencia en vivo).
  2. Agregar toggle mostrar/ocultar contraseña accesible (`min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px]`, `aria-pressed`) en los 3 inputs de contraseña.
  3. Completar `API_FIELD_LABELS` en `api.ts` con `username: 'Nombre de usuario'`, `password: 'Contraseña'`, `email: 'Correo electrónico'`, `first_name: 'Nombre'`, `last_name: 'Apellido'`, `role: 'Rol'`, `is_active: 'Estado de la cuenta'`.
  4. Sustituir `"Username"` por `"Nombre de usuario"` y mostrar `"Técnico"` / `"Administrador"` (con texto de ayuda sobre permisos del rol).
  5. Exponer `updateUserProfile(partial)` en `AuthContext` para sincronizar inmediatamente sidebar/header cuando el admin edita su propia cuenta, y deshabilitar submit + mostrar alerta `CloudOff` si `!isOnline`.

#### A-03 · Regresiones de targets táctiles (`22px`–`36px` < `44px`) en móvil (`360px`–`430px`) en Clientes, Usuarios y Login
- **Ubicación:**
  - [UsersPage.tsx:313-320, 364-372, 386-425, 653, 663, 674, 723-731, 931-939](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L648-L686)
  - [ClientsPage.tsx:190-197, 234-243, 256-269, 496, 506](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L491-L515)
  - [LoginPage.tsx:80, 191-198](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/LoginPage.tsx#L191-L198)
  - [ThemeSwitcher.tsx:26, 37](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/ThemeSwitcher.tsx#L26)
- **Módulo afectado:** Clientes, Usuarios, Login y `ThemeSwitcher`
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares), #5 (Prevención de errores) y #7 (Eficiencia de uso) · **Eje 2 (Ergonomía móvil `360px`–`430px`)**
- **Qué ocurre:**
  - En tarjetas móviles de `UsersPage`, los botones `Editar`, `Contraseña` y `Desactivar` fuerzan `!min-h-[34px]` / `min-h-[34px]` (`34px`), sobreescribiendo explícitamente la regla móvil `min-height: 44px` de `index.css:201-205`.
  - En tarjetas móviles de `ClientsPage`, `Editar` y `Desactivar` aplican `min-h-[36px]` (`36px`), que al pertenecer a `@layer utilities` sobreescribe el `44px` de `.btn-secondary` en `@layer components`.
  - Los chips de filtro (`py-1.5`, ~`30px`), los botones `X` de limpiar búsqueda / cerrar aviso (`p-1`, `22px × 22px`), los botones cerrar modal en `UsersPage` (`p-1.5`, `28px × 28px`), el botón ojo de `LoginPage` (`p-1.5`, `28px × 28px`) y `ThemeSwitcher` (`h-9`, `36px`) caen por debajo de `44px`.
- **Impacto real:** Alta tasa de fallos de toque (*fat-finger errors*) en teléfonos de `360px`–`430px`, especialmente crítico al tener `"Desactivar"` pegado a `"Editar"`/`"Contraseña"` en tarjetas de Usuarios y Clientes.
- **Solución técnica concreta:**
  1. Remover `!min-h-[34px]` y `min-h-[36px]` en tarjetas móviles y aplicar `min-h-[44px] sm:min-h-[36px]` a botones de acción y chips/tabs de filtro.
  2. Aplicar `flex h-11 w-11 items-center justify-center sm:h-9 sm:w-9` a todos los botones de icono (cerrar modal, cerrar feedback, limpiar búsqueda, ver/ocultar contraseña y `ThemeSwitcher variant="compact"`).

#### A-04 · Monolito de 1,023 líneas en `UsersPage.tsx` (~40 KB) y acoplamiento en `ClientsPage.tsx` (538 líneas)
- **Ubicación:** [UsersPage.tsx:1-1023](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L1-L1023), [ClientsPage.tsx:1-538](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L1-L538)
- **Módulo afectado:** Usuarios y Clientes
- **Heurística / Eje:** Heurística #4 (Consistencia arquitectónica) y #7 (Eficiencia / rendimiento) · **Eje 2 (Modularización)**
- **Qué ocurre:** `UsersPage.tsx` concentra en un solo archivo 22 `useState`, llamadas API, filtros, KPIs, tabla escritorio, tarjetas móvil, modal de usuario y modal de contraseña. Cada pulsación en un input de cualquier modal dispara el re-render de toda la tabla y tarjetas subyacentes. `ClientsPage.tsx` (538 líneas) mezcla también capa de datos/sync, filtros, KPIs y ambas vistas responsivas. Esto contrasta con los bloques ya refactorizados en `frontend/src/features/dashboard/`, `frontend/src/features/reports/` y `frontend/src/features/service-log-wizard/`.
- **Impacto real:** Dificulta mantener validaciones, accesibilidad y paridad entre escritorio/móvil, e introduce re-renders innecesarios al escribir en modales en dispositivos móviles de gama baja.
- **Solución técnica concreta:** Modularizar siguiendo la convención de `frontend/src/features/`:
  - `frontend/src/features/users/`: `useUsersManagement.ts`, `UsersHeader.tsx`, `UsersKpiStrip.tsx`, `UsersFiltersBar.tsx`, `UsersDirectory.tsx`, `UserFormModal.tsx`, `ResetPasswordModal.tsx`, `ToggleUserStatusModal.tsx`, `UsersEmptyOrErrorState.tsx`, `UsersSkeleton.tsx`, `validation.ts`.
  - `frontend/src/features/clients/`: `useClientsManagement.ts`, `ClientsHeader.tsx`, `ClientsKpiStrip.tsx`, `ClientsFiltersBar.tsx`, `ClientsDirectory.tsx`, `ToggleClientStatusModal.tsx`, `ClientsEmptyOrErrorState.tsx`, `ClientsSkeleton.tsx`, `validation.ts` (manteniendo `ClientFormModal.tsx` compartido para `/clients` y `/new`).

#### A-05 · Pérdida de ruta destino post-login, expiración de sesión silenciosa y posible fuga de caché IndexedDB tras `logout(false)` en equipos compartidos
- **Ubicación:** [App.tsx:15-21](file:///home/david/workspace/python/bitacora-pwa/frontend/src/App.tsx#L15-L21), [LoginPage.tsx:42-64, 120-221](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/LoginPage.tsx#L42-L64), [AuthContext.tsx:41-89](file:///home/david/workspace/python/bitacora-pwa/frontend/src/context/AuthContext.tsx#L41-L89), [authStorage.ts:39-60](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/authStorage.ts#L39-L60), [api.ts:48-51, 117-121](file:///home/david/workspace/python/bitacora-pwa/frontend/src/services/api.ts#L117-L121)
- **Módulo afectado:** Autenticación, `AuthContext` y Capa Offline
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado), #3 (Control y libertad), #5 (Prevención de errores), #9 (Recuperación de errores), #10 (Ayuda) · **Ejes 1 y 4**
- **Qué ocurre:**
  1. **Bug de privacidad/aislamiento en equipos compartidos:** En `AuthContext.tsx:70-74`, `login()` comprueba `const previousUser = getStoredUser(); if (previousUser && previousUser.id !== data.user.id) await clearOfflineData();`. Sin embargo, cuando el Usuario A cierra sesión con `logout(false)` ([Layout.tsx:88](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L88)), `clearSession()` elimina `USER_KEY` de `localStorage`. Al entrar luego el Usuario B en la misma tablet, **`previousUser` es `null`, por lo que `clearOfflineData()` nunca corre** y el Usuario B hereda en IndexedDB las bitácoras, borradores (`serviceLogDrafts`) y clientes en caché del Usuario A.
  2. **Deep-linking roto:** `ProtectedRoute` ([App.tsx:18](file:///home/david/workspace/python/bitacora-pwa/frontend/src/App.tsx#L18)) redirige a `/login` sin `state={{ from: location }}` y `LoginPage` siempre navega a `'/'` (`L43, L58`).
  3. **Expiración de sesión sin aviso:** Cuando `notifyAuthExpired()` limpia la sesión tras fallo 401 del refresh token, el usuario aparece de golpe en `/login` sin mensaje que explique que su sesión expiró.
  4. **Callejón sin salida para recuperación de acceso:** `LoginPage` no explica cómo recuperar contraseña en este sistema corporativo ni distingue claramente error de credenciales (401) frente a timeout/servidor caído (5xx/sin respuesta) ni permite cancelar un login colgado.
- **Impacto real:** Riesgo real de exposición o mezcla de borradores entre técnicos que comparten tablet, frustración al perder la pantalla de trabajo tras expirar el token, y bloqueo sin orientación si olvidan su contraseña.
- **Solución técnica concreta:**
  1. Persistir un `LAST_OFFLINE_OWNER_ID_KEY` en `authStorage.ts` (que no se borra en `clearSession()`, solo al limpiar IndexedDB) para que `login()` limpie `clearOfflineData()` siempre que el nuevo `data.user.id` difiera del último propietario local.
  2. Pasar `state={{ from: location }}` en `ProtectedRoute` y almacenar un motivo efímero (`sessionStorage` `'bitacora_auth_notice' = 'expired'`) al dispararse `notifyAuthExpired()`, mostrándolo en `LoginPage` como banner informativo y redirigiendo al `from.pathname + from.search` validado tras autenticarse.
  3. En `LoginPage`, separar mensajes de error (401: *"Usuario o contraseña incorrectos, o cuenta desactivada."* vs red/timeout: *"No se pudo conectar con el servidor. Verifica tu señal e intenta de nuevo."*), añadir validación inline por campo y una nota discreta al pie: *"¿Olvidaste tu contraseña? Solicita el restablecimiento al administrador de tu organización."*

---

### Medio

#### M-01 · Encabezados `h1`/`h2` sin `max-w-none` sufren recorte `20ch`/`30ch` de `base.css` y desalinean estados vacíos centrados
- **Ubicación:** [base.css:9](file:///home/david/workspace/python/bitacora-pwa/frontend/src/base.css#L9), [ClientsPage.tsx:133, 290, 446](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L290), [UsersPage.tsx:259, 450, 603, 715, 922](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L450), [ClientFormModal.tsx:221](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/ClientFormModal.tsx#L221), [LoginPage.tsx:100](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/LoginPage.tsx#L100)
- **Módulo afectado:** Clientes, Usuarios y Login
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #8 (Diseño estético y minimalista) · **Eje 2**
- **Qué ocurre:** `base.css:9` impone `h1 { max-width: 20ch; }` y `h2 { max-width: 30ch; }`. Ningún `<h1>` o `<h2>` de estos cuatro archivos incluye `max-w-none`. El efecto más visible ocurre en los estados vacíos centrados (`ClientsPage:290` `"Sin resultados para los filtros actuales"` y `UsersPage:450` `"Sin usuarios para los filtros actuales"`): al superar `30ch` sin `mx-auto`, el título queda **encajonado a la izquierda** dentro de una tarjeta `text-center`. Además, razones sociales de clientes en móvil (`ClientsPage:446`) se cortan a `30ch` desperdiciando ancho disponible.
- **Impacto real:** Quiebre visual inmediato en estados vacíos y en nombres largos de empresas/usuarios tanto en escritorio como en `360px`–`430px`.
- **Solución técnica concreta:** Añadir `max-w-none` a todos los `h1` y `h2` de `ClientsPage`, `UsersPage`, `ClientFormModal` y `LoginPage` (y `mx-auto` si se fija un ancho máximo deliberado en empty states).

#### M-02 · Falta contador de resultados filtrados, botón `"Limpiar filtros"` y conteos/`aria-pressed` en filtros de Usuarios
- **Ubicación:** [ClientsPage.tsx:202-221, 223-273, 285-312](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L223-L273), [UsersPage.tsx:325-350, 352-428, 445-456](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L352-L428)
- **Módulo afectado:** Clientes (`/clients`) y Usuarios (`/users`)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado), #3 (Control y libertad), #6 (Reconocimiento antes que recuerdo), #7 (Eficiencia de uso) · **Eje 3**
- **Qué ocurre:**
  1. Ninguna de las dos pantallas muestra cuántos registros coinciden respecto al total (`"Mostrando X de Y"`).
  2. No existe un botón `"Limpiar filtros"` cuando hay búsqueda o filtros activos (ni en la barra superior ni en el estado vacío filtrado). En `UsersPage`, restablecer búsqueda + rol + estado exige 3 acciones separadas.
  3. En `UsersPage.tsx:376-426`, los filtros de rol y estado no muestran conteos por opción ni declaran `aria-pressed={active}` (inconsistente con `ClientsPage:260, 268`).
  4. Las tarjetas KPI de ambos módulos son estáticas; no permiten filtrar en un toque al hacer clic en `"Activos"`, `"Inactivos"`, `"Técnicos"` o `"Administradores"`.
- **Impacto real:** Menor trazabilidad al auditar catálogos medianos/grandes y fricción repetitiva al cambiar combinaciones de filtros.
- **Solución técnica concreta:** Incorporar línea de estado de filtros con contador `.measured` (`"Mostrando X de Y clientes/usuarios"`) + botón `"Limpiar filtros"` cuando `hasActiveFilters`, añadir conteos `.measured` y `aria-pressed` a los tabs de `UsersPage`, y hacer los KPIs interactivos con estado activo visible.

#### M-03 · Trazabilidad desaprovechada (`last_login`/`date_joined` en Usuarios y enlaces `tel:`/`mailto:` + última sincronización en Clientes)
- **Ubicación:** [UsersPage.tsx:464-586, 590-690](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L464-L586), [types/index.ts:68-69](file:///home/david/workspace/python/bitacora-pwa/frontend/src/types/index.ts#L68-L69), [ClientsPage.tsx:355-384, 463-488](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L355-L384)
- **Módulo afectado:** Usuarios (`/users`) y Clientes (`/clients`)
- **Heurística / Eje:** Heurística #6 (Reconocimiento antes que recuerdo) y #7 (Eficiencia de uso) · **Ejes 2 y 3**
- **Qué ocurre:**
  - El backend ya entrega `last_login` y `date_joined` en `/api/v1/users/` (`SIMPLE_JWT["UPDATE_LAST_LOGIN"] = True`), pero `UsersPage` los ignora por completo. El administrador no ve si una cuenta nueva ya inició sesión o lleva meses inactiva.
  - En `ClientsPage`, los teléfonos y correos son texto estático sin enlaces `tel:`/`mailto:`, y en modo offline no se muestra cuándo se actualizó por última vez el catálogo en caché.
  - En tabletas (`768px`–`1023px`, breakpoint `md:block`), la tabla de 6 columnas con 3 botones por fila en `UsersPage` puede requerir scroll horizontal sin pista visual de desplazamiento.
- **Impacto real:** Obliga a copiar/pegar teléfonos en móvil y priva al administrador de contexto clave antes de desactivar cuentas o restablecer contraseñas.
- **Solución técnica concreta:** Mostrar `"Último acceso"` en `.measured` (`"Sin accesos"` si `null`) dentro de cada fila/tarjeta de `UsersPage`; habilitar enlaces `tel:` y `mailto:` en `ClientsPage`; mostrar timestamp de última actualización en caché offline en `.measured`; y ajustar breakpoint de tabla de `UsersPage` a `lg:block` (manteniendo tarjetas en `< 1024px` para evitar desborde horizontal en tabletas con sidebar oculto).

#### M-04 · Inconsistencias visuales en temas claro/oscuro, badges `"Admin"`, banner offline, KPIs en `360px` y semántica del botón `"Desactivar"`
- **Ubicación:** [ClientsPage.tsx:136, 171, 202-221, 417, 508](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L136), [UsersPage.tsx:262, 295, 569, 676, 703, 910](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L262), [LoginPage.tsx:74, 122](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/LoginPage.tsx#L122), [ClientFormModal.tsx:206](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/ClientFormModal.tsx#L206)
- **Módulo afectado:** Clientes, Usuarios y Login
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #8 (Diseño estético y minimalista) · **Eje 2 (Temas claro/oscuro)**
- **Qué ocurre:**
  1. **Badge `"Admin"` inconsistente:** `ClientsPage:136` usa `border-rule bg-paper-2 text-muted`, `UsersPage:262` usa `border-accent bg-accent-soft text-accent`, y `Layout:186` usa `border-accent/30 bg-accent-soft text-accent`.
  2. **Semántica de color offline contradictoria:** `ClientsPage:171` usa `accent` con `text-ink`, `UsersPage:295` usa `accent` con `text-accent`, y `LoginPage:74, 122` usa `cool` (azul reservado por `design.md` para telemetría/instrumentos) para `"Sin conexión"`.
  3. **KPIs de Clientes desalineados en `360px`:** `grid-cols-3` con `p-4` (`ClientsPage:202`) hace que `"Total clientes"` salte a 2 líneas mientras `"Activos"` e `"Inactivos"` quedan en 1 línea, desalineando verticalmente los números.
  4. **Confusión visual de `"Desactivar"`:** Usa `border-accent bg-accent-soft text-accent` (mismo acento ámbar del CTA primario `"Nuevo Cliente"`/`"Nuevo Usuario"`), en vez de un tono de advertencia/peligro sutil (`bad`) claramente separado de acciones constructivas.
  5. **Backdrop `bg-paper/80`** en `ClientFormModal` y ambos modales de `UsersPage` pierde contraste en tema claro frente a `bg-ink/40` usado en `Layout` y `CancelAssignmentModal`.
- **Impacto real:** Ruido visual entre pantallas de un mismo panel administrativo y menor contraste percibido en modales sobre tema claro (`paper`).
- **Solución técnica concreta:** Estandarizar badge `"Admin"` (`border-accent/30 bg-accent-soft text-accent`), banner offline (`border-accent/50 bg-accent-soft text-ink` con icono `text-accent`), backdrop modal (`bg-ink/40 backdrop-blur-[1px]`), KPIs de Clientes con `flex flex-col justify-between p-3 sm:p-4`, y estilo diferenciado para `"Desactivar"` (`border-bad/40 bg-bad-soft text-bad` en confirmación / neutro con hover `bad` en fila).

#### M-05 · Primer pliegue sobrecargado en `LoginPage` móvil (`360px`–`430px`) y `ThemeSwitcher` segmentado demasiado pequeño
- **Ubicación:** [LoginPage.tsx:69-132, 152-222](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/LoginPage.tsx#L69-L132)
- **Módulo afectado:** Autenticación (`/login`)
- **Heurística / Eje:** Heurística #7 (Eficiencia de uso) y #8 (Diseño estético y minimalista) · **Ejes 1 y 2**
- **Qué ocurre:**
  1. En móvil (`< md`), el panel de identidad + badge `"PWA Offline-First"` + el bloque `"Acceso offline protegido"` (`L88-116`) ocupan ~220px por encima del formulario; al aparecer el banner `isOffline` (`L121-132`), ambos repiten prácticamente el mismo mensaje y empujan el botón `"Iniciar sesión"` fuera del primer pliegue en `360×640`.
  2. La barra superior (`L80`) renderiza `<ThemeSwitcher variant="segmented" />` incluso en `360px`, donde cada botón queda reducido a solo icono de ~`32×36px` (< `44px`).
  3. El campo de usuario (`L152`) incluye `autoCapitalize="none"`, pero omite `autoCorrect="off"` y `spellCheck={false}` (iOS puede autocorregir usernames técnicos como `tecnico1`).
- **Impacto real:** Mayor fricción al iniciar sesión en campo con una mano en pantallas pequeñas y autocorrecciones indeseadas en el nombre de usuario.
- **Solución técnica concreta:** En `< md`, compactar la cabecera de marca, mover la nota `"Acceso offline protegido"` debajo del formulario (y ocultarla cuando `isOffline` ya muestra su aviso), usar `ThemeSwitcher variant="compact"` (`44×44px`) en `< sm` y `segmented` en `sm+`, y añadir `autoCorrect="off" spellCheck={false}` al input de usuario.

#### M-06 · Flash de estado vacío en carga inicial de `ClientsPage` y skeletons con CLS / destrucción de tabla al refrescar `UsersPage`
- **Ubicación:** [ClientsPage.tsx:28-30, 202-221, 276-284](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L276-L284), [UsersPage.tsx:70, 325-350, 431-444](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L431-L444)
- **Módulo afectado:** Clientes (`/clients`) y Usuarios (`/users`)
- **Heurística / Eje:** Heurística #1 (Visibilidad del estado del sistema) y #4 (Consistencia y estándares) · **Eje 4**
- **Qué ocurre:**
  1. En `ClientsPage`, si IndexedDB está vacío (primer acceso tras login) y `isOnline` es `true`, `useLiveQuery` resuelve a `[]` en pocos milisegundos mientras `refreshClients()` sigue descargando del servidor, provocando un **destello de `"No hay clientes registrados"`** antes de pintar el catálogo.
  2. En `UsersPage.tsx:70`, pulsar `"Actualizar"` teniendo ya usuarios en pantalla vuelve `loading = true`, **ocultando toda la tabla/tarjetas y reemplazándolas por 4 filas de skeleton** (CLS severo y pérdida de contexto/scroll).
  3. Los skeletons actuales no replican la geometría de tabla (`<thead>` + columnas) ni de tarjetas móviles, y `animate-spin`/`animate-pulse` omiten `motion-reduce:animate-none`.
- **Impacto real:** Parpadeo desconcertante en la primera carga y salto visual en cada actualización manual.
- **Solución técnica concreta:** En `ClientsPage`, derivar `isInitialLoading = clients === undefined || (allClients.length === 0 && refreshing && !loadError)`. En `UsersPage`, separar `initialLoading` (`!hasLoadedOnce && loading`) de `isRefreshing` (`hasLoadedOnce && loading`) para conservar la tabla visible con atenuación/indicador sutil mientras actualiza. Crear `ClientsSkeleton` y `UsersSkeleton` con geometría fiel y `motion-reduce:animate-none`.

---

### Bajo

#### B-01 · Brechas menores de semántica y accesibilidad en buscadores, listas móviles, tablas y avisos de feedback
- **Ubicación:** [ClientsPage.tsx:182, 227-233, 463-488](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx#L463-L488), [UsersPage.tsx:305, 356-362, 465-472](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L465-L472), [LoginPage.tsx:191-198](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/LoginPage.tsx#L191-L198)
- **Módulo afectado:** Clientes, Usuarios y Login
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) y #6 (Reconocimiento) · **Ejes 1 y 2** *(nota: aspectos detallados de accesibilidad corresponden a una auditoría a11y dedicada; se señalan solo solapamientos directos de usabilidad)*
- **Qué ocurre:**
  - Los `<input type="search">` de Clientes y Usuarios no tienen `<label>` ni `aria-label`.
  - `ClientsPage.tsx:463-488` usa `<dl>` con `<div>` y `<span>` sin `<dt>`/`<dd>` (HTML inválido).
  - `UsersPage.tsx:465-472` omite `scope="col"` en sus `<th>`.
  - Los avisos `feedback` de Clientes y Usuarios usan `role="status"` incluso cuando `feedback.type === 'err'` (deberían usar `role="alert"` para errores).
  - El botón mostrar/ocultar contraseña en `LoginPage:191` omite `aria-pressed={showPassword}` y mantiene visible la clave al enviar.
- **Impacto real:** Lectores de pantalla anuncian inputs sin nombre o pierden anuncios inmediatos de errores.
- **Solución técnica concreta:** Añadir `aria-label` a los buscadores, cambiar `<dl>` de `ClientsPage` móvil por `<ul className="space-y-1.5">`, agregar `scope="col"` en `UsersPage`, alternar `role="alert"` / `role="status"` según `feedback.type` y añadir `aria-pressed={showPassword}` (ocultando la clave al enviar el formulario).

#### B-02 · Pulido de consistencia en `Layout.tsx` (modal de logout sin portal/`useRef`), `ThemeSwitcher` móvil y orden tras crear usuario
- **Ubicación:** [Layout.tsx:84-94, 323, 486-589](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx#L486-L589), [ThemeSwitcher.tsx:26](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/ThemeSwitcher.tsx#L26), [UsersPage.tsx:177](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/UsersPage.tsx#L177)
- **Módulo afectado:** `Layout`, `ThemeSwitcher` y Usuarios
- **Heurística / Eje:** Heurística #4 (Consistencia y estándares) · **Eje 2**
- **Qué ocurre:**
  - El modal de cierre de sesión en `Layout.tsx:486` no usa `createPortal`, focus trap ni `useRef` en `handleConfirmLogout`.
  - En la barra móvil de `Layout.tsx:323`, `<ThemeSwitcher variant="compact" />` mide `h-9 w-9` (`36px`) junto al botón de perfil de `h-11 w-11` (`44px`), produciendo asimetría y un target `< 44px`.
  - En `UsersPage.tsx:177`, un usuario recién creado se inserta al final de la lista (`[...prev, created]`) en lugar de mantener el orden alfabético del backend (`first_name`, `last_name`, `username`), haciendo que cambie de posición al refrescar.
- **Impacto real:** Inconsistencia menor de comportamiento y desorden temporal tras crear un usuario.
- **Solución técnica concreta:** Envolver el modal de logout en `createPortal(..., document.body)` con focus trap y `loggingOutRef`; elevar `ThemeSwitcher` compact a `h-11 w-11 sm:h-9 sm:w-9`; y aplicar un helper `sortOrganizationUsers` al insertar/actualizar usuarios en `UsersPage`.

---

## 3. Plan de Refactorización por Fases

### Fase 1 — Estabilidad API, `AbortController`, validaciones, modales `z-modal`/`isDirty` y confirmaciones
**Objetivo:** Eliminar bloqueos críticos en móvil, race conditions, falsos refrescos, desactivaciones accidentales y riesgo de datos cruzados entre cuentas.

| # | Tarea concreta | Archivos involucrados | Hallazgos resueltos |
| :-: | :--- | :--- | :--- |
| 1.1 | Añadir `signal?: AbortSignal` a `loginRequest`, `createOrganizationUser`, `updateOrganizationUser` y `resetOrganizationUserPassword`, y completar `API_FIELD_LABELS` en español para campos de usuario/auth. | `frontend/src/services/api.ts` | C-03, A-02 |
| 1.2 | Corregir `ClientsPage` para usar `refreshClients({ force: true, signal })` en refresco manual y `{ force: false, signal }` en carga inicial con `AbortController` + `useRef`. | `frontend/src/pages/ClientsPage.tsx` | C-03 |
| 1.3 | Incorporar `AbortController` en `UsersPage` (`loadUsers` y mutaciones) y candados síncronos `useRef` en todos los submits/toggles de Usuarios, Clientes y Login. | `frontend/src/pages/UsersPage.tsx`, `frontend/src/pages/ClientsPage.tsx`, `frontend/src/pages/LoginPage.tsx`, `frontend/src/components/ClientFormModal.tsx` | C-03 |
| 1.4 | Endurecer `ClientFormModal`: `createPortal`, backdrop `bg-ink/40`, `isDirty` con confirmación inline de descarte, `noValidate`, `maxLength` alineados a `models.py`, validación inline de teléfono/correo/nombre y `submittingRef`. | `frontend/src/components/ClientFormModal.tsx` | A-01 |
| 1.5 | Extraer y rehacer modales de Usuarios (`UserFormModal`, `ResetPasswordModal`) con `createPortal` + `z-modal`, `max-h-[90dvh]` + scroll interno + `safe-bottom`, `Escape`, focus trap, `isDirty`, aviso/bloqueo `!isOnline`, toggle mostrar/ocultar contraseña y validación inline completa (`username`, `email`, `password` 8–128, coincidencia). | `frontend/src/features/users/UserFormModal.tsx`, `frontend/src/features/users/ResetPasswordModal.tsx`, `frontend/src/features/users/validation.ts` | C-01, A-02 |
| 1.6 | Añadir modales de confirmación con contexto de impacto (`createPortal` + `z-modal`) antes de activar/desactivar Clientes y Usuarios, con foco inicial seguro en `Cancelar` y guard `useRef`. | `frontend/src/features/clients/ToggleClientStatusModal.tsx`, `frontend/src/features/users/ToggleUserStatusModal.tsx` | C-02 |
| 1.7 | Blindar `AuthContext` y `authStorage`: persistir `LAST_OFFLINE_OWNER_ID_KEY` para purgar IndexedDB al cambiar de usuario incluso tras `logout(false)`, pasar `AbortController.signal` a `fetchMe`, re-sincronizar perfil al volver `online`, y exponer `updateUserProfile` para edición propia. | `frontend/src/context/AuthContext.tsx`, `frontend/src/services/authStorage.ts` | C-03, A-02, A-05 |

**Criterio de salida Fase 1:** `npm run build` / `tsc --noEmit` sin errores; ningún modal bloqueado por header/bottom-nav en `360×640`; cero desactivaciones sin confirmación; `"Actualizar"` en Clientes dispara siempre petición real; cambiar de usuario tras logout limpia IndexedDB.

---

### Fase 2 — Modularización (`features/*`), filtros, trazabilidad y ergonomía de formularios/Auth
**Objetivo:** Desmantelar los monolitos siguiendo el patrón `features/*`, maximizar trazabilidad administrativa y completar el flujo limpio de autenticación.

| # | Tarea concreta | Archivos involucrados | Hallazgos resueltos |
| :-: | :--- | :--- | :--- |
| 2.1 | Modularizar `UsersPage.tsx` en `frontend/src/features/users/` (`useUsersManagement.ts`, `UsersHeader`, `UsersKpiStrip`, `UsersFiltersBar`, `UsersDirectory`, orden alfabético consistente al crear/editar). | `frontend/src/pages/UsersPage.tsx`, `frontend/src/features/users/*` | A-04, B-02 |
| 2.2 | Modularizar `ClientsPage.tsx` en `frontend/src/features/clients/` (`useClientsManagement.ts`, `ClientsHeader`, `ClientsKpiStrip`, `ClientsFiltersBar`, `ClientsDirectory`). | `frontend/src/pages/ClientsPage.tsx`, `frontend/src/features/clients/*` | A-04 |
| 2.3 | Añadir barra de trazabilidad con contador `.measured` (`"Mostrando X de Y"`), botón `"Limpiar filtros"` (barra + empty state), conteos y `aria-pressed` en filtros de Usuarios, y KPIs clicables para filtrado rápido. | `frontend/src/features/clients/ClientsFiltersBar.tsx`, `ClientsKpiStrip.tsx`, `frontend/src/features/users/UsersFiltersBar.tsx`, `UsersKpiStrip.tsx` | M-02 |
| 2.4 | Mostrar `last_login` (`.measured`, `"Sin accesos"` si `null`) en `UsersDirectory`, habilitar enlaces `tel:` y `mailto:` + sello de última actualización offline en `ClientsDirectory`, y ajustar tabla de Usuarios a `lg:block` para evitar overflow en tabletas. | `frontend/src/features/users/UsersDirectory.tsx`, `frontend/src/features/clients/ClientsDirectory.tsx` | M-03 |
| 2.5 | Completar flujo de Auth: deep-linking `state={{ from: location }}` en `ProtectedRoute`, aviso explícito de sesión expirada tras 401 (`sessionStorage`), mensajes diferenciados credenciales vs red/timeout, nota de recuperación con administrador y primer pliegue compacto en `LoginPage` móvil (`360px`). | `frontend/src/App.tsx`, `frontend/src/pages/LoginPage.tsx`, `frontend/src/services/api.ts` | A-05, M-05 |

**Criterio de salida Fase 2:** `UsersPage.tsx` y `ClientsPage.tsx` reducidos a compositores delgados (`< 180` líneas); filtros con contador y `"Limpiar filtros"` en un toque; deep-link `/clients` o `/logs/:id` restaurado tras login; aviso visible al expirar sesión.

---

### Fase 3 — Skeletons sin CLS, estados vacíos/error diferenciados, consistencia de temas y pulido táctil `360px`–`430px`
**Objetivo:** Cerrar todos los estados visuales (carga, refresco, offline, vacío real, vacío filtrado, error con `"Reintentar"`) y alinear la interfaz al 100% con `design.md` en ambos temas y en móvil.

| # | Tarea concreta | Archivos involucrados | Hallazgos resueltos |
| :-: | :--- | :--- | :--- |
| 3.1 | Implementar estados diferenciados (`UsersEmptyOrErrorState`, `ClientsEmptyOrErrorState`) con botón `"Reintentar"` en errores `role="alert"`, estado offline explícito sin caché, vacío real con CTA y vacío por filtros con `"Limpiar filtros"`. | `frontend/src/features/users/UsersEmptyOrErrorState.tsx`, `frontend/src/features/clients/ClientsEmptyOrErrorState.tsx` | C-04 |
| 3.2 | Crear `UsersSkeleton` y `ClientsSkeleton` con geometría fiel a tabla/tarjetas y `motion-reduce:animate-none`; eliminar flash de vacío en Clientes y preservar tabla visible durante refresco en Usuarios. | `frontend/src/features/users/UsersSkeleton.tsx`, `frontend/src/features/clients/ClientsSkeleton.tsx` | M-06 |
| 3.3 | Pulido táctil `360px`–`430px`: elevar todos los botones de acción móvil, chips de filtro, toggles de contraseña, botones `X` y `ThemeSwitcher` compact a `≥ 44px`; migrar modal de logout en `Layout.tsx` a `createPortal` + focus trap + `useRef`. | `frontend/src/features/clients/*`, `frontend/src/features/users/*`, `frontend/src/pages/LoginPage.tsx`, `frontend/src/components/ThemeSwitcher.tsx`, `frontend/src/components/Layout.tsx` | A-03, B-02 |
| 3.4 | Consistencia visual y semántica en temas claro/oscuro: añadir `max-w-none` a todos los `h1`/`h2`, unificar badge `"Admin"`, banner offline (`accent` + `text-ink`), KPIs de Clientes en `360px`, semántica de `"Desactivar"`, `aria-label` en buscadores, `scope="col"`, lista `<ul>` válida en Clientes móvil y `role="alert"`/`role="status"` dinámico. | `frontend/src/features/clients/*`, `frontend/src/features/users/*`, `frontend/src/components/ClientFormModal.tsx`, `frontend/src/pages/LoginPage.tsx` | M-01, M-04, B-01 |

**Criterio de salida Fase 3:** Verificación visual y funcional en `360×640`, `430×932` y `1280×800`, tema claro (`paper`) y oscuro (`graphite`), modos online, offline y error HTTP simulado, comprobando cero targets `< 44px`, cero CLS en carga/refresco y cero encabezados desalineados.
