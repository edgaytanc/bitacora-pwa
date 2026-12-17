# Fase 2 — Frontend del Módulo de Taller Interno (Tablero Kanban y Recepción)

Documentación técnica de la implementación de la interfaz del módulo de **Taller Interno** (`frontend/src/features/workshop/` y `frontend/src/pages/`) respetando al 100% el sistema de diseño **Console** (`design.md`, `tokens.css`, `base.css`, `index.css`) y la regla de **Cero Impacto** sobre páginas y componentes existentes.

---

## 1. Estructura de Carpetas y Archivos Creados / Modificados

### Archivos modificados (únicamente navegación y enrutamiento)

| Archivo | Cambio realizado |
| --- | --- |
| `frontend/src/App.tsx` | Registro de las rutas protegidas `/workshop` (`WorkshopBoardPage`) y `/workshop/:id` (`WorkshopOrderDetailPage`) dentro de `ProtectedRoute > Layout`. |
| `frontend/src/components/Layout.tsx` | Inclusión del título de sección (`Taller Interno` / `Orden de Taller`) y del ítem de navegación **Taller** (`Wrench`) en el sidebar de escritorio (`lg+`), en la barra inferior móvil para técnicos y en el menú móvil de perfil para administradores. |

> **Regla de Cero Impacto verificada:** Ninguna página existente (`DashboardPage`, `AssignmentsPage`, `NewServiceLogPage`, `LogDetailPage`, `ClientsPage`, `UsersPage`, `ExecutiveReportsPage`, `LoginPage`) ni ningún componente reutilizado (`CameraCapture`, `SignaturePad`, `ClientFormModal`, `StatusBadges`) fue modificado.

### Archivos creados

#### Tipos y Cliente HTTP
| Archivo | Propósito |
| --- | --- |
| `frontend/src/types/workshop.ts` | Tipos `WorkshopStatus`, `WorkshopKanbanStatus`, `WorkshopPhotoType`, `WorkshopViewMode`, interfaces `WorkshopOrder`, `WorkshopOrderDetail`, `WorkshopOrderItem`, `WorkshopOrderPhoto`, `WorkshopStatusHistoryEntry`, payloads CRUD/estado y configuración de las 5 columnas Kanban (`WORKSHOP_KANBAN_COLUMNS`). |
| `frontend/src/services/workshopApi.ts` | Cliente HTTP para `/api/workshop/*` reutilizando la instancia `api` de `frontend/src/services/api.ts` (heredando interceptores JWT y renovación automática ante `401`) con resolución dinámica de `WORKSHOP_API_BASE_URL` (`/api/workshop`). Expone CRUD de órdenes, `PATCH /orders/{id}/status/`, gestión de ítems y carga/eliminación multipart de fotografías. |

#### Módulo `frontend/src/features/workshop/`
| Archivo | Propósito |
| --- | --- |
| `frontend/src/features/workshop/utils.ts` | Formateador de moneda en Quetzales (`formatQuetzales` → `Q 0.00`), fechas cortas (`formatWorkshopDate`), código `#A1001` (`formatOrderCode`), validación de permisos en UI (`canModifyWorkshopOrder`), estilos semánticos por estado y conversión `blobToDataUrl` para firmas base64. |
| `frontend/src/features/workshop/useWorkshopBoard.ts` | Hook principal de estado: carga de órdenes (`fetchAllWorkshopOrders`), hidratación de clientes (Dexie + `fetchAllClients`), técnicos (respetando permisos `ADMIN` vs `TECHNICIAN`), filtrado en tiempo real, vista responsiva (`list` en móvil `< 768px`, `kanban` en escritorio), actualización optimista de estados con rollback ante error y manejo del modal de recepción. |
| `frontend/src/features/workshop/WorkshopKpiStrip.tsx` | Franja KPI con clase `.panels` (4 indicadores clicables: **Nuevas**, **En progreso**, **Pendiente confirmación**, **Listas para entrega**) y tipografía tabular `.measured`. |
| `frontend/src/features/workshop/WorkshopFiltersBar.tsx` | Barra de filtros en `.surface-card`: buscador en tiempo real (`#Orden`, cliente, serie, modelo, falla), filtro por técnico (incluyendo `Sin asignar`), toggle **Solo urgentes**, selector segmentado **Kanban / Lista** y chips/acción de limpieza de filtros. |
| `frontend/src/features/workshop/WorkshopKanbanBoard.tsx` | Tablero Kanban de 5 columnas con contador (`Nuevo`, `En progreso`, `Pendiente`, `Entrega`, `Listo`), soporte HTML5 drag-and-drop con resaltado de zona de destino y estado vacío por columna. |
| `frontend/src/features/workshop/WorkshopOrderCard.tsx` | Tarjeta de orden para Kanban: correlativo `#A1001`, badge de urgencia si `is_urgent`, miniatura de `cover_photo` (color real, sin zoom en hover), cliente, modelo, S/N, chips de accesorios (`Cargador`, `Maletín`, `Backup`), selector rápido de estado (dropdown), técnico asignado e importe en Quetzales (`Q`). |
| `frontend/src/features/workshop/WorkshopOrderList.tsx` | Vista alternativa en lista responsiva (`surface-card` + `divide-y divide-rule`) con miniatura, estado rápido, técnico, importe en Quetzales y acceso directo al detalle `/workshop/:id`. |
| `frontend/src/features/workshop/WorkshopSkeleton.tsx` | Esqueletos de carga sin CLS para la franja KPI (`variant="kpis"`) y para el tablero en modo `kanban` o `list` (`variant="board"`). |
| `frontend/src/features/workshop/NewWorkshopOrderModal.tsx` | Modal de recepción montado en portal (`z-modal`): selección de cliente existente + apertura anidada de `ClientFormModal` sin perder progreso, asignación opcional de técnico, datos de equipo (`device_model`, `serial_number`, `device_password`), switches de `Celeridad`, `Cargador`, `Maletín` y `Backup` (con detalle condicional `backup_notes`), falla reportada, estado físico, observaciones, fotos de ingreso (`CameraCapture`) y firma de recepción (`SignaturePad`). |

#### Páginas (`frontend/src/pages/`)
| Archivo | Propósito |
| --- | --- |
| `frontend/src/pages/WorkshopBoardPage.tsx` | Página principal (`/workshop`): Header con botón `+ Nueva Orden` y `Actualizar`, avisos de red/feedback, `WorkshopKpiStrip`, `WorkshopFiltersBar`, estados diferenciados (`WorkshopSkeleton`, error de red, vacío filtrado, vacío inicial), `WorkshopKanbanBoard` / `WorkshopOrderList` y `NewWorkshopOrderModal`. |
| `frontend/src/pages/WorkshopOrderDetailPage.tsx` | Vista de detalle (`/workshop/:id`) conectada a `GET /api/workshop/orders/{id}/` que muestra información completa de recepción, accesorios, fotografías y firma de ingreso (base preparada para ampliación en Fase 3). |

---

## 2. Componentes Existentes Reutilizados (Sin Alterar su Comportamiento Original)

| Componente / Servicio existente | Uso en el módulo de Taller | Estado del archivo original |
| --- | --- | --- |
| `frontend/src/components/Layout.tsx` | Shell de navegación, header, tema dual (`light`/`dark`) y barra móvil. | Solo se añadió el enlace **Taller** y los títulos de ruta `/workshop*`. |
| `frontend/src/components/CameraCapture.tsx` | Captura y compresión automática (`≤ 250 KB`) de fotografías de ingreso dentro de `NewWorkshopOrderModal`. Tras crear la orden, cada foto se sube vía `POST /api/workshop/orders/{id}/photos/` con `photo_type: "INTAKE"`. | **Sin cambios.** |
| `frontend/src/components/SignaturePad.tsx` | Captura táctil de la firma de recepción del cliente vía `SignaturePadHandle.flushSignature()`, convertida a Data URI PNG base64 y enviada en `intake_signature`. | **Sin cambios.** |
| `frontend/src/components/ClientFormModal.tsx` | Creación rápida de cliente desde el botón `+ Nuevo cliente` dentro de `NewWorkshopOrderModal`. Al guardar, agrega el cliente a la lista local (y Dexie) y lo selecciona automáticamente preservando todo el progreso del formulario de recepción. `NewWorkshopOrderModal` cede el manejo de `Escape` y focus-trap mientras `ClientFormModal` está abierto encima. | **Sin cambios.** |
| `frontend/src/services/api.ts` | Reutilización directa de la instancia `api`, `API_BASE_URL`, `fetchAllClients`, `fetchOrganizationTechnicians`, `extractApiError` e `isAbortError`. | **Sin cambios.** |
| `frontend/src/db/indexedDb.ts` | Lectura/caché local de `db.clients` y `mapRemoteClientToLocal` para selección instantánea de clientes. | **Sin cambios.** |
| `frontend/src/context/AuthContext.tsx` y `SyncContext.tsx` | Control de rol (`ADMIN` / `TECHNICIAN`), identidad del usuario y detección de conectividad (`isOnline`). | **Sin cambios.** |

---

## 3. Flujo de Estados Kanban, Drag-and-Drop, Vista Móvil y Manejo de Errores

### Mapeo de columnas y flujo de estados

```mermaid
flowchart LR
    NEW["Nuevo (NEW)"] --> IN_PROGRESS["En progreso (IN_PROGRESS)"]
    IN_PROGRESS --> PENDING_APPROVAL["Pendiente (PENDING_APPROVAL)"]
    PENDING_APPROVAL --> READY_FOR_DELIVERY["Entrega (READY_FOR_DELIVERY)"]
    IN_PROGRESS --> READY_FOR_DELIVERY
    READY_FOR_DELIVERY --> DELIVERED["Listo (DELIVERED)"]
```

| Columna Kanban | Estado backend (`WorkshopStatus`) | KPI asociado |
| --- | --- | --- |
| **Nuevo** | `NEW` | Nuevas |
| **En progreso** | `IN_PROGRESS` | En progreso |
| **Pendiente** | `PENDING_APPROVAL` | Pendiente confirmación |
| **Entrega** | `READY_FOR_DELIVERY` | Listas para entrega |
| **Listo** | `DELIVERED` | Subcontador en *Listas para entrega* |

*(El estado `CANCELLED` se mantiene tipado y soportado en etiquetas/listados cuando exista alguna orden cancelada.)*

### Funcionamiento del Drag-and-Drop y Selector Rápido
- **HTML5 Drag-and-Drop nativo (cero dependencias adicionales):**
  - Las tarjetas con permiso de edición (`canModifyWorkshopOrder`) y conectividad activa habilitan `draggable`, exportan `order.id` en `dataTransfer` (`text/plain`) y muestran feedback visual sutil (`opacity-50 border-dashed border-accent`).
  - Cada columna intercepta `onDragOver` (resaltando el contenedor con `border-accent bg-accent-soft/25`), limpia el estado en `onDragLeave` (validando `contains(relatedTarget)` para evitar parpadeos) y ejecuta `onChangeOrderStatus(orderId, columnStatus)` en `onDrop`.
- **Selector rápido de estado (dropdown):**
  - Presente en cada tarjeta Kanban y en cada fila de la vista Lista, ideal para dispositivos táctiles, teclado y accesibilidad. Detiene propagación de eventos de arrastre y bloquea interacciones concurrentes mientras la orden está actualizando.
- **Comportamiento responsivo móvil:**
  - Al iniciar en viewports `< 768px`, `useWorkshopBoard` selecciona automáticamente la vista **Lista** (`viewMode = 'list'`), manteniendo el alternador **Kanban / Lista** siempre accesible en `WorkshopFiltersBar` (y scroll horizontal suave si el usuario cambia a Kanban en móvil).
  - Todos los controles respetan alturas táctiles `≥ 44px` y tipografía `16px` en inputs móviles (`index.css`).

### Actualización Optimista, Permisos y Manejo de Errores
1. **Validación previa en cliente:** Verifica conectividad (`isOnline`), evita peticiones duplicadas si la orden ya tiene una mutación en curso (`updatingOrderIds`) y refleja la matriz de permisos de `IsWorkshopOrderAuthorized` (`ADMIN`, orden sin asignar, asignada al usuario o creada por él).
2. **Actualización optimista:** Antes de recibir respuesta del servidor, mueve inmediatamente la tarjeta a la columna destino y actualiza los contadores KPI.
3. **Confirmación o Rollback:**
   - Si `PATCH /api/workshop/orders/{id}/status/` responde `200 OK`, fusiona la orden actualizada del servidor y muestra confirmación inline (`role="status"`).
   - Si falla (`400`, `403`, `500` o caída de red), **revierte automáticamente** la orden a su snapshot previo exacto (`previousSnapshot`) y muestra una alerta descriptiva (`role="alert"`) extraída con `extractApiError`.
4. **Recepción con fotografías:** Si `POST /api/workshop/orders/` crea la orden correctamente pero alguna fotografía `INTAKE` falla al subir en `POST /api/workshop/orders/{id}/photos/`, la orden se conserva en el tablero y se informa al usuario con un aviso no bloqueante (`type: 'info'`).

---

## 4. Resultado de la Compilación (`tsc -b` y `vite build`)

La verificación se ejecutó mediante el stage de compilación del proyecto (`docker compose build frontend`, que ejecuta `npm run build` → `tsc -b && vite build` en Node 20):

```text
> bitacora-pwa-frontend@1.0.0 build
> tsc -b && vite build

vite v6.4.6 building for production...
✓ built in 5.29s

PWA v0.21.2
precache  13 entries (1069.71 KiB)
  dist/sw.js
  dist/workbox-e5929aca.js

✔ Image bitacora-pwa-frontend Built (16.7s)
```

- **Errores de TypeScript (`tsc -b`):** `0`
- **Errores de empaquetado (`vite build` + PWA):** `0`
- **Código de salida:** `0`
