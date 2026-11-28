# 05 — Bitácora de Desarrollo del MVP

Registro estructurado y trazable de la implementación del proyecto **Bitácora PWA** a lo largo de sus **3 fases de construcción**, reflejando los artefactos y funcionalidades presentes en el código fuente actual.

---

## Fase 1 — Infraestructura Docker, Arquitectura Base y Backend Multi-Tenant

**Objetivo:** Establecer la base contenerizada del microservicio, la arquitectura multi-tenant en PostgreSQL, la autenticación JWT pensada para trabajo en campo y la API REST idempotente.

### Entregables Implementados
1. **Orquestación con Docker Compose (`docker-compose.yml` y `.env.example`):**
   - Definición de los 6 servicios: `db` (`postgres:16-alpine`), `redis` (`redis:7-alpine`), `backend`, `celery_worker`, `frontend` y `nginx` (`nginx:1.27-alpine`).
   - Healthchecks nativos para PostgreSQL (`pg_isready`) y Redis (`redis-cli ping`) con `depends_on: condition: service_healthy`.
   - Volúmenes persistentes (`postgres_data`, `redis_data`, `media_data`, `static_data`).
   - `backend/Dockerfile` sobre `python:3.12-slim` con dependencias nativas para `psycopg`, `Pillow` y `WeasyPrint` (incluyendo fuentes DejaVu y Liberation).
2. **Núcleo Django, DRF y JWT (`backend/core/`):**
   - Configuración centralizada en `settings.py` (PostgreSQL con opción `USE_SQLITE` para pruebas locales, CORS/CSRF, paginación DRF de 25 registros, SimpleJWT con `ACCESS_TOKEN_LIFETIME = 8h` y `REFRESH_TOKEN_LIFETIME = 30d` con rotación).
   - Endpoints de autenticación en `core/auth.py` y `core/urls.py`: `/api/v1/auth/login/` (con claims `username`, `role`, `organization_id` y objeto `user`), `/api/v1/auth/refresh/`, `/api/v1/auth/me/` y `/api/health/`.
   - Configuración inicial de Celery (`core/celery.py`) con `autodiscover_tasks()`.
3. **Modelos Multi-Tenant con UUIDs Offline (`backend/logs/models.py`):**
   - Implementación de `Organization`, `User` (custom `AbstractUser`), `Client`, `ServiceLog` y `ServicePhoto`.
   - Claves primarias `UUIDField(editable=True)` en `ServiceLog` y `ServicePhoto` para soportar creación offline sin colisiones.
   - Cálculo atómico de folio `correlative` por organización mediante `select_for_update()` y `UniqueConstraint`.
   - Rutas de almacenamiento en `MEDIA_ROOT` segregadas por `orgs/{org_id}/...`.
4. **API REST Idempotente y Permisos (`backend/logs/views.py`, `serializers.py`, `permissions.py`):**
   - Permiso `HasOrganization` para blindar el aislamiento por tenant en todos los endpoints.
   - `ClientViewSet` y `ServiceLogViewSet` con soporte de `POST` y `PUT` (upsert) idempotentes por UUID, control de colisiones cross-tenant (`409 Conflict`).
   - Acciones personalizadas `upload-photo` (máximo 3 fotos, idempotente por UUID) y `upload-signature` (soporte dual multipart y Data URI base64 mediante `Base64OrImageField`).
   - Registro completo de modelos en Django Admin (`backend/logs/admin.py`) con `ServicePhotoInline`.
5. **Datos Semilla y Pruebas (`seed_demo.py`, `logs/tests.py`):**
   - Comando idempotente `python manage.py seed_demo` que crea la organización demo, `admin_demo`, `tecnico_demo` y 3 clientes de ejemplo.
   - Suite de pruebas de autenticación, aislamiento multi-tenant, idempotencia por UUID y carga de fotos/firmas.

---

## Fase 2 — Frontend PWA Offline-First (React + Vite + Dexie.js)

**Objetivo:** Construir la aplicación web progresiva móvil-first capaz de operar completamente sin conexión, comprimir evidencia fotográfica en cliente, capturar firma táctil y sincronizar en segundo plano.

### Entregables Implementados
1. **Configuración PWA y Build Multi-Stage (`frontend/vite.config.ts`, `Dockerfile`, `nginx.conf`):**
   - Integración de `vite-plugin-pwa` (Workbox) con `registerType: 'autoUpdate'`, manifiesto en `es-MX`, iconos (`192x192`, `512x512` maskable, `apple-touch-icon`), pre-cache de assets, `navigateFallback: '/index.html'` excluyendo `/api/`, `/admin/`, `/media/` y `/static/`, y runtime caching `CacheFirst` para `/media/`.
   - `frontend/Dockerfile` multi-stage (`node:20-alpine` -> `nginx:1.27-alpine`) y `frontend/nginx.conf` con compresión `gzip`, caché inmutable de 1 año en `/assets/` y cabeceras `no-cache` para Service Worker y manifiesto.
2. **Base de Datos Local IndexedDB (`frontend/src/db/indexedDb.ts`):**
   - Base de datos `bitacora_pwa_db` con Dexie.js y tablas `clients`, `serviceLogs` y `servicePhotos`.
   - Almacenamiento nativo de `Blob` para fotos comprimidas y firmas PNG, junto con estados `SyncStatus` (`PENDING`, `SYNCING`, `SYNCED`, `ERROR`).
3. **Autenticación Tolerante a Offline y Cliente HTTP (`src/services/api.ts`, `authStorage.ts`, `AuthContext.tsx`):**
   - Persistencia de sesión en `localStorage` e inicialización síncrona en `AuthProvider` para arranque sin red.
   - Interceptor Axios con refresco concurrente seguro (`refreshPromise`) que conserva la sesión ante caídas de red y solo cierra sesión si el servidor rechaza el `refresh` token.
4. **Motor de Sincronización (`src/hooks/useSyncQueue.ts`, `SyncContext.tsx`):**
   - Detección reactiva de conectividad (`online`/`offline`), contadores en vivo (`useLiveQuery`) de bitácoras pendientes y con error.
   - Flujo ordenado por bitácora: actualización de clientes -> `PUT` idempotente de bitácora -> subida secuencial de fotos pendientes -> subida de firma PNG -> pull remoto sin sobrescribir cambios locales pendientes.
5. **Componentes Especializados y Vistas Móvil-First:**
   - `CameraCapture.tsx`: Captura con `capture="environment"`, compresión automática con `browser-image-compression` (`≤ 250 KB`, máx. `1280px`, JPEG, con fallback sin WebWorker), etiquetas (`BEFORE`, `AFTER`, `EVIDENCE`), notas y límite de 3 fotos.
   - `SignaturePad.tsx`: Lienzo táctil responsivo (`ResizeObserver` + `react-signature-canvas`), recorte con `getTrimmedCanvas()` y exportación a `Blob` PNG.
   - `Layout.tsx` y `SyncStatusBadge.tsx`: Encabezado con nombre de organización/técnico, estado de red, badge de pendientes y botón de sincronización manual.
   - `LoginPage.tsx`: Formulario con aviso cuando el dispositivo está sin conexión.
   - `DashboardPage.tsx`: Listado reactivo desde IndexedDB, filtros (`Todas`, `Pendientes`, `Sincronizadas`, `Firmadas`) y búsqueda local instantánea.
   - `NewServiceLogPage.tsx`: Wizard en 3 pasos (Cliente/Equipo -> Servicio/Checklist/Diagnóstico -> Fotos/Firma) con guardado atómico offline.
   - `LogDetailPage.tsx`: Vista detallada con soporte híbrido (Blobs locales de IndexedDB + URLs remotas), reintento de sincronización individual, descarga de PDF y reenvío de notificación.

---

## Fase 3 — Generación de Acta PDF, Notificaciones Asíncronas y Pulido Final

**Objetivo:** Completar el ciclo operativo del servicio con el Acta oficial en PDF mediante WeasyPrint, el envío automático por correo electrónico, la integración vía webhooks y el endurecimiento del proxy inverso Nginx.

### Entregables Implementados
1. **Plantilla Oficial de Acta PDF (`backend/reports/templates/reports/service_log_pdf.html`):**
   - Diseño editorial en formato Carta (`@page { size: letter; }`) con pie de página paginado (`Página X de Y`), logotipo y datos fiscales de la organización, recuadro de folio correlativo (`#0001`), badges de estado/tipo de servicio, tabla de equipo en 2 columnas, checklist visual, hallazgos, trabajo realizado, cuadrícula de evidencia fotográfica y bloque de firma de conformidad.
2. **Motor de Renderizado y Tareas Celery (`backend/reports/tasks.py`):**
   - `render_service_log_pdf()`: Convierte rutas de archivos locales en URIs `file://` seguros y genera el PDF con `weasyprint.HTML(...).write_pdf()`.
   - `save_service_log_pdf()`: Persiste el archivo en `MEDIA_ROOT/orgs/{org_id}/logs/{log_id}/reports/bitacora_{correlative:04d}.pdf`.
   - `process_closed_service_log` (`@shared_task`, `max_retries=3`, `default_retry_delay=30`):
     1. Genera y guarda el PDF.
     2. Envía correo electrónico con resumen del servicio y PDF adjunto al `contact_email` del cliente (o `recipient_email` explícito).
     3. Dispara `POST` JSON al `webhook_url` de la organización con `event: "service_log.closed"` y `pdf_url`.
   - Tareas auxiliares `send_service_log_report_email` y `dispatch_service_log_webhook`.
3. **Disparo Automático y Endpoints de Reportes (`backend/logs/views.py`, `backend/reports/views.py`, `reports/urls.py`):**
   - Disparo seguro mediante `transaction.on_commit()` (`_enqueue_closed_service_log`) al subir la firma (`upload_signature`) o al cambiar una bitácora a estado `CLOSED` en `update()`, protegiendo la respuesta HTTP si Redis estuviera temporalmente inaccesible.
   - Endpoints `GET /api/v1/service-logs/{id}/pdf/` y `GET /api/v1/reports/service-logs/{id}/pdf/` (con soporte `inline` y `?download=1`) y `POST /api/v1/reports/service-logs/{id}/notify/`.
4. **Integración Final en Frontend, Nginx y Pruebas (`LogDetailPage.tsx`, `nginx/default.conf`, `reports/tests.py`):**
   - Conexión de botones de descarga de PDF (`downloadServiceLogPdf`) y reenvío de correo/notificación (`notifyServiceLog`) en `LogDetailPage.tsx`.
   - Regla específica en `nginx/default.conf` para impedir caché en proxy/navegador de `sw.js`, `registerSW.js`, `manifest.webmanifest` y `workbox-*.js`, garantizando actualizaciones limpias de la PWA.
   - Suite de pruebas en `backend/reports/tests.py` validando generación de PDF, envío de correo con adjunto, disparo de webhook y aislamiento multi-tenant.
