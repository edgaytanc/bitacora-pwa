# 04 — Despliegue, Variables de Entorno y Accesos

Guía operativa para levantar el entorno completo de **Bitácora PWA** con Docker Compose, configurar variables de entorno y utilizar las credenciales de demostración generadas por `seed_demo`.

---

## 1. Requisitos Previos

- **Docker Engine** y **Docker Compose v2** (`docker compose`).
- Puerto `80` libre en el host (o configurar `NGINX_PORT` en `.env`, por ejemplo `NGINX_PORT=8080`).

---

## 2. Pasos de Instalación y Arranque

### Paso 1: Crear el archivo `.env`
Copia la plantilla de ejemplo en la raíz del proyecto y ajusta las variables si lo requieres:

```bash
cp .env.example .env
```

> Si el puerto `80` ya está ocupado en tu máquina, edita `NGINX_PORT` en `.env` (por ejemplo `NGINX_PORT=8080`) y añade ese origen a `CORS_ALLOWED_ORIGINS` y `CSRF_TRUSTED_ORIGINS`.

### Paso 2: Construir y levantar los contenedores
```bash
docker compose up --build -d
```

Al iniciar el servicio `backend`, su comando de arranque ejecuta automáticamente:
1. `python manage.py migrate --noinput` (aplica todas las migraciones en PostgreSQL).
2. `python manage.py collectstatic --noinput` (recopila archivos estáticos en `static_data`).
3. `gunicorn core.wsgi:application --bind 0.0.0.0:8000 --workers 3 --timeout 120`.

### Paso 3: Verificar que los contenedores estén saludables
```bash
docker compose ps
```

Si deseas ejecutar manualmente las migraciones en cualquier momento:
```bash
docker compose exec backend python manage.py migrate
```

### Paso 4: Cargar datos de prueba (`seed_demo`)
El comando `seed_demo` es **idempotente** (puede ejecutarse múltiples veces sin duplicar registros):

```bash
docker compose exec backend python manage.py seed_demo
```

### Comandos útiles de operación y pruebas
```bash
# Ver logs en tiempo real del backend y del worker Celery (útil para ver correos en console backend)
docker compose logs -f backend celery_worker

# Ejecutar suite de pruebas unitarias e integración del backend
docker compose exec backend python manage.py test

# Detener y eliminar contenedores (conservando volúmenes de BD y media)
docker compose down
```

---

## 3. Servicios Docker y Puertos

| Servicio (`docker-compose.yml`) | Imagen / Contexto | Puerto Interno | Puerto Expuesto en Host | Dependencias |
| :--- | :--- | :---: | :---: | :--- |
| `nginx` | `nginx:1.27-alpine` | `80` | `${NGINX_PORT:-80}:80` | `backend`, `frontend` |
| `frontend` | `./frontend` (multi-stage) | `80` | *(solo red interna Docker)* | — |
| `backend` | `./backend` | `8000` | *(solo red interna Docker)* | `db` (healthy), `redis` (healthy) |
| `celery_worker` | `./backend` | — | *(solo red interna Docker)* | `db` (healthy), `redis` (healthy) |
| `db` | `postgres:16-alpine` | `5432` | *(solo red interna Docker)* | — |
| `redis` | `redis:7-alpine` | `6379` | *(solo red interna Docker)* | — |

---

## 4. Variables de Entorno

### Variables definidas en `.env.example`

| Variable | Valor en `.env.example` | Descripción |
| :--- | :--- | :--- |
| `DJANGO_SECRET_KEY` | `change-me-in-production-super-secret-key` | Clave criptográfica de Django y firma de tokens JWT. **Cambiar en producción.** |
| `DJANGO_DEBUG` | `True` | Activa modo depuración de Django (`False` en producción). |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1,backend,nginx` | Lista separada por comas de hosts permitidos por Django. |
| `CORS_ALLOWED_ORIGINS` | `http://localhost,http://localhost:5173,http://127.0.0.1` | Orígenes autorizados para peticiones CORS con credenciales. |
| `CSRF_TRUSTED_ORIGINS` | `http://localhost,http://127.0.0.1` | Orígenes confiables para CSRF (necesario para Django Admin detrás de Nginx). |
| `TIME_ZONE` | `America/Mexico_City` | Zona horaria usada por Django, Celery y el formato de fechas en PDFs/correos. |
| `POSTGRES_DB` | `bitacora` | Nombre de la base de datos PostgreSQL. |
| `POSTGRES_USER` | `bitacora_user` | Usuario de conexión a PostgreSQL. |
| `POSTGRES_PASSWORD` | `bitacora_pass` | Contraseña de PostgreSQL. |
| `POSTGRES_HOST` | `db` | Host del servicio PostgreSQL dentro de la red Docker. |
| `POSTGRES_PORT` | `5432` | Puerto de PostgreSQL. |
| `REDIS_URL` | `redis://redis:6379/0` | URL base de conexión a Redis. |
| `CELERY_BROKER_URL` | `redis://redis:6379/0` | Broker de tareas Celery (Redis DB `0`). |
| `CELERY_RESULT_BACKEND` | `redis://redis:6379/1` | Almacén de resultados de tareas Celery (Redis DB `1`). |
| `NGINX_PORT` | `80` | Puerto del host al que se enlaza el proxy inverso Nginx. |

### Variables opcionales adicionales soportadas por `docker-compose.yml` y `settings.py`

| Variable | Valor por defecto | Descripción |
| :--- | :--- | :--- |
| `EMAIL_BACKEND` | `django.core.mail.backends.console.EmailBackend` | Backend de correo. En desarrollo imprime el correo en los logs de `celery_worker`; en producción usar `django.core.mail.backends.smtp.EmailBackend`. |
| `EMAIL_HOST` | `localhost` | Servidor SMTP. |
| `EMAIL_PORT` | `587` | Puerto SMTP. |
| `EMAIL_HOST_USER` | *(vacío)* | Usuario SMTP. |
| `EMAIL_HOST_PASSWORD` | *(vacío)* | Contraseña SMTP. |
| `EMAIL_USE_TLS` | `True` | Habilita STARTTLS en SMTP. |
| `EMAIL_USE_SSL` | `False` | Habilita SSL implícito en SMTP. |
| `DEFAULT_FROM_EMAIL` | `bitacora@localhost` | Dirección remitente de los correos con Acta PDF. |
| `USE_SQLITE` | `False` | Solo para pruebas locales fuera de Docker; si es `True`, usa `backend/db.sqlite3`. |

---

## 5. Accesos y Credenciales de Prueba

### URLs de Acceso (con `NGINX_PORT=80`)

| Recurso | URL | Notas |
| :--- | :--- | :--- |
| **Frontend PWA** | `http://localhost/` | Interfaz principal móvil-first (redirige a `/login` si no hay sesión). |
| **Login PWA** | `http://localhost/login` | Inicio de sesión JWT (persiste sesión offline tras primer login). |
| **API REST (Base)** | `http://localhost/api/v1/` | Endpoints REST autenticados con `Bearer <token>`. |
| **Healthcheck API** | `http://localhost/api/health/` | Respuesta pública `{"status": "ok"}`. |
| **Django Admin** | `http://localhost/admin/` | Panel administrativo de Organizaciones, Usuarios, Clientes y Bitácoras. |
| **Archivos Media** | `http://localhost/media/` | Fotografías, firmas, logos y PDFs generados. |
| **Manifiesto PWA** | `http://localhost/manifest.webmanifest` | Manifiesto Web App generado por `vite-plugin-pwa`. |

> Si configuraste un puerto distinto en `NGINX_PORT` (ej. `8080`), reemplaza `http://localhost` por `http://localhost:8080`.

### Usuarios y Datos Creados por `seed_demo` (`backend/logs/management/commands/seed_demo.py`)

#### Organización de Prueba
- **Nombre:** `Soporte Técnico Integral S.A.`
- **RFC / Tax ID:** `STI240101ABC`
- **Teléfono:** `+52 55 5555 0100`
- **Correo:** `soporte@soportetecnico.demo`
- **Dirección:** `Av. Reforma 222, Piso 8, CDMX`

#### Credenciales de Usuarios

| Rol | Usuario (`username`) | Contraseña | Nombre Completo | Correo | Acceso Django Admin |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Administrador** (`ADMIN`) | `admin_demo` | `admin1234` | Laura Mendoza | `admin@soportetecnico.demo` | Sí (`is_staff=True`, `is_superuser=True`) |
| **Técnico** (`TECHNICIAN`) | `tecnico_demo` | `tecnico1234` | Carlos Ramírez | `tecnico@soportetecnico.demo` | No |

#### Clientes de Ejemplo Precargados
1. **Clínica Médica del Norte** — Contacto: Dra. Sofía Herrera (`ti@clinicanorte.demo`, `+52 55 4100 2001`), Calz. Vallejo 1020, Gustavo A. Madero, CDMX.
2. **Logística Express del Pacífico** — Contacto: Ing. Roberto Garza (`operaciones@logisticaexpress.demo`, `+52 33 3800 4510`), Parque Industrial El Salto, Nave 14, Jalisco.
3. **Despacho Contable Vega & Asociados** — Contacto: C.P. Mariana Vega (`mvega@vegaasociados.demo`, `+52 81 8200 7790`), Av. Constitución 405, Centro, Monterrey, NL.
