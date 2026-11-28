# 03 — Modelo de Datos y Referencia de API REST

Este documento detalla el esquema relacional en PostgreSQL (`backend/logs/models.py`), el esquema local en IndexedDB (`frontend/src/db/indexedDb.ts`) y todos los endpoints REST expuestos por el backend (`backend/core/urls.py`, `backend/logs/urls.py`, `backend/reports/urls.py`).

---

## 1. Modelo de Datos Relacional (PostgreSQL)

```mermaid
erDiagram
    ORGANIZATION ||--o{ USER : "tiene"
    ORGANIZATION ||--o{ CLIENT : "gestiona"
    ORGANIZATION ||--o{ SERVICE_LOG : "registra"
    CLIENT ||--o{ SERVICE_LOG : "recibe"
    USER ||--o{ SERVICE_LOG : "atiende (technician)"
    SERVICE_LOG ||--o{ SERVICE_PHOTO : "adjunta (máx. 3)"

    ORGANIZATION {
        uuid id PK
        varchar name
        varchar tax_id
        varchar phone
        email email
        text address
        image logo
        url webhook_url
        datetime created_at
    }

    USER {
        uuid id PK
        uuid organization_id FK
        varchar username
        varchar email
        varchar first_name
        varchar last_name
        varchar role "ADMIN | TECHNICIAN"
        boolean is_staff
        boolean is_superuser
    }

    CLIENT {
        uuid id PK
        uuid organization_id FK
        varchar name
        varchar contact_name
        email contact_email
        varchar phone
        text address
        datetime created_at
    }

    SERVICE_LOG {
        uuid id PK "Editable (UUID cliente)"
        int correlative "Único por organization"
        uuid organization_id FK
        uuid client_id FK
        uuid technician_id FK
        varchar service_type "PREVENTIVE|CORRECTIVE|INSTALLATION|SURVEY"
        json equipment_info
        json checklist
        text findings
        text work_done
        varchar status "DRAFT|SYNCED|SIGNED|CLOSED"
        datetime started_at
        datetime finished_at
        datetime synced_at
        image signature_image
        varchar signed_by_name
    }

    SERVICE_PHOTO {
        uuid id PK "Editable (UUID cliente)"
        uuid service_log_id FK
        image image
        varchar tag "BEFORE|AFTER|EVIDENCE"
        varchar caption
        datetime created_at
    }
```

### 1.1. Detalle de Modelos y Reglas de Negocio

#### `Organization`
Entidad raíz de aislamiento multi-tenant.
- **`id`**: `UUIDField` (PK, `editable=False`).
- **`name`**: `CharField(200)` — Obligatorio.
- **`tax_id`**, **`phone`**, **`email`**, **`address`**: Metadatos fiscales y de contacto opcionales (se muestran en el encabezado del Acta PDF).
- **`logo`**: `ImageField` (`orgs/{id}/logos/{uuid}{ext}`), opcional.
- **`webhook_url`**: `URLField`, opcional. Si está definido, Celery envía un `POST` JSON al cerrar/firmar una bitácora.
- **`created_at`**: `DateTimeField(auto_now_add=True)`.

#### `User` (hereda de `AbstractUser`, `AUTH_USER_MODEL = "logs.User"`)
- **`id`**: `UUIDField` (PK, `editable=False`).
- **`organization`**: `ForeignKey(Organization, on_delete=CASCADE, null=True, blank=True)`.
- **`role`**: `CharField(20)` — Opciones: `ADMIN` (*Administrador*) o `TECHNICIAN` (*Técnico*, valor por defecto).
- Incluye los campos estándar de Django (`username`, `password`, `email`, `first_name`, `last_name`, `is_staff`, `is_superuser`, `is_active`, `last_login`).

#### `Client`
- **`id`**: `UUIDField` (PK, `editable=False`).
- **`organization`**: `ForeignKey(Organization, on_delete=CASCADE)`.
- **`name`**: `CharField(200)` — Razón social o nombre comercial.
- **`contact_name`** (`CharField(150)`), **`contact_email`** (`EmailField`), **`phone`** (`CharField(50)`), **`address`** (`TextField`) — Opcionales. Si `contact_email` está informado, recibe automáticamente el Acta PDF al cerrarse/firmarse una bitácora.
- **Índices:** `(organization, name)`.

#### `ServiceLog`
- **`id`**: `UUIDField(primary_key=True, default=uuid.uuid4, editable=True)` — Permite recibir UUIDs generados offline por la PWA.
- **`correlative`**: `PositiveIntegerField(editable=False)` — Folio secuencial asignado automáticamente por organización de forma atómica (`select_for_update` sobre `Organization`). Restricción única: `UniqueConstraint(fields=["organization", "correlative"])`.
- **`organization`**: `ForeignKey(Organization, on_delete=CASCADE)`.
- **`client`**: `ForeignKey(Client, on_delete=PROTECT)` — Validado contra la organización del usuario.
- **`technician`**: `ForeignKey(User, on_delete=PROTECT)` — Asignado automáticamente al usuario autenticado al crear.
- **`service_type`**: `PREVENTIVE` (*Preventivo*), `CORRECTIVE` (*Correctivo*, default), `INSTALLATION` (*Instalación*), `SURVEY` (*Levantamiento / Inspección*).
- **`equipment_info`**: `JSONField(default=dict)` — Objeto libre (la UI y el PDF soportan claves como `brand`, `model`, `serial`, `location`, `asset_tag` y cualquier clave adicional).
- **`checklist`**: `JSONField(default=list)` — Lista de objetos JSON; cada ítem debe contener al menos la clave `"label"` (ej. `{"label": "...", "checked": true}`).
- **`findings`**: `TextField` — Diagnóstico / hallazgos (obligatorio).
- **`work_done`**: `TextField(blank=True)` — Trabajo realizado.
- **`status`**: `DRAFT` (*Borrador*), `SYNCED` (*Sincronizado*, default), `SIGNED` (*Firmado*), `CLOSED` (*Cerrado*).
- **`started_at`**: `DateTimeField` (obligatorio).
- **`finished_at`**: `DateTimeField(null=True, blank=True)` — Se rellena automáticamente con `timezone.now()` al subir firma si era `null`.
- **`synced_at`**: `DateTimeField(auto_now_add=True)`.
- **`signature_image`**: `ImageField` (`orgs/{org_id}/logs/{log_id}/signatures/{uuid}{ext}`).
- **`signed_by_name`**: `CharField(150, blank=True)`.
- **Índices:** `(organization, -started_at)`, `(organization, status)`, `(organization, client)`.

#### `ServicePhoto`
- **`id`**: `UUIDField(primary_key=True, default=uuid.uuid4, editable=True)` — Acepta UUID del cliente para carga idempotente.
- **`service_log`**: `ForeignKey(ServiceLog, on_delete=CASCADE, related_name="photos")`.
- **`image`**: `ImageField` (`orgs/{org_id}/logs/{log_id}/photos/{id}{ext}`).
- **`tag`**: `BEFORE` (*Antes*), `AFTER` (*Después*), `EVIDENCE` (*Evidencia*, default).
- **`caption`**: `CharField(255, blank=True)`.
- **`created_at`**: `DateTimeField(auto_now_add=True)`.
- **Regla de negocio:** Máximo **3 fotografías** por `ServiceLog` (`MAX_PHOTOS_PER_LOG = 3`).

---

## 2. Esquema Local en IndexedDB (Frontend / Dexie.js)

Base de datos: **`bitacora_pwa_db`** (versión `1`), definida en `frontend/src/db/indexedDb.ts`.

| Tabla (`EntityTable`) | Índices Dexie | Contenido Principal |
| :--- | :--- | :--- |
| `clients` | `id, name, updatedAt` | Caché local del catálogo de clientes de la organización (`LocalClient`) para selección offline. |
| `serviceLogs` | `id, syncStatus, updatedAt, clientId, startedAt` | Bitácoras locales y remotas (`LocalServiceLog`), incluyendo `signatureBlob?: Blob`, `signatureUploaded`, `remotePhotos`, `syncStatus` y `syncError`. |
| `servicePhotos` | `id, serviceLogId, tag, uploaded, createdAt` | Fotografías capturadas en campo almacenadas como `Blob` binario comprimido (`LocalServicePhoto`), con bandera `uploaded` y `remoteUrl`. |

### Estados de Sincronización (`SyncStatus`)

| Estado | Significado | Transición |
| :--- | :--- | :--- |
| `PENDING` | Bitácora creada/modificada localmente en espera de subirse al servidor. | Pasa a `SYNCING` cuando `useSyncQueue` la toma de la cola. |
| `SYNCING` | Subida en curso (metadata -> fotos -> firma). | Pasa a `SYNCED` si tiene éxito o a `ERROR` si falla la petición. |
| `SYNCED` | Sincronizada completamente con PostgreSQL y con `correlative` asignado. | Estado terminal de sincronización (los pulls remotos no sobrescriben registros en otro estado). |
| `ERROR` | Ocurrió un error al sincronizar (se almacena el detalle en `syncError`). | Se reintenta automáticamente en el siguiente ciclo de `syncNow()` o manualmente con `syncSingleLog()`. |

---

## 3. Referencia de Endpoints REST

Todas las rutas bajo `/api/v1/` (excepto `login`, `refresh` y `health`) requieren cabecera:
`Authorization: Bearer <access_token>` y pertenecer a una `Organization` (`HasOrganization`).

La paginación estándar de DRF devuelve `{ "count": N, "next": "...", "previous": "...", "results": [...] }` con `PAGE_SIZE = 25`.

### 3.1. Salud y Autenticación

| Método | Endpoint | Auth | Descripción | Payload / Respuesta Esperada |
| :---: | :--- | :---: | :--- | :--- |
| `GET` | `/api/health/` | Pública | Healthcheck básico de Django. | Respuesta `200`: `{"status": "ok"}` |
| `POST` | `/api/v1/auth/login/` | Pública | Obtiene par de tokens JWT y perfil del usuario con su organización. | Body: `{"username": "...", "password": "..."}`<br>Respuesta `200`: `{"access": "...", "refresh": "...", "user": {...}}` |
| `POST` | `/api/v1/auth/refresh/` | Pública | Rota y renueva el `access` token usando el `refresh` token. | Body: `{"refresh": "..."}`<br>Respuesta `200`: `{"access": "...", "refresh": "..."}` |
| `GET` | `/api/v1/auth/me/` | JWT | Devuelve el perfil del usuario autenticado y su `organization`. | Respuesta `200`: objeto `UserMeSerializer` |

### 3.2. Clientes (`/api/v1/clients/`)

Soporta búsqueda (`?search=`) en `name`, `contact_name`, `contact_email`, `phone` y ordenamiento (`?ordering=`) por `name`, `created_at`.

| Método | Endpoint | Auth | Descripción | Payload Esperado |
| :---: | :--- | :---: | :--- | :--- |
| `GET` | `/api/v1/clients/` | JWT + Org | Lista paginada de clientes de la organización. | Query params opcionales: `page`, `search`, `ordering` |
| `POST` | `/api/v1/clients/` | JWT + Org | Crea un cliente dentro de la organización del usuario. | `{"name": "...", "contact_name": "...", "contact_email": "...", "phone": "...", "address": "..."}` |
| `GET` | `/api/v1/clients/{id}/` | JWT + Org | Detalle de un cliente. | — |
| `PUT` / `PATCH` | `/api/v1/clients/{id}/` | JWT + Org | Actualiza un cliente existente. | Campos de `ClientSerializer` |
| `DELETE` | `/api/v1/clients/{id}/` | JWT + Org | Elimina un cliente (protegido si tiene bitácoras asociadas). | — |

### 3.3. Bitácoras de Servicio (`/api/v1/service-logs/`)

Soporta filtros exactos (`?status=`, `?client=`, `?service_type=`), búsqueda (`?search=` en `findings`, `work_done`, `signed_by_name`, `client__name`) y ordenamiento (`?ordering=` por `started_at`, `correlative`, `synced_at`, `status`).

| Método | Endpoint | Auth | Descripción | Payload / Comportamiento |
| :---: | :--- | :---: | :--- | :--- |
| `GET` | `/api/v1/service-logs/` | JWT + Org | Lista paginada de bitácoras de la organización (incluye `photos` anidadas). | Query params: `page`, `status`, `client`, `service_type`, `search`, `ordering` |
| `POST` | `/api/v1/service-logs/` | JWT + Org | **Creación idempotente por UUID:** crea (`201`) o actualiza (`200`) si el `id` ya existe en la misma org (`409` si pertenece a otra org). | JSON con `id` (UUID opcional), `client`, `service_type`, `equipment_info`, `checklist`, `findings`, `work_done`, `status`, `started_at`, `finished_at`, `signed_by_name`. |
| `GET` | `/api/v1/service-logs/{id}/` | JWT + Org | Detalle completo de una bitácora. | — |
| `PUT` | `/api/v1/service-logs/{id}/` | JWT + Org | **Upsert idempotente (usado por la PWA):** si `{id}` no existe, lo crea (`201`); si existe, lo actualiza (`200`). Si `status` cambia a `CLOSED`, encola `process_closed_service_log`. | Mismo payload JSON de `UpsertServiceLogPayload`. |
| `PATCH` | `/api/v1/service-logs/{id}/` | JWT + Org | Actualización parcial. Si `status` cambia a `CLOSED`, encola `process_closed_service_log`. | Subconjunto de campos de `ServiceLogSerializer`. |
| `DELETE` | `/api/v1/service-logs/{id}/` | JWT + Org | Elimina una bitácora y sus fotos en cascada. | — |

### 3.4. Evidencia Fotográfica, Firma Táctil y Reportes PDF

| Método | Endpoint | Auth | Content-Type | Descripción y Payload |
| :---: | :--- | :---: | :--- | :--- |
| `POST` | `/api/v1/service-logs/{id}/upload-photo/` | JWT + Org | `multipart/form-data` | Sube una foto (máx. 3 por bitácora, idempotente por `id`). Campos: `id` (UUID opcional), `image` (archivo), `tag` (`BEFORE`\|`AFTER`\|`EVIDENCE`), `caption` (opcional). Devuelve `201` o `200` (`409` si UUID en otra bitácora, `400` si excede 3 fotos). |
| `POST` | `/api/v1/service-logs/{id}/upload-signature/` | JWT + Org | `multipart/form-data` o `application/json` | Recibe `signature_image` (archivo PNG/JPG o Data URI `data:image/png;base64,...`) y `signed_by_name` (obligatorio). Cambia `status` a `SIGNED` (si no estaba `CLOSED`), fija `finished_at` si era `null` y encola `process_closed_service_log`. Devuelve `200` con la bitácora actualizada. |
| `GET` | `/api/v1/service-logs/{id}/pdf/` | JWT + Org | — | Genera y devuelve el Acta PDF (`application/pdf`, `bitacora_XXXX.pdf`). Por defecto `inline`; usar `?download=1` (o `true`/`yes`) para `Content-Disposition: attachment`. |
| `GET` | `/api/v1/reports/service-logs/{id}/pdf/` | JWT + Org | — | Ruta equivalente en el módulo `reports` (`ServiceLogPDFView`) con el mismo comportamiento y soporte de `?download=1`. |
| `POST` | `/api/v1/reports/service-logs/{id}/notify/` | JWT + Org | `application/json` | Encola manualmente la tarea Celery `process_closed_service_log` (PDF + correo + webhook). Body opcional: `{"email": "override@cliente.com"}`. Devuelve `202 Accepted`. |

### 3.5. Payload del Webhook (`service_log.closed`)

Cuando `Organization.webhook_url` está configurado, la tarea Celery realiza un `POST` JSON (timeout `10s`) con la siguiente estructura:

```json
{
  "event": "service_log.closed",
  "service_log_id": "uuid",
  "correlative": 1,
  "organization": { "id": "uuid", "name": "...", "tax_id": "..." },
  "client": { "id": "uuid", "name": "...", "contact_name": "...", "contact_email": "..." },
  "technician": { "id": "uuid", "name": "..." },
  "service_type": "PREVENTIVE",
  "status": "SIGNED",
  "equipment_info": {},
  "checklist": [],
  "findings": "...",
  "work_done": "...",
  "started_at": "2026-11-27T10:00:00Z",
  "finished_at": "2026-11-27T10:45:00Z",
  "signed_by_name": "...",
  "photos_count": 2,
  "pdf_url": "/media/orgs/.../logs/.../reports/bitacora_0001.pdf",
  "processed_at": "2026-11-27T10:45:05Z"
}
```
