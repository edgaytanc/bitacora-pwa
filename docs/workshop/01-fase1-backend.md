# Fase 1 — Módulo de Taller Interno (Backend)

Documentación técnica de la implementación del módulo aislado de **Taller Interno de Reparación** (`backend/workshop/`) para TRAZIX, cumpliendo la regla de **Cero Impacto** sobre `backend/logs/` y `backend/reports/`.

---

## 1. Resumen de Archivos Creados y Modificados

### Archivos modificados (solo registro de app y rutas)

| Archivo | Cambio realizado |
| --- | --- |
| `backend/core/settings.py` | Registro de `"workshop"` en `INSTALLED_APPS`. |
| `backend/core/urls.py` | Inclusión de `path("api/workshop/", include("workshop.urls"))`. |

> **Regla de Cero Impacto verificada:** Ningún archivo de `backend/logs/` ni `backend/reports/` fue creado, modificado ni alterado.

### Archivos creados (`backend/workshop/`)

| Archivo | Propósito |
| --- | --- |
| `backend/workshop/__init__.py` | Inicialización del paquete Django `workshop`. |
| `backend/workshop/apps.py` | Configuración `WorkshopConfig` (`Taller Interno de Reparación`). |
| `backend/workshop/models.py` | Modelos `WorkshopOrder`, `WorkshopOrderItem`, `WorkshopOrderPhoto`, `WorkshopStatusHistory`, lógica de correlativo automático (`A1001`…), código de barras (`TRX-A1001`…) y recálculo automático de `total_amount`. |
| `backend/workshop/permissions.py` | Permisos `IsWorkshopOrderAuthorized` con aislamiento multi-tenant y diferenciación `ADMIN` / `TECHNICIAN` (reutilizando `HasOrganization` e `is_org_admin` de `logs.permissions`). |
| `backend/workshop/serializers.py` | Serializers de listado Kanban (`cover_photo`), detalle completo, cambio de estado, ítems, fotografías y campo `WorkshopBase64OrImageField` (multipart y Data URI base64). |
| `backend/workshop/views.py` | `WorkshopOrderViewSet`, `WorkshopOrderItemViewSet` y `WorkshopOrderPhotoViewSet` con filtros, búsqueda, paginación y transacciones atómicas. |
| `backend/workshop/urls.py` | Enrutamiento bajo `/api/workshop/` para órdenes, estado, ítems y fotografías. |
| `backend/workshop/admin.py` | Registro en Django Admin con inlines de ítems, fotografías e historial de estados. |
| `backend/workshop/migrations/__init__.py` | Paquete de migraciones de la app `workshop`. |
| `backend/workshop/migrations/0001_initial.py` | Migración inicial con las 4 tablas y 4 índices compuestos multi-tenant. |
| `backend/workshop/tests.py` | Suite de pruebas unitarias y de API (creación, correlativo, historial de estados, recálculo de `total_amount`, `cover_photo`, filtros/búsqueda, permisos y aislamiento multi-tenant). |

---

## 2. Modelo de Datos y Relaciones con `logs`

### Diagrama Entidad-Relación

```mermaid
erDiagram
    LOGS_ORGANIZATION ||--o{ WORKSHOP_ORDER : "aisla tenant"
    LOGS_CLIENT ||--o{ WORKSHOP_ORDER : "propietario del equipo"
    LOGS_USER ||--o{ WORKSHOP_ORDER : "assigned_technician (nullable)"
    LOGS_USER ||--o{ WORKSHOP_ORDER : "created_by (nullable)"
    LOGS_USER ||--o{ WORKSHOP_STATUS_HISTORY : "changed_by (nullable)"
    WORKSHOP_ORDER ||--o{ WORKSHOP_ORDER_ITEM : "contiene ítems"
    WORKSHOP_ORDER ||--o{ WORKSHOP_ORDER_PHOTO : "adjunta fotos"
    WORKSHOP_ORDER ||--o{ WORKSHOP_STATUS_HISTORY : "audita cambios"

    LOGS_ORGANIZATION {
        uuid id PK
        varchar name
    }

    LOGS_CLIENT {
        uuid id PK
        uuid organization_id FK
        varchar name
        boolean is_active
    }

    LOGS_USER {
        uuid id PK
        uuid organization_id FK
        varchar username
        varchar role "ADMIN | TECHNICIAN"
    }

    WORKSHOP_ORDER {
        uuid id PK
        uuid organization_id FK "logs.Organization (CASCADE)"
        int sequence_number UK "Secuencia interna >= 1001"
        varchar order_number UK "Correlativo A1001, A1002..."
        uuid client_id FK "logs.Client (PROTECT)"
        uuid assigned_technician_id FK "logs.User (SET_NULL, null)"
        varchar status "NEW|IN_PROGRESS|PENDING_APPROVAL|READY_FOR_DELIVERY|DELIVERED|CANCELLED"
        boolean is_urgent "Celeridad (default False)"
        varchar device_model
        varchar serial_number
        varchar device_password
        boolean has_charger
        boolean has_bag
        boolean requires_backup
        text backup_notes
        text reported_fault
        text physical_condition
        text general_notes
        image intake_signature
        image delivery_signature
        varchar delivered_to_name
        datetime delivered_at
        varchar barcode_value UK "Autogenerado TRX-A1001"
        decimal total_amount "Recalculado automáticamente"
        uuid created_by_id FK "logs.User (SET_NULL, null)"
        datetime created_at
        datetime updated_at
    }

    WORKSHOP_ORDER_ITEM {
        uuid id PK
        uuid order_id FK "WorkshopOrder (CASCADE)"
        varchar description
        decimal quantity "Min 0.01"
        decimal unit_price "Min 0.00"
        decimal subtotal "quantity * unit_price"
        datetime created_at
        datetime updated_at
    }

    WORKSHOP_ORDER_PHOTO {
        uuid id PK
        uuid order_id FK "WorkshopOrder (CASCADE)"
        image image
        varchar photo_type "INTAKE | DIAGNOSIS | DELIVERY"
        varchar caption
        datetime uploaded_at
    }

    WORKSHOP_STATUS_HISTORY {
        uuid id PK
        uuid order_id FK "WorkshopOrder (CASCADE)"
        varchar from_status
        varchar to_status
        uuid changed_by_id FK "logs.User (SET_NULL, null)"
        text notes
        datetime changed_at
    }
```

### Detalle de Modelos y Reglas de Negocio (`backend/workshop/models.py`)

1. **`WorkshopOrder`**
   - **Relaciones con `logs`**:
     - `organization` → `ForeignKey(logs.Organization, on_delete=CASCADE)` (se infiere automáticamente de `client.organization` si no se envía explícitamente al guardar por ORM).
     - `client` → `ForeignKey(logs.Client, on_delete=PROTECT)`.
     - `assigned_technician` → `ForeignKey(settings.AUTH_USER_MODEL, on_delete=SET_NULL, null=True, blank=True)`.
     - `created_by` → `ForeignKey(settings.AUTH_USER_MODEL, on_delete=SET_NULL, null=True, blank=True)`.
   - **Correlativo y código de barras**:
     - Al crear una orden dentro de una transacción atómica (`select_for_update()` sobre `Organization` + reintento ante `IntegrityError`), asigna `sequence_number` secuencial a partir de `1001`, genera `order_number = f"A{sequence_number}"` (`A1001`, `A1002`, …) y `barcode_value = f"TRX-{order_number}"` (`TRX-A1001`, …).
   - **Estados (`WorkshopOrder.Status`)**: `NEW` (default), `IN_PROGRESS`, `PENDING_APPROVAL`, `READY_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`.
   - **Firmas**: `intake_signature` y `delivery_signature` usan `ImageField` (igual que `logs.ServiceLog.signature_image`), almacenando en `orgs/<org_id>/workshop/<order_id>/signatures/` y aceptando tanto carga multipart como Data URI base64 en el API.
   - **Índices compuestos**:
     - `workshop_ord_org_status_idx` (`organization`, `status`)
     - `workshop_ord_org_tech_idx` (`organization`, `assigned_technician`)
     - `workshop_ord_org_urgent_idx` (`organization`, `is_urgent`)
     - `workshop_ord_org_created_idx` (`organization`, `-created_at`)

2. **`WorkshopOrderItem`**
   - Calcula `subtotal = (quantity * unit_price)` redondeado a 2 decimales (`ROUND_HALF_UP`) en cada `save()`.
   - Dispara `order.recalculate_total(save=True)` en `save()` y mediante señal `post_delete` (`_recalculate_order_total_on_item_delete`) para mantener `WorkshopOrder.total_amount` siempre sincronizado.

3. **`WorkshopOrderPhoto`**
   - Almacena imágenes en `orgs/<org_id>/workshop/<order_id>/photos/<photo_id>.<ext>`.
   - Tipos (`PhotoType`): `INTAKE`, `DIAGNOSIS`, `DELIVERY`.
   - Ordenado por `uploaded_at` ascendente para garantizar que `cover_photo` devuelva de forma determinística la primera foto `INTAKE`.

4. **`WorkshopStatusHistory`**
   - Registra cada cambio de estado (`from_status` → `to_status`), el usuario `changed_by`, `notes` y marca temporal `changed_at` (ordenado de más reciente a más antiguo).

---

## 3. Referencia de Endpoints REST (`/api/workshop/*`)

Todos los endpoints requieren autenticación **JWT Bearer** (`IsAuthenticated`), organización asignada (`HasOrganization`) y cumplen aislamiento multi-tenant estricto.

### Matriz de Permisos (`IsWorkshopOrderAuthorized`)

| Acción | `ADMIN` (misma org) | `TECHNICIAN` (misma org) | Otra organización |
| --- | :---: | :---: | :---: |
| Listar / ver órdenes (`GET`) | Permitido | Permitido (soporte Kanban) | `404` / lista vacía |
| Crear orden (`POST /orders/`) | Permitido | Permitido | `400` si referencia cliente/técnico ajeno |
| Editar orden / cambiar estado / gestionar ítems y fotos | Permitido | Permitido solo si la orden está asignada a él, sin asignar o creada por él (`403` si está asignada a otro técnico) | `404` |
| Eliminar orden (`DELETE /orders/{id}/`) | Permitido (`204`) | Denegado (`403`) | `404` |

### Listado de Endpoints

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/workshop/orders/` | Lista paginada de órdenes de la organización (incluye `cover_photo`, conteos y datos denormalizados para Kanban). |
| `POST` | `/api/workshop/orders/` | Crea una nueva orden de taller con `order_number` y `barcode_value` automáticos. |
| `GET` | `/api/workshop/orders/{id}/` | Detalle completo de la orden con `items`, `photos`, `status_history` y `cover_photo`. |
| `PATCH` / `PUT` | `/api/workshop/orders/{id}/` | Actualiza datos de la orden (si cambia `status`, también registra historial). |
| `DELETE` | `/api/workshop/orders/{id}/` | Elimina la orden de taller (exclusivo `ADMIN`). |
| `PATCH` | `/api/workshop/orders/{id}/status/` | Cambia el estado de la orden y crea registro en `WorkshopStatusHistory`. |
| `GET` / `POST` | `/api/workshop/orders/{id}/items/` | Lista o agrega un ítem a la orden (recalcula `total_amount`). |
| `PATCH` / `DELETE` | `/api/workshop/orders/{id}/items/` | Edita o elimina un ítem recibiendo `id` (o `item_id`) en body/query (recalcula `total_amount`). |
| `GET` / `PATCH` / `PUT` / `DELETE` | `/api/workshop/orders/{id}/items/{item_id}/` | Consulta, edita o elimina un ítem específico por UUID (recalcula `total_amount`). |
| `GET` / `POST` / `DELETE` | `/api/workshop/orders/{id}/photos/` | Lista, sube (multipart o base64) o elimina (por `id`/`photo_id` en body/query) fotografías de la orden. |
| `GET` / `DELETE` | `/api/workshop/orders/{id}/photos/{photo_id}/` | Consulta o elimina una fotografía específica por UUID. |

### Parámetros de Filtro, Búsqueda y Ordenamiento (`GET /api/workshop/orders/`)

| Parámetro | Tipo / Valores | Descripción |
| --- | --- | --- |
| `status` | `NEW`, `IN_PROGRESS`, `PENDING_APPROVAL`, `READY_FOR_DELIVERY`, `DELIVERED`, `CANCELLED` (acepta múltiples separados por coma) | Filtra por uno o varios estados. |
| `assigned_technician` | `<uuid>` o `unassigned` / `null` / `none` | Filtra por técnico asignado o por órdenes sin asignar. |
| `is_urgent` | `true`/`1`/`yes` o `false`/`0`/`no` | Filtra órdenes marcadas con **Celeridad**. |
| `search` | texto libre | Busca en `order_number`, `client__name`, `device_model` y `serial_number`. |
| `ordering` | `created_at`, `updated_at`, `order_number`, `status`, `is_urgent`, `total_amount` (prefijo `-` para descendente) | Ordena resultados. |

### Ejemplos de Payloads y Respuestas

#### 1. Crear orden (`POST /api/workshop/orders/`)

```json
{
  "client": "1638fa9d-ebca-43da-a8c4-8b186f3047b8",
  "assigned_technician": "9a1c3f10-4b21-4c7d-9e88-1234567890ab",
  "is_urgent": true,
  "device_model": "Dell Latitude 5430",
  "serial_number": "SN-DELL-99881",
  "device_password": "1234",
  "has_charger": true,
  "has_bag": false,
  "requires_backup": true,
  "backup_notes": "Respaldar carpeta Documentos y Escritorio",
  "reported_fault": "No enciende al presionar botón de poder.",
  "physical_condition": "Rayones leves en tapa superior.",
  "general_notes": "Solicita cotización antes de reemplazar placa madre.",
  "intake_signature": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."
}
```

**Respuesta (`201 Created`):**

```json
{
  "id": "c48b2d5a-6f2a-43b9-9f7e-2e3b4c5d6e7f",
  "organization": "73b30fc2-f19f-47f7-a96b-c0cf51d65f15",
  "order_number": "A1001",
  "barcode_value": "TRX-A1001",
  "client": "1638fa9d-ebca-43da-a8c4-8b186f3047b8",
  "client_name": "Corporativo Norte S.A.",
  "assigned_technician": "9a1c3f10-4b21-4c7d-9e88-1234567890ab",
  "assigned_technician_name": "Carlos Tecnico",
  "status": "NEW",
  "status_display": "Nuevo",
  "is_urgent": true,
  "device_model": "Dell Latitude 5430",
  "serial_number": "SN-DELL-99881",
  "total_amount": "0.00",
  "cover_photo": null,
  "items": [],
  "photos": [],
  "status_history": []
}
```

#### 2. Cambiar estado (`PATCH /api/workshop/orders/{id}/status/`)

```json
{
  "status": "DELIVERED",
  "notes": "Equipo reparado y probado frente al cliente.",
  "delivered_to_name": "Ana Gómez",
  "delivery_signature": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA..."
}
```

#### 3. Agregar ítem (`POST /api/workshop/orders/{id}/items/`)

```json
{
  "description": "Memoria RAM 16GB DDR4",
  "quantity": "2.00",
  "unit_price": "450.50"
}
```

**Respuesta (`201 Created`):** incluye `"subtotal": "901.00"` y actualiza automáticamente `WorkshopOrder.total_amount`.

#### 4. Subir fotografía (`POST /api/workshop/orders/{id}/photos/`)

Acepta `multipart/form-data` (`image`, `photo_type`, `caption`) o JSON con Data URI base64:

```json
{
  "image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
  "photo_type": "INTAKE",
  "caption": "Vista frontal al ingresar a taller"
}
```

---

## 4. Resultado de Migraciones y Suite de Pruebas

### Migraciones

- **Generación exclusiva de `workshop`:**
  ```text
  docker compose exec -T backend python manage.py makemigrations workshop
  Migrations for 'workshop':
    workshop/migrations/0001_initial.py
      + Create model WorkshopOrder
      + Create model WorkshopOrderItem
      + Create model WorkshopOrderPhoto
      + Create model WorkshopStatusHistory
      + Create index workshop_ord_org_status_idx on field(s) organization, status of model workshoporder
      + Create index workshop_ord_org_tech_idx on field(s) organization, assigned_technician of model workshoporder
      + Create index workshop_ord_org_urgent_idx on field(s) organization, is_urgent of model workshoporder
      + Create index workshop_ord_org_created_idx on field(s) organization, -created_at of model workshoporder
  ```
- **Verificación de cero cambios pendientes en otras apps:**
  ```text
  docker compose exec -T backend python manage.py makemigrations --check --dry-run
  No changes detected
  ```
- **Aplicación en base de datos:**
  ```text
  docker compose exec -T backend python manage.py migrate workshop
  Applying workshop.0001_initial... OK
  ```

### Ejecución de la Suite Completa de Tests (`logs`, `reports` y `workshop`)

Comando ejecutado:

```bash
docker compose exec -T backend python manage.py test logs reports workshop -v 2
```

Resultado: **20 tests ejecutados en 26.897s — `OK` (0 fallos, 0 errores, 0 regresiones).**

| App | Tests ejecutados | Estado | Cobertura verificada |
| --- | :---: | :---: | --- |
| `logs` | 10 | OK | Auth JWT, gestión de usuarios, clientes, bitácoras idempotentes, fotos/firmas, asignaciones, aislamiento multi-tenant, seed demo y headers de reverse proxy. |
| `reports` | 4 | OK | Reporte ejecutivo y exportaciones, permisos PDF, generación PDF y pipeline de notificación/webhook. |
| `workshop` | 6 | OK | Creación + correlativo (`A1001`–`A1003`) + código de barras (`TRX-A1001`–`TRX-A1003`), cambio de estado con `WorkshopStatusHistory` y entrega, CRUD de ítems con recálculo de `total_amount`, fotos y `cover_photo` en listado Kanban, filtros (`status`, `assigned_technician`, `is_urgent`) + búsqueda (`order_number`, `client__name`, `device_model`, `serial_number`), y matriz de permisos + aislamiento multi-tenant. |
