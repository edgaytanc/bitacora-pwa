# 02 — Stack Tecnológico

Este documento detalla las tecnologías, frameworks, librerías y versiones exactas utilizadas en cada capa del proyecto, verificadas directamente contra `backend/requirements.txt`, `backend/Dockerfile`, `frontend/package.json`, `frontend/Dockerfile` y `docker-compose.yml`.

---

## 1. Backend (API REST, PDF y Procesamiento Asíncrono)

Imagen base: **`python:3.12-slim`** (`backend/Dockerfile`).

### Dependencias Python (`backend/requirements.txt`)

| Paquete | Versión especificada | Rol en el sistema |
| :--- | :--- | :--- |
| `Django` | `>=5.1,<5.2` | Framework web principal, ORM, migraciones, sistema de plantillas y panel `/admin/`. |
| `djangorestframework` | `>=3.15,<4.0` | Construcción de la API REST (`/api/v1/`), serialización, paginación (`PAGE_SIZE = 25`), búsqueda y ordenamiento. |
| `djangorestframework-simplejwt` | `>=5.3,<6.0` | Autenticación stateless mediante JWT (`Bearer`), con access tokens de 8h y refresh tokens rotativos de 30 días. |
| `django-cors-headers` | `>=4.4,<5.0` | Manejo de políticas CORS (`CORS_ALLOWED_ORIGINS`, `CORS_ALLOW_CREDENTIALS = True`). |
| `psycopg[binary]` | `>=3.2,<4.0` | Adaptador de alto rendimiento para PostgreSQL (versión 3). |
| `Pillow` | `>=10.4,<12.0` | Procesamiento y validación de `ImageField` (logos, fotos de evidencia y firmas). |
| `celery` | `>=5.4,<6.0` | Cola de tareas distribuidas para generación de PDFs, envío de correos y disparo de webhooks. |
| `redis` | `>=6.1,<7.0` | Cliente Python para comunicación con Redis (broker y result backend de Celery). |
| `weasyprint` | `>=62.3` | Motor de renderizado HTML5/CSS3 a PDF para generar las Actas de Servicio oficiales. |
| `gunicorn` | `>=23.0,<24.0` | Servidor WSGI de producción (`3` workers, timeout de `120s`, bind `0.0.0.0:8000`). |
| `requests` | `>=2.32,<3.0` | Cliente HTTP síncrono usado en tareas Celery para enviar payloads JSON a `Organization.webhook_url` (timeout `10s`). |

### Dependencias del sistema operativo (`backend/Dockerfile`)
Para compilar/ejecutar `psycopg`, `Pillow` y `WeasyPrint` (con soporte de fuentes tipográficas en PDFs), la imagen instala mediante `apt-get`:
- **PostgreSQL y compilación:** `build-essential`, `libpq-dev`, `libffi-dev`.
- **Imágenes (`Pillow`):** `libjpeg62-turbo-dev`, `zlib1g-dev`, `libwebp-dev`.
- **Renderizado PDF (`WeasyPrint`):** `libcairo2`, `libpango-1.0-0`, `libpangocairo-1.0-0`, `libgdk-pixbuf-2.0-0`, `shared-mime-info`, `fonts-dejavu-core`, `fonts-liberation`.

---

## 2. Frontend PWA (Offline-First)

Build multi-stage (`frontend/Dockerfile`):
- **Stage 1 (`builder`):** `node:20-alpine` (compila TypeScript con `tsc -b` y empaqueta con `vite build`).
- **Stage 2 (runtime):** `nginx:1.27-alpine` (sirve los estáticos de `/app/dist` con compresión `gzip`).

### Dependencias de Producción (`frontend/package.json`)

| Paquete | Versión especificada | Rol en el sistema |
| :--- | :--- | :--- |
| `react` / `react-dom` | `^18.3.1` | Librería de interfaz de usuario para la SPA móvil-first. |
| `react-router-dom` | `^6.28.0` | Enrutamiento cliente (`/login`, `/`, `/new`, `/logs/:id`) con `ProtectedRoute`. |
| `axios` | `^1.7.9` | Cliente HTTP con interceptores JWT, refresco automático serializado (`refreshPromise`) y tolerancia offline. |
| `dexie` | `^4.0.10` | Wrapper moderno sobre IndexedDB para almacenar clientes, bitácoras y `Blob` binarios de fotos/firmas (`bitacora_pwa_db`). |
| `dexie-react-hooks` | `^1.1.7` | Hook `useLiveQuery` para reactividad en tiempo real entre IndexedDB y la UI (contadores de cola, listado y detalle). |
| `browser-image-compression` | `^2.0.2` | Compresión de fotografías directamente en el navegador antes de guardarlas (`≤ 250 KB`, máx. `1280px`, JPEG). |
| `react-signature-canvas` | `^1.0.7` | Componente táctil HTML5 Canvas para capturar la firma de conformidad del cliente y recortarla (`getTrimmedCanvas`). |
| `lucide-react` | `^0.468.0` | Set de iconos vectoriales ligeros para la interfaz móvil. |

### Dependencias de Desarrollo y Tooling (`frontend/package.json`)

| Paquete | Versión especificada | Rol en el sistema |
| :--- | :--- | :--- |
| `vite` | `^6.0.3` | Bundler y servidor de desarrollo (puerto `5173` en modo dev con proxy a `/api` y `/media`). |
| `typescript` | `^5.7.2` | Tipado estático estricto en todo el proyecto (`src/types/index.ts`, modelos Dexie y payloads API). |
| `vite-plugin-pwa` | `^0.21.1` | Generación automática del manifiesto (`manifest.webmanifest`) y del Service Worker con **Workbox** (`registerType: 'autoUpdate'`). |
| `tailwindcss` | `^3.4.16` | Framework de utilidades CSS para diseño responsive mobile-first. |
| `postcss` / `autoprefixer` | `^8.4.49` / `^10.4.20` | Procesamiento de estilos y prefijos de compatibilidad entre navegadores. |
| `@vitejs/plugin-react` | `^4.3.4` | Integración de React Fast Refresh y JSX con Vite. |
| `@types/react`, `@types/react-dom`, `@types/react-signature-canvas` | `^18.3.12`, `^18.3.1`, `^1.0.5` | Definiciones de tipos TypeScript. |

---

## 3. Infraestructura y Contenedores (`docker-compose.yml`)

| Servicio | Imagen / Build | Propósito y Configuración Clave |
| :--- | :--- | :--- |
| `db` | `postgres:16-alpine` | Motor relacional principal. Volumen `postgres_data`, healthcheck con `pg_isready` cada `5s`. |
| `redis` | `redis:7-alpine` | Broker de mensajes y backend de resultados para Celery. Volumen `redis_data`, healthcheck con `redis-cli ping` cada `5s`. |
| `backend` | `./backend/Dockerfile` | Ejecuta `migrate --noinput`, `collectstatic --noinput` y levanta Gunicorn en puerto interno `8000`. |
| `celery_worker` | `./backend/Dockerfile` | Comparte imagen y volumen `media_data` con `backend`. Ejecuta `celery -A core worker -l info`. |
| `frontend` | `./frontend/Dockerfile` | Multi-stage build Node 20 -> Nginx 1.27. Expone puerto interno `80`. |
| `nginx` | `nginx:1.27-alpine` | Proxy inverso en puerto host `${NGINX_PORT:-80}:80`. Monta `nginx/default.conf`, `media_data` y `static_data` en solo lectura. |

### Volúmenes Persistentes Declarados
- `postgres_data`: Datos de PostgreSQL (`/var/lib/postgresql/data`).
- `redis_data`: Persistencia de Redis (`/data`).
- `media_data`: Logos, fotografías de evidencia, firmas táctiles y PDFs generados (`/app/media`).
- `static_data`: Archivos estáticos recopilados de Django Admin y DRF (`/app/staticfiles`).
