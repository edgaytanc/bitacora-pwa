# Documentación Técnica — Bitácora de Visita / Servicio en Sitio (`bitacora-pwa`)

> Microservicio PWA **Offline-First** y **Multi-tenant** diseñado para el registro ágil de visitas técnicas en campo, captura de evidencia fotográfica comprimida, recabación de firma táctil de conformidad y generación automatizada de Actas de Servicio en PDF con notificaciones asíncronas.

---

## Resumen Ejecutivo del MVP

**Bitácora PWA** resuelve el problema operativo de los técnicos de servicio en sitio (mantenimiento preventivo, correctivo, instalaciones y levantamientos) que trabajan en zonas con conectividad intermitente o nula (sótanos, plantas industriales, azoteas, carreteras).

El flujo de captura está optimizado para completarse en **menos de 60 segundos** desde un dispositivo móvil, garantizando la integridad de la información incluso sin señal celular:

- **Operación Offline-First Idempotente:** La PWA almacena el catálogo de clientes, las bitácoras, las fotografías comprimidas y las firmas como `Blob` en **IndexedDB** (`Dexie.js`), asignando `UUID v4` desde el cliente para sincronizar sin colisiones ni duplicados al recuperar conectividad.
- **Captura rápida en 3 pasos:**
  1. Selección de cliente (con búsqueda local) y datos del equipo (`brand`, `model`, `serial`, `location`).
  2. Tipo de servicio, checklist interactivo (5 ítems predeterminados + ítems personalizados) y diagnóstico/trabajo realizado.
  3. Evidencia fotográfica (hasta 3 fotos comprimidas en cliente a `≤ 250 KB`, `1280px` máx., JPEG) y firma táctil en lienzo HTML5 (exportada como PNG).
- **Generación automática de Acta PDF:** Renderizado profesional en formato Carta (`letter`) mediante **WeasyPrint** con datos de la organización, folio correlativo, equipo, checklist, evidencia fotográfica y firma del cliente.
- **Notificaciones asíncronas y Webhooks:** Al firmar o cerrar una bitácora, un worker de **Celery** (respaldado por **Redis**) genera y persiste el PDF en `MEDIA_ROOT`, envía un correo electrónico al cliente con el acta adjunta y dispara un `POST` JSON al `webhook_url` configurado por la organización.
- **Aislamiento Multi-tenant:** Toda la información (usuarios, clientes, bitácoras, fotos y reportes) está estrictamente aislada por `Organization`, con folios correlativos independientes y atómicos por tenant.

---

## Índice de Documentación

| # | Documento | Descripción |
| :---: | :--- | :--- |
| 01 | [Arquitectura del Sistema](./01-arquitectura.md) | Topología general, diagramas de arquitectura y flujo offline-first, motor de sincronización `useSyncQueue`, aislamiento multi-tenant y enrutamiento de Nginx. |
| 02 | [Stack Tecnológico](./02-stack-tecnologico.md) | Desglose por capas (Backend Django/DRF/Celery, Frontend PWA React/Vite/Dexie, Infraestructura Docker/PostgreSQL/Redis/Nginx) con versiones reales del repositorio. |
| 03 | [Modelo de Datos y API REST](./03-modelo-datos-y-api.md) | Esquema relacional en PostgreSQL, esquema IndexedDB en cliente, estados de sincronización y referencia completa de endpoints REST (`/api/v1/...`). |
| 04 | [Despliegue, Entorno y Accesos](./04-despliegue-y-accesos.md) | Guía de levantamiento con Docker Compose, puertos expuestos, variables de entorno (`.env.example`), URLs de acceso y credenciales creadas por `seed_demo`. |
| 05 | [Bitácora de Desarrollo](./05-bitacora-desarrollo.md) | Trazabilidad técnica del trabajo implementado en las 3 fases del MVP (Backend e Infraestructura, Frontend PWA Offline-First, PDF/Celery/Integración). |

---

## Estructura General del Repositorio

```text
bitacora-pwa/
├── docker-compose.yml          # Orquestación de 6 servicios (db, redis, backend, celery_worker, frontend, nginx)
├── .env.example                # Plantilla de variables de entorno
├── nginx/
│   └── default.conf            # Reverse proxy principal (API, Admin, Static, Media, PWA/SW)
├── backend/
│   ├── Dockerfile              # Imagen Python 3.12-slim con librerías de sistema para WeasyPrint y Pillow
│   ├── requirements.txt        # Dependencias Python fijadas por rango semántico
│   ├── core/                   # Configuración Django, JWT (auth.py), Celery y enrutamiento raíz
│   ├── logs/                   # Modelos multi-tenant, ViewSets idempotentes, permisos y comando seed_demo
│   └── reports/                # Plantilla HTML/CSS WeasyPrint, tareas Celery y endpoints PDF/Notify
├── frontend/
│   ├── Dockerfile              # Multi-stage build (node:20-alpine -> nginx:1.27-alpine)
│   ├── nginx.conf              # Configuración SPA interna y cabeceras de caché PWA
│   ├── package.json            # Dependencias React, TypeScript, Vite, Workbox y Dexie
│   ├── vite.config.ts          # Configuración de vite-plugin-pwa (Manifiesto + Workbox)
│   └── src/                    # Páginas, componentes, IndexedDB, API client y motor useSyncQueue
└── docs/                       # Documentación técnica del proyecto (esta carpeta)
```
