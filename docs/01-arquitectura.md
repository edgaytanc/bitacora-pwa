# 01 — Arquitectura del Sistema

Este documento describe la arquitectura de alto nivel de **Bitácora PWA**, su estrategia **Offline-First Idempotente**, el modelo de aislamiento **Multi-tenant** y el enrutamiento gestionado por el proxy inverso **Nginx**.

---

## 1. Arquitectura General

El sistema sigue una arquitectura de microservicios contenerizados orquestados mediante Docker Compose, con un único punto de entrada HTTP gestionado por Nginx (`nginx:1.27-alpine`).

```mermaid
flowchart LR
    subgraph Client["Dispositivo Móvil / Navegador (PWA)"]
        UI["React 18 + TypeScript<br/>(SPA Vite)"]
        SW["Service Worker<br/>(Workbox / vite-plugin-pwa)"]
        IDB[("IndexedDB<br/>(Dexie.js: bitacora_pwa_db)")]
        SQ["Motor de Sincronización<br/>(useSyncQueue)"]
        UI <--> IDB
        UI <--> SQ
        SQ <--> IDB
        UI --- SW
    end

    subgraph Edge["Proxy Inverso"]
        NGX["Nginx 1.27<br/>(Puerto host: NGINX_PORT, default 80)"]
    end

    subgraph App["Servicios de Aplicación"]
        FE["Contenedor frontend<br/>(Nginx 1.27 + dist/)"]
        BE["Contenedor backend<br/>(Django 5.1 + DRF + Gunicorn :8000)"]
        CW["Contenedor celery_worker<br/>(Celery 5.4 + WeasyPrint)"]
    end

    subgraph Data["Persistencia y Mensajería"]
        PG[("PostgreSQL 16<br/>(postgres_data)")]
        RD[("Redis 7<br/>(Broker DB 0 / Results DB 1)")]
        VOL[("Volumen Compartido<br/>media_data & static_data")]
    end

    subgraph External["Integraciones Externas"]
        SMTP["Servidor SMTP / Console Email"]
        WH["Webhook ERP/CRM<br/>(Organization.webhook_url)"]
    end

    Client <-->|"HTTP / REST + JWT"| NGX
    NGX -->|"/ (SPA + SW + Manifest)"| FE
    NGX -->|"/api/ y /admin/"| BE
    NGX -->|"/media/ y /static/ (solo lectura)"| VOL

    BE <--> PG
    BE -->|"Encola tarea (on_commit)"| RD
    BE <--> VOL

    RD --> CW
    CW <--> PG
    CW <--> VOL
    CW -->|"Acta PDF adjunta"| SMTP
    CW -->|"POST JSON (timeout 10s)"| WH
```

### Componentes principales

| Capa | Servicio Docker | Responsabilidad |
| :--- | :--- | :--- |
| **Entrada / Edge** | `nginx` | Termina tráfico HTTP en el puerto `${NGINX_PORT:-80}`, enruta `/api/` y `/admin/` hacia Django, `/` hacia la SPA y sirve `/media/` y `/static/` directamente desde volúmenes montados en modo lectura (`:ro`). |
| **Frontend PWA** | `frontend` | Build estático multi-stage de React + Vite servido por Nginx interno con compresión `gzip`, fallback SPA (`try_files $uri $uri/ /index.html`) y políticas `no-cache` para el Service Worker. |
| **API Backend** | `backend` | Aplicación Django + DRF servida por Gunicorn (3 workers, timeout 120s). Expone autenticación JWT, CRUD multi-tenant idempotente, carga de fotos/firmas y generación síncrona de PDF bajo demanda. |
| **Worker Asíncrono** | `celery_worker` | Procesa la tarea `process_closed_service_log` para renderizar y almacenar el PDF con WeasyPrint, enviar el correo electrónico al cliente y disparar el webhook de la organización. |
| **Base de Datos** | `db` | PostgreSQL 16 Alpine para persistencia transaccional y aislamiento por organización. |
| **Broker / Cache** | `redis` | Redis 7 Alpine usado como broker de Celery (`redis://redis:6379/0`) y backend de resultados (`redis://redis:6379/1`). |

---

## 2. Flujo Offline-First Idempotente

La PWA está diseñada para que el técnico pueda iniciar su jornada con conexión, autenticarse una vez y continuar registrando visitas completas **sin señal de red**.

### 2.1. Sesión Persistente Offline
- Al iniciar sesión (`POST /api/v1/auth/login/`), `authStorage.ts` guarda `accessToken`, `refreshToken` y el objeto `user` en `localStorage`.
- `AuthContext` se inicializa de forma síncrona desde `localStorage`, permitiendo abrir la aplicación sin conexión.
- El interceptor de Axios (`src/services/api.ts`) **nunca cierra la sesión** ante errores de red (ausencia de `error.response`). Solo expira la sesión si el backend responde con error HTTP al intentar rotar el `refresh` token.
- Los tiempos de vida en SimpleJWT están pensados para jornadas en campo: `ACCESS_TOKEN_LIFETIME = 8 horas` y `REFRESH_TOKEN_LIFETIME = 30 días` con rotación habilitada.

### 2.2. Generación de UUID en Cliente y Persistencia en IndexedDB
1. Cuando el técnico guarda una bitácora en `NewServiceLogPage`:
   - El cliente genera un identificador único `logId = crypto.randomUUID()`.
   - Cada fotografía capturada con `CameraCapture` recibe también su propio `crypto.randomUUID()`, se comprime en el navegador con `browser-image-compression` (`maxSizeMB: 0.25`, `maxWidthOrHeight: 1280`, formato `image/jpeg`, `initialQuality: 0.8`, con fallback automático sin WebWorker si el navegador restringe workers) y se guarda como `Blob` en la tabla `servicePhotos`.
   - La firma táctil capturada con `SignaturePad` (`react-signature-canvas`) se recorta con `getTrimmedCanvas()` y se almacena como `Blob` (`image/png`) dentro del registro `LocalServiceLog`.
   - Todo se guarda en una transacción atómica de **Dexie.js** (`bitacora_pwa_db`) con `syncStatus: 'PENDING'`.
2. Inmediatamente después de guardar localmente, si `navigator.onLine` es verdadero, se invoca `syncNow()` en segundo plano sin bloquear la navegación del usuario.

### 2.3. Motor de Sincronización (`useSyncQueue`)

El hook `frontend/src/hooks/useSyncQueue.ts` (expuesto globalmente mediante `SyncContext`) escucha los eventos `window.addEventListener('online')` y `window.addEventListener('offline')`, además de permitir sincronización manual desde `SyncStatusBadge` o por bitácora individual (`syncSingleLog`).

```mermaid
sequenceDiagram
    participant Tech as Técnico (PWA)
    participant IDB as IndexedDB (Dexie)
    participant Sync as useSyncQueue
    participant API as Django DRF (/api/v1)
    participant Celery as Celery Worker (Redis)

    Tech->>IDB: Guarda ServiceLog (UUID cliente, syncStatus=PENDING) + Blobs fotos/firma
    Note over Tech,IDB: Funciona 100% sin red

    Sync-->>Sync: Detecta evento "online" o disparo manual
    Sync->>API: 1. GET /api/v1/clients/ (actualiza catálogo local)
    Sync->>IDB: Consulta bitácoras en estado PENDING, ERROR o SYNCING (ordenadas por updatedAt)

    loop Por cada bitácora pendiente
        Sync->>IDB: Actualiza syncStatus = SYNCING
        Sync->>API: 2. PUT /api/v1/service-logs/{uuid}/ (Upsert idempotente)
        API-->>Sync: 201 Created o 200 OK (con correlative asignado)

        loop Por cada foto local con uploaded=false
            Sync->>API: 3. POST /api/v1/service-logs/{uuid}/upload-photo/ (multipart + photo UUID)
            API-->>Sync: 201 Created o 200 OK (idempotente)
            Sync->>IDB: Marca foto como uploaded=true y guarda remoteUrl
        end

        opt Si existe signatureBlob y signatureUploaded=false
            Sync->>API: 4. POST /api/v1/service-logs/{uuid}/upload-signature/ (multipart PNG + signed_by_name)
            API->>Celery: Encola process_closed_service_log (tras transaction.on_commit)
            API-->>Sync: 200 OK (status=SIGNED)
        end

        Sync->>IDB: Actualiza correlative, status, syncedAt y syncStatus=SYNCED
    end

    Sync->>API: 5. GET /api/v1/service-logs/?page=1 (pull remoto sin sobrescribir pendientes locales)
```

### 2.4. Garantías de Idempotencia en Backend
- `ServiceLog.id` y `ServicePhoto.id` son `UUIDField(primary_key=True, default=uuid.uuid4, editable=True)`.
- En `ServiceLogViewSet`:
  - **`PUT /api/v1/service-logs/{id}/` (usado por la PWA):** Si el UUID no existe, crea el registro con ese UUID (`201 Created`); si ya existe en la misma organización, lo actualiza (`200 OK`).
  - **`POST /api/v1/service-logs/`:** Si recibe un `id` ya existente en la misma organización, actualiza y devuelve `200 OK`; si el UUID pertenece a otra organización, devuelve `409 Conflict`.
- En `upload_photo`: si el `id` (UUID) de la foto ya existe para esa bitácora, la actualiza y responde `200 OK`; si pertenece a otra bitácora, responde `409 Conflict`. También aplica el límite de negocio de **máximo 3 fotografías por bitácora**.

---

## 3. Aislamiento Multi-Tenant

El aislamiento de datos entre organizaciones se implementa a nivel de aplicación y base de datos mediante la entidad `Organization`:

1. **Permiso obligatorio `HasOrganization` (`backend/logs/permissions.py`):** Bloquea cualquier petición a `ClientViewSet`, `ServiceLogViewSet`, `ServiceLogPDFView` y `ServiceLogNotifyView` si el usuario autenticado no tiene `organization_id` asignado.
2. **Filtrado en `get_queryset()`:** Todas las consultas filtran estrictamente por `organization=self.request.user.organization`. Ningún usuario puede listar, leer, editar, subir fotos/firmas ni descargar PDFs de otra organización.
3. **Validación cruzada en serializers:** `ServiceLogSerializer.validate_client()` verifica que `client.organization_id == request.user.organization_id` antes de permitir asociar un cliente a una bitácora.
4. **Claims en JWT:** `CustomTokenObtainPairSerializer` incluye `organization_id`, `role` y `username` en el payload del token.
5. **Folio correlativo atómico por organización:** `ServiceLog.save()` ejecuta un `select_for_update()` sobre el registro de `Organization` dentro de `transaction.atomic()` para calcular `Max("correlative") + 1`, protegido además por una restricción única en PostgreSQL (`unique_correlative_per_organization`).
6. **Segregación de archivos multimedia:** Las rutas en `MEDIA_ROOT` se particionan por tenant:
   - Logos: `orgs/{org_id}/logos/{uuid}{ext}`
   - Firmas: `orgs/{org_id}/logs/{log_id}/signatures/{uuid}{ext}`
   - Fotos: `orgs/{org_id}/logs/{log_id}/photos/{photo_id}{ext}`
   - Reportes PDF: `orgs/{org_id}/logs/{log_id}/reports/bitacora_{correlative:04d}.pdf`

---

## 4. Enrutamiento de Nginx y Estrategia de Caché PWA

El proxy inverso principal (`nginx/default.conf`) escucha en el puerto `80` interno (mapeado al puerto host `${NGINX_PORT:-80}`), permite cargas de hasta `client_max_body_size 20M` y define las siguientes rutas:

| Ruta (`location`) | Destino / Origen | Política de Caché / Comportamiento |
| :--- | :--- | :--- |
| `/api/` | `http://backend_upstream` (`backend:8000`) | Proxy hacia Gunicorn con `proxy_read_timeout 120s` y cabeceras `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`. |
| `/admin/` | `http://backend_upstream` (`backend:8000`) | Proxy hacia Django Admin. |
| `/static/` | `/app/staticfiles/` (volumen `static_data:ro`) | `expires 7d`, `Cache-Control: "public, immutable"`. |
| `/media/` | `/app/media/` (volumen `media_data:ro`) | `expires 7d`, `Cache-Control: "public"`. |
| `~* ^/(sw\.js\|registerSW\.js\|manifest\.webmanifest\|workbox-.*\.js)$` | `http://frontend_upstream` (`frontend:80`) | `proxy_no_cache 1`, `proxy_cache_bypass 1`, `Cache-Control: "no-cache, no-store, must-revalidate" always`, `expires 0`. Evita que el navegador quede atrapado con un Service Worker obsoleto. |
| `/` | `http://frontend_upstream` (`frontend:80`) | Proxy HTTP/1.1 hacia el Nginx interno del frontend (que sirve la SPA con `try_files $uri $uri/ /index.html` y caché de 1 año inmutable para `/assets/`). |

### Caché del Service Worker (`vite.config.ts`)
- **Pre-cache:** `**/*.{js,css,html,ico,png,svg,woff2}` con `registerType: 'autoUpdate'`.
- **Fallback SPA offline:** `navigateFallback: '/index.html'`, excluyendo `/api/`, `/admin/`, `/media/` y `/static/` mediante `navigateFallbackDenylist`.
- **Runtime Caching:** Las peticiones a `/media/.*` usan estrategia `CacheFirst` en el caché `media-cache` (hasta 60 entradas, expiración de 14 días).
