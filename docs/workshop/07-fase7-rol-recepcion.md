# Fase 7 — Implementación del Rol `RECEPTION` (Recepción de Taller)

Documento de cierre de la **Fase 7** del módulo de **Taller Interno (`/workshop`)** en TRAZIX. Detalla la incorporación del tercer rol de usuario **`RECEPTION` (Recepción)** para el personal de mostrador, preservando de manera estrictamente aditiva la operación existente de `ADMIN`, `TECHNICIAN`, bitácoras de campo y asignaciones.

---

## 1. Resumen Ejecutivo

El rol **`RECEPTION`** habilita al personal de mostrador del taller para operar de punta a punta sobre **Clientes** y **Órdenes de Taller** dentro de su organización (crear órdenes, asignar/reasignar técnicos reparadores, gestionar ítems y fotos, cobrar, entregar con firma y generar/imprimir boletas PDF), manteniendo aislamiento estricto respecto a:
- **No aparece como técnico reparador** en `/api/v1/technicians/` ni puede ser asignado en órdenes de taller o asignaciones de campo.
- **No puede eliminar órdenes de taller** (`DELETE /api/workshop/orders/{id}/` → `403 Forbidden`) ni eliminar/desactivar clientes (`403 Forbidden`), acciones que permanecen exclusivas de `ADMIN`.
- **No tiene acceso a módulos ajenos al mostrador**: Bitácoras de campo (`/api/v1/service-logs/`), Asignaciones (`/api/v1/assignments/`), Gestión de Usuarios (`/api/v1/users/`) y Reportes (`/api/v1/reports/*`) retornan `403 Forbidden`.

---

## 2. Archivos Creados y Modificados

### 2.1 Backend (`backend/`)

| Archivo | Acción | Cambios realizados |
| :--- | :---: | :--- |
| [0005_alter_user_role.py](file:///home/david/workspace/python/bitacora-pwa/backend/logs/migrations/0005_alter_user_role.py) | Creado | Migración estrictamente aditiva que agrega la opción `('RECEPTION', 'Recepción')` en `User.role` sin alterar datos existentes. |
| [models.py](file:///home/david/workspace/python/bitacora-pwa/backend/logs/models.py) | Modificado | Se agregó `RECEPTION = "RECEPTION", "Recepción"` a `User.Role(models.TextChoices)`. |
| [permissions.py](file:///home/david/workspace/python/bitacora-pwa/backend/logs/permissions.py) | Modificado | Se añadieron `is_org_reception`, `is_org_admin_or_reception`, `IsOrganizationAdminOrReception` e `IsClientAuthorized` (conservando `IsOrganizationAdminOrReadOnly` intacta). Se restringió `IsAdminOrOwnerTechnician` e `IsAdminOrAssignedTechnician` para devolver `403` a `RECEPTION`. |
| [serializers.py](file:///home/david/workspace/python/bitacora-pwa/backend/logs/serializers.py) | Modificado | `ClientSerializer.validate` impide que `RECEPTION` cree clientes inactivos o modifique `is_active` (`403 PermissionDenied`). `ServiceAssignmentSerializer.validate_technician` rechaza usuarios con rol `RECEPTION`. |
| [views.py](file:///home/david/workspace/python/bitacora-pwa/backend/logs/views.py) | Modificado | `ClientViewSet` usa `IsClientAuthorized`. `OrganizationTechnicianViewSet` usa `IsOrganizationAdminOrReception` y filtra `role__in=[TECHNICIAN, ADMIN]` (excluyendo `RECEPTION`). `OrganizationUserManagementViewSet` admite `?role=RECEPTION` validando contra `User.Role.values`. |
| [views.py](file:///home/david/workspace/python/bitacora-pwa/backend/reports/views.py) | Modificado | Se añadió `IsAdminOrOwnerTechnician` a `ServiceLogPDFView` y `ServiceLogNotifyView` para que `RECEPTION` reciba `403 Forbidden` en todos los endpoints de `reports/` (junto a `ExecutiveReportView` que ya exigía `IsOrganizationAdmin`). |
| [permissions.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/permissions.py) | Modificado | `IsWorkshopOrderAuthorized` otorga a `RECEPTION` permiso completo de lectura, creación, edición, cambio de estado, gestión de ítems/fotos y descarga de PDF sobre cualquier orden de su organización, manteniendo `DELETE /api/workshop/orders/{id}/` bloqueado (`403 Forbidden`, exclusivo de `ADMIN`). |
| [serializers.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/serializers.py) | Modificado | `WorkshopOrderDetailSerializer.validate_assigned_technician` rechaza asignar una orden de taller a un usuario con rol `RECEPTION` (`400 Bad Request`). |
| [tests.py](file:///home/david/workspace/python/bitacora-pwa/backend/logs/tests.py) | Modificado | Se añadió `test_reception_role_permissions_and_technician_exclusion` validando creación/filtro de `RECEPTION`, exclusión en `/api/v1/technicians/`, CRUD parcial de clientes (sin desactivar/eliminar) y `403` en usuarios, bitácoras, asignaciones y reportes. |
| [tests.py](file:///home/david/workspace/python/bitacora-pwa/backend/workshop/tests.py) | Modificado | Se añadió `test_reception_role_workshop_permissions_matrix` validando aislamiento multi-tenant, creación y edición de órdenes ajenas, reasignación de técnicos, rechazo al asignar un `RECEPTION`, gestión de ítems y fotos, cambio de estado/entrega con firma, PDF y `403` en `DELETE` de órdenes propias o ajenas. |

### 2.2 Frontend (`frontend/src/`)

| Archivo | Acción | Cambios realizados |
| :--- | :---: | :--- |
| [index.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/types/index.ts) | Modificado | Se agregó `'RECEPTION'` al tipo `UserRole` y `'RECEPTION': 'Recepción'` en `USER_ROLE_LABELS`. |
| [AuthContext.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/context/AuthContext.tsx) | Modificado | Se expuso el helper booleano `isReception` (`user?.role === 'RECEPTION'`). |
| [SyncContext.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/context/SyncContext.tsx) | Modificado | Se pasó `{ clientsOnly: isReception }` a `useSyncQueue` para evitar sincronizar bitácoras/asignaciones en sesiones de recepción. |
| [useSyncQueue.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/hooks/useSyncQueue.ts) | Modificado | Se añadió la opción `clientsOnly` para refrescar únicamente clientes en `RECEPTION` sin disparar peticiones `403` a `/service-logs/` o `/assignments/`. |
| [App.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/App.tsx) | Modificado | Se crearon los guards `AdminOrReceptionRoute` (para `/clients`) y `FieldOpsRoute` (para `/`, `/assignments`, `/new`, `/logs/:id`), redirigiendo a `RECEPTION` a `/workshop`. `AdminRoute` también redirige a `/workshop` cuando el usuario es `RECEPTION`. |
| [LoginPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/LoginPage.tsx) | Modificado | Si el usuario autenticado es `RECEPTION` y el destino es `/`, redirige directamente a `/workshop`. |
| [Layout.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/Layout.tsx) | Modificado | Menú lateral, barra móvil inferior y menú de perfil filtrados para `RECEPTION`: muestra únicamente **Taller** (`/workshop`) y **Clientes** (`/clients`), oculta Tablero Operativo, Asignaciones, Nueva Bitácora, Usuarios, Reportes Ejecutivos y la tarjeta de Cola Offline de campo, y muestra la etiqueta/ícono de **Recepción**. |
| [useUsersManagement.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/users/useUsersManagement.ts) | Modificado | Se agregó el contador `reception` en `UsersCounts`. |
| [UserFormModal.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/users/UserFormModal.tsx) | Modificado | Se agregó `<option value="RECEPTION">Recepción</option>` al selector de rol. |
| [UsersDirectory.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/users/UsersDirectory.tsx) | Modificado | Se incorporó badge e ícono (`UserCheck`) dedicados para el rol `RECEPTION` en vista tabular y móvil. |
| [UsersFiltersBar.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/users/UsersFiltersBar.tsx) | Modificado | Se añadió la pestaña de filtro `Recepción` con contador en vivo. |
| [UsersKpiStrip.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/users/UsersKpiStrip.tsx) | Modificado | Se agregó la tarjeta KPI interactiva de `Recepción` en la barra superior (`lg:grid-cols-5`). |
| [ToggleUserStatusModal.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/users/ToggleUserStatusModal.tsx) | Modificado | Se actualizó el badge de rol en el modal de confirmación para distinguir `RECEPTION`. |
| [utils.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/utils.ts) | Modificado | `canModifyWorkshopOrder` acepta `isReception = false` y autoriza a `RECEPTION` a modificar cualquier orden de su organización (sujeta al bloqueo `order.status !== 'DELIVERED'` para edición de contenido). |
| [useWorkshopBoard.ts](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/useWorkshopBoard.ts) | Modificado | Permite a `RECEPTION` cargar `/api/v1/technicians/` para filtros y asignación, sin incluirse a sí mismo en `technicianOptions` ni `assignableTechnicians`. |
| [WorkshopBoardPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/WorkshopBoardPage.tsx) | Modificado | Propaga `isReception` a Kanban, Lista y Modal de nueva orden; `defaultTechnicianId` solo preselecciona al usuario actual si su rol es `TECHNICIAN`. |
| [WorkshopKanbanBoard.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopKanbanBoard.tsx) | Modificado | Propaga `isReception` a `canModifyWorkshopOrder`. |
| [WorkshopOrderList.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopOrderList.tsx) | Modificado | Propaga `isReception` a `canModifyWorkshopOrder`. |
| [NewWorkshopOrderModal.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/NewWorkshopOrderModal.tsx) | Modificado | Habilita el botón inline **«Nuevo cliente»** también para `RECEPTION`. |
| [WorkshopOrderDetailPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/WorkshopOrderDetailPage.tsx) | Modificado | Carga técnicos asignables para `RECEPTION`, aplica `canModifyWorkshopOrder(..., isAdmin, isReception)` y mantiene `canEditOrderContent = canModify && order.status !== 'DELIVERED'`. |
| [ClientsPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/ClientsPage.tsx) | Modificado | Pasa `canToggleStatus={isAdmin}` a `ClientsDirectory` y limita `ToggleClientStatusModal` exclusivamente a `ADMIN`. |
| [ClientsDirectory.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/clients/ClientsDirectory.tsx) | Modificado | Oculta el botón **Desactivar / Activar** cuando `canToggleStatus` es `false` (`RECEPTION`), manteniendo disponible **Editar**. |
| [ClientFormModal.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/components/ClientFormModal.tsx) | Modificado | Oculta la casilla `Cliente activo` y omite `is_active` del payload cuando el usuario no es `ADMIN`. |

### 2.3 Documentación (`docs/workshop/`)

| Archivo | Acción | Contenido |
| :--- | :---: | :--- |
| [07-fase7-rol-recepcion.md](file:///home/david/workspace/python/bitacora-pwa/docs/workshop/07-fase7-rol-recepcion.md) | Creado | Documentación técnica y evidencia de validación de la Fase 7. |

---

## 3. Matriz Final de Permisos (`ADMIN` vs `RECEPTION` vs `TECHNICIAN`)

Todas las reglas aplican estrictamente dentro del tenant (`organization`) del usuario autenticado.

| Módulo / Operación | Endpoint / Ruta | `ADMIN` | `RECEPTION` | `TECHNICIAN` |
| :--- | :--- | :---: | :---: | :---: |
| **Taller — Listar / Ver órdenes** | `GET /api/workshop/orders/` | Todas (org) | Todas (org) | Todas (org) |
| **Taller — Crear orden** | `POST /api/workshop/orders/` | Permitido | Permitido | Permitido |
| **Taller — Editar orden / reasignar técnico** | `PATCH /api/workshop/orders/{id}/` | Cualquiera (org) | Cualquiera (org) | Solo propias, asignadas a él o sin asignar |
| **Taller — Cambiar estado / Cobrar / Entregar** | `PATCH /api/workshop/orders/{id}/status/` | Cualquiera (org) | Cualquiera (org) | Solo propias, asignadas a él o sin asignar |
| **Taller — Ítems (cotización / piezas)** | `GET/POST/PATCH/DELETE .../items/` | Cualquiera (org) | Cualquiera (org) | Solo propias, asignadas a él o sin asignar |
| **Taller — Fotos (subir / eliminar)** | `GET/POST/DELETE .../photos/` | Cualquiera (org) | Cualquiera (org) | Solo propias, asignadas a él o sin asignar |
| **Taller — Descargar / Imprimir boleta PDF** | `GET /api/workshop/orders/{id}/pdf/` | Cualquiera (org) | Cualquiera (org) | Cualquiera (org) |
| **Taller — Eliminar orden** | `DELETE /api/workshop/orders/{id}/` | **Permitido** | **`403 Forbidden`** | **`403 Forbidden`** |
| **Clientes — Listar / Ver** | `GET /api/v1/clients/` | Todos (activos/inactivos) | Activos (org) | Activos (org) |
| **Clientes — Crear / Editar datos** | `POST/PATCH /api/v1/clients/` | Permitido | Permitido (sin cambiar `is_active`) | **`403 Forbidden`** |
| **Clientes — Desactivar / Activar / Eliminar** | `PATCH is_active` / `DELETE /api/v1/clients/{id}/` | **Permitido** | **`403 Forbidden`** | **`403 Forbidden`** |
| **Técnicos asignables — Listar** | `GET /api/v1/technicians/` | Permitido (excluye `RECEPTION`) | Permitido (excluye `RECEPTION`) | **`403 Forbidden`** |
| **Aparecer como técnico reparador** | Selector Taller / Asignaciones | Sí | **No (excluido + `400` en backend)** | Sí |
| **Bitácoras de campo** | `/api/v1/service-logs/*` | Todas (org) | **`403 Forbidden`** | Solo propias |
| **Asignaciones de campo** | `/api/v1/assignments/*` | CRUD completo (org) | **`403 Forbidden`** | Solo lectura / estado de las propias |
| **Gestión de Usuarios y Roles** | `/api/v1/users/*` | CRUD + reset password | **`403 Forbidden`** | **`403 Forbidden`** |
| **Reportes Ejecutivos y PDF/Notify de Bitácoras** | `/api/v1/reports/*` | Permitido | **`403 Forbidden`** | Solo PDF/Notify de bitácoras propias (`403` en `/executive/`) |

> **Bloqueo de edición en estado `DELIVERED` (Frontend):** En `WorkshopOrderDetailPage.tsx`, `canEditOrderContent = canModify && order.status !== 'DELIVERED'` bloquea la edición de ficha, fotos, diagnóstico e ítems cuando la orden ya fue entregada para los tres roles (`ADMIN`, `RECEPTION` y `TECHNICIAN`).

---

## 4. Comportamiento de Navegación y Redirección en Frontend (`RECEPTION`)

1. **Inicio de sesión y acceso a `/`:**
   - Al autenticarse con rol `RECEPTION` en `/login` (o al navegar directamente a `/`), el guard `FieldOpsRoute` en [App.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/App.tsx) y la redirección en [LoginPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/LoginPage.tsx) redirigen automáticamente a **`/workshop`** (`replace`).
2. **Protección de rutas no autorizadas:**
   - Intentar acceder manualmente por URL a `/assignments`, `/new`, `/logs/:id`, `/users` o `/reports` redirige automáticamente a **`/workshop`**.
   - `/workshop`, `/workshop/:id` y `/clients` son accesibles para `RECEPTION`.
3. **Menú lateral (escritorio `lg+`) y barra móvil (`< lg`):**
   - **Escritorio:** muestra únicamente la sección **Mostrador y Taller** con los enlaces **Taller** (`/workshop`) y **Clientes** (`/clients`). Se ocultan Tablero Operativo, Asignaciones, Nueva Bitácora, Usuarios, Reportes Ejecutivos y el panel de Cola Offline de campo. El logotipo enlaza a `/workshop`.
   - **Móvil:** la barra inferior adapta su retícula a 3 columnas (`grid-cols-3`) con **Taller**, **Clientes** y **Salir**, y el menú desplegable de perfil ofrece **Taller**, **Clientes** y **Cerrar sesión**.
4. **Sincronización silenciosa:**
   - `SyncProvider` ejecuta `useSyncQueue(isAuthenticated, { clientsOnly: isReception })`, refrescando únicamente el catálogo de clientes sin disparar llamadas bloqueadas (`403`) a `/api/v1/service-logs/` ni `/api/v1/assignments/`.

---

## 5. Resultados de Validación

### 5.1 Migraciones (`docker compose exec -T backend python manage.py migrate`)

```text
Operations to perform:
  Apply all migrations: admin, auth, contenttypes, logs, sessions, workshop
Running migrations:
  Applying logs.0005_alter_user_role... OK
```

### 5.2 Suite Completa de Tests Backend (`docker compose exec -T backend python manage.py test logs reports workshop -v 2`)

- **Total ejecutados:** `25` pruebas (`logs`: 11, `reports`: 4, `workshop`: 10)
- **Nuevas pruebas añadidas en Fase 7:**
  - `logs.tests.BitacoraAPITests.test_reception_role_permissions_and_technician_exclusion` — **OK**
  - `workshop.tests.WorkshopAPITests.test_reception_role_workshop_permissions_matrix` — **OK**
- **Resultado global:**

```text
Ran 25 tests in 46.540s

OK
```

### 5.3 Build de Producción Frontend (`docker compose build frontend`)

- **Comando ejecutado dentro del contenedor builder:** `npm run build` (`tsc -b && vite build`)
- **Errores de TypeScript / Vite:** `0`
- **Resultado:**

```text
> bitacora-pwa-frontend@1.0.0 build
> tsc -b && vite build

✓ built in 6.05s

PWA v0.21.2
precache  13 entries (1156.58 KiB)
  dist/sw.js
  dist/workbox-e5929aca.js

✔ Image bitacora-pwa-frontend Built                                       20.7s
```
