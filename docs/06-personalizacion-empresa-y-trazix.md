# Fase 9: Personalización de Datos de Empresa y Rebranding a TRAZIX

> Documentación técnica de la **Fase 9**: módulo de administración de identidad corporativa multi-tenant (nombre, logotipo, NIT/RFC, dirección, teléfono y correo) con propagación inmediata a la interfaz, favicon del navegador y los tres reportes PDF del sistema, junto con el rebranding visible de la aplicación a **TRAZIX**.

---

## 1. Archivos Creados y Modificados

### Backend

| Archivo | Acción | Propósito |
| :--- | :---: | :--- |
| `backend/logs/serializers.py` | Modificado | Se agregó `OrganizationLogoField` (validación de tamaño ≤ 2 MB, formato PNG/JPG/WEBP/SVG, verificación Pillow para raster y sanitización básica anti-XSS para SVG) y se amplió `OrganizationSerializer` con soporte para `remove_logo`, limpieza segura de logotipos reemplazados/eliminados y validación de campos editables. |
| `backend/logs/views.py` | Modificado | Se implementó `OrganizationView` (`GET`/`PATCH`) aislado a `request.user.organization` con `MultiPartParser`, `FormParser` y `JSONParser`, protegido por `IsAuthenticated`, `HasOrganization` e `IsOrganizationAdminOrReadOnly`. |
| `backend/logs/urls.py` | Modificado | Se registró la ruta principal `organization/` (`/api/v1/organization/`). |
| `backend/core/urls.py` | Modificado | Se expuso el alias directo `/api/organization/` apuntando a `OrganizationView`, manteniendo la convención `/api/v1/organization/` como ruta principal. |
| `backend/workshop/pdf_config.py` | Modificado | Se actualizó `get_workshop_company_info(organization)` para priorizar los valores guardados en `order.organization` (`name`, `tax_id`, `address`, `phone`, `email`) sobre settings/env y defaults estáticos, dejando estos últimos únicamente como fallback si un campo está vacío. |
| `backend/workshop/templates/workshop/workshop_order_pdf.html` | Modificado | Se agregó la marca **TRAZIX** al pie de página (`@bottom-left` y `.intake-sig-note`) y se verificó la renderización prioritaria del logo y datos de empresa. |
| `backend/reports/templates/reports/service_log_pdf.html` | Modificado | Se verificó el renderizado completo de `org_logo_uri`, `org.name`, `org.tax_id`, `org.address`, `org.phone` y `org.email`, actualizando el pie de página (`@bottom-left` y `.legal-note`) a **TRAZIX**. |
| `backend/reports/templates/reports/executive_report_pdf.html` | Modificado | Se verificó el renderizado de logo y metadatos de organización y se agregó la referencia **TRAZIX** tanto en `@bottom-left` como en la nota de cierre `.legal-note`. |
| `backend/logs/tests.py` | Modificado | Se agregó `test_organization_get_and_patch_permissions_logo_and_pdf_propagation` cubriendo `GET`/`PATCH`, control de permisos por rol (`ADMIN`, `TECHNICIAN`, `RECEPTION`), carga de PNG/SVG, rechazo de archivos inválidos y SVG inseguros, eliminación de logo, reflejo en `/api/v1/auth/me/` y propagación a los 3 PDFs. |

### Frontend

| Archivo | Acción | Propósito |
| :--- | :---: | :--- |
| `frontend/src/pages/OrganizationSettingsPage.tsx` | **Creado** | Pantalla exclusiva de `ADMIN` (`/organization`) diseñada bajo el sistema **Console** (`tokens.css`, `.surface-card`, modo claro/oscuro) con formulario de datos de empresa, cargador drag-and-drop de logotipo con validación de formato/tamaño, vista previa en vivo de barra superior + pestaña/favicon y sincronización inmediata con `AuthContext`. |
| `frontend/src/hooks/useDynamicFavicon.ts` | **Creado** | Hook reactivo que actualiza `<link rel="icon">`, `<link rel="apple-touch-icon">` y `document.title` con el logotipo y nombre de la organización autenticada, restaurando `/favicon.svg`, `/apple-touch-icon.png` y `TRAZIX` al quitar el logo o cerrar sesión. |
| `frontend/src/types/index.ts` | Modificado | Se añadió la interfaz `UpdateOrganizationPayload`. |
| `frontend/src/services/api.ts` | Modificado | Se agregaron `fetchOrganization()` y `updateOrganization()` (con selección automática de `multipart/form-data` o JSON) y etiquetas de error legibles para `tax_id` y `logo`. |
| `frontend/src/context/AuthContext.tsx` | Modificado | Se expuso `updateOrganization(organization)` para actualizar en tiempo real el estado global y `localStorage`, y se conectó `useDynamicFavicon(user?.organization)`. |
| `frontend/src/App.tsx` | Modificado | Se registró la ruta protegida `/organization` envuelta en `<AdminRoute>`. |
| `frontend/src/components/Layout.tsx` | Modificado | Se incorporó `OrgBrandMark` (logotipo dinámico con fallback al ícono de TRAZIX) junto al nombre de la empresa en el sidebar de escritorio y en la cabecera móvil, el enlace **Empresa** (`Settings`) en *Administración* (sidebar y menú móvil de Admin) y textos visibles actualizados a **TRAZIX**. |
| `frontend/src/pages/LoginPage.tsx` | Modificado | Rebranding del título principal y subtítulo a **TRAZIX**. |
| `frontend/index.html` | Modificado | Actualización de `<title>TRAZIX</title>` y `<meta name="description">`. |
| `frontend/vite.config.ts` | Modificado | Actualización del manifiesto PWA (`name: 'TRAZIX'`, `short_name: 'TRAZIX'` y `description`). |

---

## 2. Contrato del Endpoint de Organización

### Rutas disponibles

- **Principal (convención v1):** `GET / PATCH /api/v1/organization/`
- **Alias directo:** `GET / PATCH /api/organization/`

Ambas rutas operan estrictamente sobre `request.user.organization` (aislamiento multi-tenant sin exponer IDs de otras organizaciones).

### Matriz de permisos

| Rol | `GET` | `PATCH` |
| :--- | :---: | :---: |
| No autenticado | `401 Unauthorized` | `401 Unauthorized` |
| `ADMIN` (o superusuario) | `200 OK` | `200 OK` |
| `TECHNICIAN` | `200 OK` | `403 Forbidden` |
| `RECEPTION` | `200 OK` | `403 Forbidden` |

### Campos de respuesta (`GET` / `PATCH` / `GET /api/v1/auth/me/`)

```json
{
  "id": "uuid",
  "name": "TRAZIX Servicios Integrales S.A.",
  "tax_id": "TSI-998877-K",
  "phone": "+502 2200-1122",
  "email": "operaciones@trazix.demo",
  "address": "Zona 10, Edificio Torre Futura Nivel 5",
  "logo": "https://dominio/media/orgs/<org-id>/logos/<uuid>.png",
  "webhook_url": "",
  "created_at": "2026-12-17T22:00:00Z"
}
```

- Tanto `OrganizationView` como `MeView` (`/api/v1/auth/me/`) y `LoginView` (`/api/v1/auth/login/`) serializan con `context={"request": request}`, garantizando una URL absoluta y accesible para `organization.logo` (respetando `X-Forwarded-Host` y `X-Forwarded-Proto` detrás de Nginx).

### Manejo y validación de logotipo

- **Content-Types admitidos:** `multipart/form-data` (al subir/reemplazar/quitar logo) y `application/json` (actualizaciones de texto o `{"logo": null}`).
- **Formatos permitidos:** `.png`, `.jpg`, `.jpeg`, `.webp` (verificados con `PIL.Image.verify()`) y `.svg` (validado como UTF-8 con etiqueta `<svg>...</svg>` y rechazo de `<script>`, `javascript:`, `foreignObject` y manejadores `on*=`).
- **Tamaño máximo:** `2 MB` (`2,097,152` bytes).
- **Eliminación del logotipo:** enviar `remove_logo=true` (multipart o JSON) o `logo=null` / `logo=""`. Al reemplazar o eliminar un logotipo, el archivo anterior se borra del almacenamiento si existía.

---

## 3. Propagación en Tiempo Real y Reportes PDF

1. **Header y Sidebar (`Layout.tsx` + `AuthContext.tsx`):**
   - Al guardar en `/organization`, `OrganizationSettingsPage` invoca `updateOrganization(saved)` en `AuthContext`, actualizando simultáneamente el estado en memoria y el usuario persistido en `localStorage` (para sesiones offline).
   - `OrgBrandMark` renderiza `user.organization.logo` en el sidebar de escritorio y en la cabecera móvil junto a `user.organization.name`, con fallback automático al ícono de **TRAZIX** si no hay logotipo o si falla la carga de imagen.
2. **Favicon y título dinámicos (`useDynamicFavicon.ts`):**
   - Ejecutado dentro de `AuthProvider`, observa `user?.organization?.logo` y `user?.organization?.name`.
   - Cuando `logo` está presente, infiere el tipo MIME (`image/png`, `image/jpeg`, `image/webp`, `image/svg+xml`) y actualiza dinámicamente `<link rel="icon">` y `<link rel="apple-touch-icon">` en `document.head`, además de ajustar `document.title` a `<Nombre Empresa> — TRAZIX`.
   - Cuando se elimina el logo o el usuario cierra sesión, restaura `/favicon.svg`, `/apple-touch-icon.png` y `<title>TRAZIX</title>`.
3. **Propagación a los 3 reportes PDF (WeasyPrint):**
   - **Boleta de Orden de Taller (`backend/workshop/pdf_config.py`, `workshop_order_pdf.html`):** `get_workshop_company_info(order.organization)` ahora prioriza los valores de `Organization` (`name`, `tax_id`, `address`, `phone`, `email`) sobre variables de entorno/settings y defaults estáticos; el logo (`org_logo_uri`) se resuelve directamente desde `order.organization.logo` en disco (`file://`). Pie de página actualizado con **TRAZIX**.
   - **Acta de Bitácora (`backend/reports/templates/reports/service_log_pdf.html`):** Muestra `org_logo_uri`, `org.name`, `org.tax_id`, `org.address`, `org.phone` y `org.email`. Pie de página y nota legal actualizados con **TRAZIX**.
   - **Reporte Ejecutivo (`backend/reports/templates/reports/executive_report_pdf.html`):** Muestra `org_logo_uri`, `org.name`, `org.tax_id`, `org.address`, `org.phone` y `org.email`. Pie de página (`@bottom-left`) y nota de pie (`.legal-note`) actualizados con **TRAZIX**.

---

## 4. Rebranding Visible a TRAZIX (Sin Cambios de Infraestructura)

Cambios aplicados únicamente a textos visibles, metadatos del navegador, manifiesto PWA, PDFs y documentación:

- `frontend/index.html`: `<title>TRAZIX</title>` y `<meta name="description">` actualizada.
- `frontend/vite.config.ts`: `manifest.name = 'TRAZIX'`, `manifest.short_name = 'TRAZIX'` y `manifest.description` actualizada.
- `frontend/src/pages/LoginPage.tsx`: encabezado `TRAZIX` y subtítulo `Operación técnica en sitio y taller`.
- `frontend/src/components/Layout.tsx`: fallback de nombre de organización a `TRAZIX` y subtítulos del sidebar con marca `TRAZIX`.
- Plantillas PDF (`workshop_order_pdf.html`, `service_log_pdf.html`, `executive_report_pdf.html`): referencias de pie de página a **TRAZIX**.

**Confirmación de seguridad de despliegue:** No se renombraron servicios de `docker-compose.yml`, ni volúmenes Docker, ni la base de datos (`bitacora`), ni claves de `localStorage`, ni el nombre del repositorio/carpeta raíz (`bitacora-pwa`).

---

## 5. Evidencia de Validación

### 5.1 Suite de pruebas Backend (`logs`, `reports`, `workshop`)

Comando ejecutado:

```bash
docker compose exec -T backend python manage.py test logs reports workshop -v 2
```

Resultado: **27 tests ejecutados — 0 fallos, 0 errores (`OK` en 45.748s)**, incluyendo:
- `test_organization_get_and_patch_permissions_logo_and_pdf_propagation (logs.tests.BitacoraAPITests)` ... `ok`
- Todos los tests existentes de `logs` (12), `reports` (4) y `workshop` (11) ... `ok`

### 5.2 Build de producción Frontend (TypeScript + Vite + PWA)

Comando ejecutado:

```bash
docker compose build frontend
```

Resultado: **0 errores de TypeScript (`tsc -b`) ni de empaquetado (`vite build`)**:

```text
 => [builder 6/6] RUN npm run build                                       14.7s
 => [stage-1 3/3] COPY --from=builder /app/dist /usr/share/nginx/html      0.0s
[+] build 1/1
 ✔ Image bitacora-pwa-frontend Built                                       15.2s
```

### 5.3 Resumen de cambios (`git diff --stat`)

```text
 backend/core/urls.py                               |   3 +
 backend/logs/serializers.py                        | 123 +++++++++++
 backend/logs/tests.py                              | 224 +++++++++++++++++++++
 backend/logs/urls.py                               |   2 +
 backend/logs/views.py                              |  36 ++++
 .../templates/reports/executive_report_pdf.html    |  13 +-
 .../reports/templates/reports/service_log_pdf.html |   4 +-
 backend/workshop/pdf_config.py                     |  33 +--
 .../templates/workshop/workshop_order_pdf.html     |   4 +-
 frontend/index.html                                |   4 +-
 frontend/src/App.tsx                               |   9 +
 frontend/src/components/Layout.tsx                 | 111 +++++++---
 frontend/src/context/AuthContext.tsx               |  18 +-
 frontend/src/pages/LoginPage.tsx                   |   4 +-
 frontend/src/services/api.ts                       |  52 ++++-
 frontend/src/types/index.ts                        |  10 +
 frontend/vite.config.ts                            |   6 +-
 17 files changed, 596 insertions(+), 60 deletions(-)
```

Archivos nuevos (untracked):
- `frontend/src/hooks/useDynamicFavicon.ts`
- `frontend/src/pages/OrganizationSettingsPage.tsx`
- `docs/06-personalizacion-empresa-y-trazix.md`
