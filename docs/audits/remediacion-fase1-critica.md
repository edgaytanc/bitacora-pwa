# Remediación Fase 1 — Correcciones Críticas de Funcionalidad, Integridad y Permisos (TRAZIX)

**Fecha de ejecución:** 17 de diciembre de 2026  
**Rama:** `feat/workshop-module`  
**Documento fuente:** `docs/audits/trazix_full_ux_functional_audit.md` (Plan de Remediación — Fase 1)  
**Alcance cubierto:** **20 / 20 hallazgos** (`7` Críticos, `11` Altos, `2` Medios).

---

## 1. Resumen Ejecutivo de Remediación

Se completaron las 20 remediaciones asignadas a la **Fase 1**, cerrando los vectores críticos de seguridad (Stored XSS/SSRF vía logotipos SVG, LFI/SSRF en WeasyPrint, exposición y SSRF en `webhook_url`, CSV Injection, política de contraseñas y revocación JWT), imponiendo la máquina de estados e inmutabilidad real en backend para Órdenes de Taller (`DELIVERED`/`CANCELLED`) y Bitácoras (`CLOSED`), aislando los correlativos de Taller por organización, y eliminando los bugs críticos de pérdida de datos y contratos en campo/recepción/offline.

- **Migraciones aplicadas:** `workshop.0003_alter_workshoporder_barcode_value_and_more` y `token_blacklist` (`0001`..`0013`). `makemigrations --check --dry-run` → `No changes detected`.
- **Suite de pruebas Backend:** `34 / 34` pruebas aprobadas (**100% verde**, `0` fallos, `0` errores, `0` warnings).
- **Build de producción Frontend:** `docker compose build frontend` (`tsc -b && vite build`) → **0 errores**.
- **Configuración Nginx:** `nginx -t` → **syntax ok / test successful**.

---

## 2. Tabla de Archivos Modificados y Creados (Fase 1)

| Archivo | Acción | IDs Cubiertos | Resumen de cambios |
| :--- | :---: | :--- | :--- |
| `backend/core/security.py` | **Creado** | `CRIT-02`, `CRIT-07`, `HIGH-18` | `SafeMediaURLFetcher` (WeasyPrint 70+), `validate_safe_webhook_url` (anti-SSRF + DNS) y `escape_css_string`. |
| `backend/core/settings.py` | Modificado | `MED-06` | Habilitado `rest_framework_simplejwt.token_blacklist` y `BLACKLIST_AFTER_ROTATION = True`. |
| `backend/core/auth.py` | Modificado | `MED-06` | Nuevo `LogoutView` (`POST /api/v1/auth/logout/`) y helper `revoke_user_tokens(user)`. |
| `backend/core/urls.py` | Modificado | `MED-06` | Registro de ruta `api/v1/auth/logout/`. |
| `nginx/default.conf` | Modificado | `CRIT-07` | Header `X-Content-Type-Options: nosniff` en `/media/` y CSP `sandbox` estricto para `*.svg` (bloques HTTP y HTTPS). |
| `backend/logs/serializers.py` | Modificado | `CRIT-07`, `HIGH-18`, `HIGH-19` | `OrganizationLogoField` raster-only (`PNG`/`JPG`/`WEBP`) re-codificado con Pillow; `OrganizationPublicSerializer` (sin `webhook_url` en `/auth/me/`); ocultamiento y validación SSRF de `webhook_url`; `validate_password()` en creación y reset de contraseñas. |
| `backend/logs/views.py` | Modificado | `HIGH-14`, `HIGH-19`, `HIGH-22`, `MED-06` | `ProtectedError → 409 Conflict` en `ClientViewSet.destroy()`; bloqueo `409 Conflict` para `POST` upsert, `PUT`/`PATCH`/`DELETE`, `upload-photo` y `upload-signature` en `ServiceLog` `CLOSED`; revocación de refresh tokens al desactivar o restablecer contraseña + `target_user` en contexto de `UserResetPasswordSerializer`. |
| `backend/reports/views.py` | Modificado | `HIGH-19` | Helper `_sanitize_csv_cell` anteponiendo `'` a celdas iniciadas con `=`, `+`, `-`, `@`, `\t`, `\r` en `ExecutiveReportView`. |
| `backend/reports/tasks.py` | Modificado | `CRIT-02`, `CRIT-07`, `HIGH-18` | `url_fetcher=safe_weasyprint_url_fetcher`, `pdf_footer_left` con `escape_css_string`, validación SSRF previa a `requests.post(..., allow_redirects=False)`. |
| `backend/reports/templates/reports/service_log_pdf.html` | Modificado | `CRIT-02` | Reemplazo de `|escapejs` en `@page @bottom-left` por `pdf_footer_left`. |
| `backend/reports/templates/reports/executive_report_pdf.html` | Modificado | `CRIT-02` | Reemplazo de `|escapejs` en `@page @bottom-left` por `pdf_footer_left`. |
| `backend/workshop/models.py` | Modificado | `CRIT-03`, `MED-09` | Reemplazo de `unique=True` global por `UniqueConstraint` por `organization` en `sequence_number`, `order_number` y `barcode_value` con agregado filtrado por `organization_id` bajo lock transaccional; actualización de `updated_at` en `recalculate_total()`; limpieza de archivos huérfanos en `post_delete` (`on_commit`). |
| `backend/workshop/migrations/0003_alter_workshoporder_barcode_value_and_more.py` | **Creado** | `CRIT-03` | Migración de constraints únicos por organización en `WorkshopOrder`. |
| `backend/workshop/serializers.py` | Modificado | `CRIT-01`, `HIGH-06`, `HIGH-07`, `HIGH-08`, `MED-09` | Límites de tamaño en `WorkshopBase64OrImageField` (5 MB fotos, 1 MB firmas); validación de desbordamiento `max_digits=12` en `WorkshopOrderItemSerializer`; `status`/`delivered_*`/`delivery_signature` en `read_only_fields` e `intake_signature` inmutable en edición; restricción de reasignación de técnico para no-admin/no-recepción; soporte de conteos anotados en lista. |
| `backend/workshop/views.py` | Modificado | `CRIT-01`, `HIGH-06`, `HIGH-08`, `MED-09` | Máquina de estados y bloqueo `409 Conflict` en `DELIVERED`/`CANCELLED` para orden/ítems/fotos; reapertura restringida a `ADMIN` con `notes` obligatorio y limpieza de entrega previa; `get_queryset()` optimizado en `list` con `Count` annotations sin prefetch de `status_history`; soporte `?include_password=1` en PDF. |
| `backend/workshop/pdf.py` | Modificado | `CRIT-02`, `CRIT-07`, `HIGH-07`, `MED-09` | `escape_css_string` (`pdf_footer_left`), `safe_weasyprint_url_fetcher`, atribución exclusiva a `order.assigned_technician` (`"Sin asignar"`), `received_by_name`, enmascarado de `device_password` por defecto (`"Registrada (uso interno)"`) y uso de `computed_total`. |
| `backend/workshop/templates/workshop/workshop_order_pdf.html` | Modificado | `CRIT-02`, `HIGH-07`, `MED-09` | Uso de `pdf_footer_left` en `@page`, `received_by_name` en encabezado y `device_password_display`. |
| `backend/logs/tests.py` | Modificado | `CRIT-07`, `HIGH-14`, `HIGH-18`, `HIGH-19`, `HIGH-22`, `MED-06` | Actualización de prueba SVG y 4 nuevas pruebas de regresión de Fase 1. |
| `backend/reports/tests.py` | Modificado | `HIGH-18`, `HIGH-19` | Nueva prueba de saneamiento CSV Injection y bloqueo SSRF en webhook. |
| `backend/workshop/tests.py` | Modificado | `CRIT-01..03`, `HIGH-06`, `HIGH-07`, `MED-09` | 2 nuevas pruebas integrales de máquina de estados, bloqueos `409`, correlativos multi-tenant, escape CSS, enmascarado de PIN, overflow numérico, límites base64 y permisos de técnico. |
| `frontend/src/services/api.ts` | Modificado | `HIGH-01`, `HIGH-14`, `MED-06` | Interceptor 401: preserva sesión ante `5xx`/red y expulsa si falta `refresh` o backend responde `400`/`401`/`403`; nuevos `logoutRequest` y `patchServiceLogStatus`. |
| `frontend/src/db/indexedDb.ts` | Modificado | `HIGH-02` | `clearMediaCache()` (`caches.delete('media-cache')`) invocado en `clearOfflineData()` y nuevo `clearFieldOfflineData()` para degradaciones de rol. |
| `frontend/src/context/AuthContext.tsx` | Modificado | `HIGH-02`, `MED-06` | Sincronización multi-pestaña vía evento `storage`; purga de tablas de campo y `media-cache` ante cambio de organización o degradación de rol en `fetchMe`; llamada best-effort a `/auth/logout/` en `logout()`. |
| `frontend/src/components/Layout.tsx` | Modificado | `HIGH-02` | Logout limpio con `0` pendientes y `0` borradores ejecuta `logout(true)`; advertencia explícita de purga ante cambio de cuenta cuando existen pendientes. |
| `frontend/src/components/SyncStatusBadge.tsx` | Modificado | `HIGH-03` | Exposición visual y banner `role="alert"` con reintento para `lastPullError`; vista compacta y sin consultas de bitácoras/asignaciones para `RECEPTION`. |
| `frontend/src/hooks/useSyncQueue.ts` | Modificado | `HIGH-03`, `HIGH-14` | Subida de fotos y firma antes de cerrar bitácoras `CLOSED` (`PATCH { status: 'CLOSED' }`); guard `if (clientsOnly) return 'not_found';` en `syncSingleLog`/`syncSingleAssignment`. |
| `frontend/src/pages/OrganizationSettingsPage.tsx` | Modificado | `CRIT-07` | Alineación de `accept`, validaciones y copy de logotipos a formatos raster seguros (`PNG`, `JPG`, `WEBP`). |
| `frontend/src/services/workshopApi.ts` | Modificado | `HIGH-08` | `fetchAllWorkshopOrders` devuelve `{ items, complete, totalCount }`. |
| `frontend/src/features/workshop/useWorkshopBoard.ts` | Modificado | `HIGH-08` | Estado `ordersTruncated` y `totalServerCount` propagados al tablero. |
| `frontend/src/pages/WorkshopBoardPage.tsx` | Modificado | `HIGH-08` | Banner informativo `role="status"` cuando el tablero supera el tope de paginación local. |
| `frontend/src/pages/WorkshopOrderDetailPage.tsx` | Modificado | `CRIT-01`, `CRIT-04`, `HIGH-08` | Bloqueo de edición/entrega en `CANCELLED`; retorno `{ uploadedIds, failedCount }` en subida de fotos; `loadOrder` retorna `boolean` evitando sobrescribir errores de refresco con banner `'ok'`. |
| `frontend/src/features/workshop/detail/WorkshopPhotoGallerySection.tsx` | Modificado | `CRIT-04` | Conservación de fotos fallidas en `pendingPhotos` y cierre del cargador solo cuando `failedCount === 0`. |
| `frontend/src/features/workshop/detail/WorkshopSignaturesSection.tsx` | Modificado | `CRIT-01` | Ocultación del flujo de entrega/firma en `CANCELLED` con aviso explícito. |
| `frontend/src/features/workshop/detail/WorkshopOrderSidebar.tsx` | Modificado | `CRIT-01` | Bloqueo del selector de estado en órdenes terminales para no-admin; opciones válidas de reapertura y motivo obligatorio para `ADMIN`. |
| `frontend/src/features/workshop/detail/WorkshopEquipmentCard.tsx` | Modificado | `HIGH-07` | Inyección de técnico actual inactivo/ajeno en opciones y restricción de reasignación a `ADMIN`/`RECEPTION` (o auto-asignación si `null`). |
| `frontend/src/features/workshop/detail/WorkshopItemsTable.tsx` | Modificado | `HIGH-06` | `noValidate`, parseo estricto de separadores de miles (`1,250.00`), rechazo de precio vacío en edición inline y validación de tope superior `9,999,999,999.99`. |
| `frontend/src/utils/assignmentStatus.ts` | **Creado** | `HIGH-16` | Helper compartido `markAssignmentInProgressOfflineFirst`. |
| `frontend/src/features/dashboard/NextAssignmentCard.tsx` | Modificado | `HIGH-16` | Transición offline-first `PENDING → IN_PROGRESS` al iniciar bitácora desde el Dashboard. |
| `frontend/src/features/service-log-wizard/useServiceLogWizard.ts` | Modificado | `CRIT-05`, `HIGH-16` | Migración transaccional de borrador `'new'` ↔ `'assignment:<id>'` + sincronización de URL, fallback de recuperación y limpieza de huérfano `'new'`; marcado `IN_PROGRESS` al vincular en Paso 1. |
| `frontend/src/hooks/useAssignments.ts` | Modificado | `CRIT-06`, `HIGH-16` | Uso de `fetchOrganizationTechnicians` (`/api/v1/technicians/`), filtro defensivo `u.role !== 'RECEPTION'` y reutilización de `markAssignmentInProgressOfflineFirst`. |
| `frontend/src/components/assignments/AssignmentFormModal.tsx` | Modificado | `CRIT-06` | Filtro defensivo de `RECEPTION` y mapeo explícito de los 3 roles. |
| `frontend/src/components/CameraCapture.tsx` | Modificado | `HIGH-16` | Uso de `photosRef.current` al cerrar compresión (evitando sobrescribir/resucitar fotos) y gestión de `ObjectURL` movida a `useEffect`. |

---

## 3. Detalle de Solución por Hallazgo (20 / 20 IDs)

### Críticos (7 / 7)

1. **`CRIT-01` — Máquina de estados y bloqueo `409 Conflict` en Taller (`DELIVERED`/`CANCELLED`):**
   - En `WorkshopOrderDetailSerializer` se marcaron `status`, `delivered_at`, `delivered_to_name` y `delivery_signature` como `read_only_fields`, e `intake_signature` como de solo lectura en actualizaciones (`self.instance is not None`).
   - En `WorkshopOrderViewSet`, `WorkshopOrderItemViewSet` y `WorkshopOrderPhotoViewSet` se rechazan con `409 Conflict` todas las mutaciones sobre órdenes en `DELIVERED` o `CANCELLED`.
   - En `change_status` se impuso `WORKSHOP_STATUS_TRANSITIONS`: se prohíben `CANCELLED → DELIVERED` y `DELIVERED → CANCELLED` (`409`); la reapertura desde estados terminales queda restringida a `ADMIN` (`403` para otros roles) con `notes` obligatorio (`400`) y limpia `delivered_at`, `delivered_to_name` y `delivery_signature` (eliminando el archivo previo `on_commit`) al reabrir desde `DELIVERED`.
   - En frontend (`WorkshopOrderDetailPage`, `WorkshopSignaturesSection`, `WorkshopOrderSidebar`), se bloquea edición y entrega en `CANCELLED` y se bloquea el selector de estado para no-admin en órdenes terminales.

2. **`CRIT-02` — Escape CSS válido en `@page` del PDF:**
   - Se implementó `escape_css_string()` en `backend/core/security.py` (elimina saltos de línea/caracteres de control y escapa `\`, `"`, `'`, `<`, `>` sin emitir secuencias JS `\uXXXX`).
   - Se reemplazó `|escapejs` en `workshop_order_pdf.html`, `service_log_pdf.html` y `executive_report_pdf.html` por `pdf_footer_left` pre-escapado en `workshop/pdf.py` y `reports/tasks.py`.

3. **`CRIT-03` — Correlativo de Taller aislado por organización:**
   - Se removió `unique=True` global en `sequence_number`, `order_number` y `barcode_value` y se añadieron `UniqueConstraint` compuestos por `organization` (migración `workshop/migrations/0003_alter_workshoporder_barcode_value_and_more.py`).
   - En `WorkshopOrder.save()` se filtra `WorkshopOrder.objects.filter(organization_id=self.organization_id).aggregate(Max("sequence_number"))` dentro de `transaction.atomic()` con `Organization.objects.select_for_update().get(pk=self.organization_id)`.

4. **`CRIT-04` — Conservación de fotos fallidas en Taller ante fallo parcial:**
   - Se cambió el contrato de `onUploadPhotos` para devolver `{ uploadedIds: string[]; failedCount: number }`.
   - `WorkshopPhotoGallerySection` filtra únicamente las subidas exitosamente (`!uploadedSet.has(item.id)`) y solo limpia/cierra el cargador cuando `failedCount === 0`, conservando las fotos fallidas listas para reintento.

5. **`CRIT-05` — Integridad de borrador `'new'` ↔ `'assignment:<id>'` en `/new`:**
   - En `useServiceLogWizard.ts`, `selectPendingAssignment` migra transaccionalmente el borrador en Dexie a `assignment:<id>`, elimina `'new'` y actualiza la URL con `navigate('/new?assignment=...', { replace: true })`; `unlinkManualAssignment` realiza la migración inversa a `'new'`.
   - Al hidratar el wizard, si `getServiceLogDraft(draftKey)` no existe con `assignmentParam`, busca y migra cualquier borrador heredado bajo `'new'` con `assignmentId === assignmentParam`.
   - Al guardar exitosamente la bitácora, elimina tanto `draftKey` como cualquier `'new'` residual asociado a la misma asignación.

6. **`CRIT-06` — Exclusión de rol `RECEPTION` en `/assignments`:**
   - `useAssignments.ts` migró las 3 llamadas de `fetchOrganizationUsers` a `fetchOrganizationTechnicians` (`/api/v1/technicians/`) con filtro defensivo `u.role !== 'RECEPTION'` en `activeTechnicians` y `techFilterOptions`.
   - `AssignmentFormModal.tsx` filtra `RECEPTION` y mapea explícitamente las 3 etiquetas de rol (`Admin`, `Recepción`, `Técnico`).

7. **`CRIT-07` — Cierre de Stored XSS/SSRF de logotipos `.svg`, Nginx y WeasyPrint:**
   - `OrganizationLogoField` ahora acepta únicamente `PNG`, `JPG/JPEG` y `WEBP` (≤ 2 MB, ≤ 4096×4096px) y re-codifica la imagen con Pillow en un `ContentFile` limpio, eliminando metadatos y cualquier payload incrustado. `OrganizationSettingsPage.tsx` fue alineado a estos 3 formatos.
   - `nginx/default.conf` añade `X-Content-Type-Options: nosniff` en `/media/` y un bloque `location ~* ^/media/.*\.svg$` con `Content-Security-Policy: "default-src 'none'; style-src 'unsafe-inline'; sandbox"` como defensa en profundidad.
   - `SafeMediaURLFetcher` (subclase de `weasyprint.URLFetcher` compatible con WeasyPrint 70) se integró en `reports/tasks.py` y `workshop/pdf.py`, permitiendo solo `file://` resueltos dentro de `settings.MEDIA_ROOT` y `data:image/...` locales.

### Altos (11 / 11)

8. **`HIGH-01` — Resiliencia del interceptor JWT 401:**
   - En `frontend/src/services/api.ts`, si falta `refreshToken` se dispara `notifyAuthExpired()` para evitar bucles zombi 401; en el `catch` del refresh solo se expira la sesión ante HTTP `400`, `401` o `403`, preservando la sesión ante `5xx` o caídas de red.

9. **`HIGH-02` — Limpieza de datos locales en logout, cambio de cuenta y degradación de rol:**
   - `clearOfflineData()` ahora borra también `caches.delete('media-cache')`.
   - `Layout.tsx` ejecuta `logout(true)` automáticamente cuando `pendingCount === 0` y `db.serviceLogDrafts.count() === 0`, y advierte en el modal de logout que otra cuenta purgará los pendientes locales.
   - `AuthContext.tsx` detecta cambios de organización o degradación de rol en `fetchMe` (ej. `ADMIN → TECHNICIAN` o `→ RECEPTION`) y limpia tablas de campo + `media-cache` mediante `clearFieldOfflineData()`.

10. **`HIGH-03` — Visibilidad de `lastPullError` y adaptación `RECEPTION` en `SyncStatusBadge`:**
    - `SyncStatusBadge.tsx` consume `lastPullError`, refleja estado de error en el badge y muestra un banner `role="alert"` con botón `"Reintentar"` dentro del drawer (sin decir `"Todo sincronizado"` ante fallo de descarga).
    - Para `RECEPTION`, renderiza un indicador compacto de red/catálogo sin drawer de bitácoras y sin consultar `db.serviceLogs`/`db.serviceAssignments`; `useSyncQueue.ts` agrega `if (clientsOnly) return 'not_found';` en `syncSingleLog` y `syncSingleAssignment`.

11. **`HIGH-06` — Desbordamiento numérico en ítems y parseo estricto de montos:**
    - `WorkshopOrderItemSerializer.validate()` valida que `subtotal` y el total acumulado de la orden no superen `9,999,999,999.99` (`400 Bad Request` en lugar de HTTP 500).
    - `WorkshopItemsTable.tsx` agrega `noValidate`, `parseStrictNonNegativeNumber` (soporta `1,250.00` sin truncarlo a `1.25`), exige `editPrice.trim() !== ''` en edición inline y valida tope superior antes de enviar.

12. **`HIGH-07` — Atribución de técnico en PDF y selector de técnico en Taller:**
    - `workshop/pdf.py` usa exclusivamente `order.assigned_technician` con fallback `"Sin asignar"` y expone `received_by_name` por separado.
    - `WorkshopEquipmentCard.tsx` inyecta al técnico actual si está inactivo/ausente, y restringe la reasignación a `ADMIN`/`RECEPTION` (o auto-asignación si estaba sin asignar), espejado en `WorkshopOrderDetailSerializer.validate_assigned_technician`.

13. **`HIGH-08` — Optimización de `list`, indicador de truncado y refresco seguro en Taller:**
    - `WorkshopOrderViewSet.get_queryset()` evita prefetchear `items` y `status_history__changed_by` en `list`, usando `Count` annotations (`annotated_items_count`, `annotated_photos_count`) con `.order_by("-created_at")`.
    - `fetchAllWorkshopOrders` retorna `{ items, complete, totalCount }` y `WorkshopBoardPage.tsx` muestra un banner de aviso cuando `!complete`.
    - `loadOrder` en `WorkshopOrderDetailPage.tsx` devuelve `boolean` y muestra aviso informativo si falla el refresco tras guardar un ítem o foto, evitando pisar el error con banner `'ok'`.

14. **`HIGH-14` — Inmutabilidad de bitácoras `CLOSED` y orden de subida offline:**
    - `ServiceLogViewSet` rechaza con `409 Conflict` cualquier `POST` upsert, `PUT`, `PATCH`, `DELETE`, `upload-photo` o `upload-signature` sobre una bitácora `CLOSED`.
    - `useSyncQueue.ts` detecta cuando una bitácora local `CLOSED` tiene fotos/firma pendientes: realiza el upsert inicial como `SIGNED`/`SYNCED`, sube fotos y firma, y cierra al final vía `PATCH { status: 'CLOSED' }`.

15. **`HIGH-16` — Race condition en `CameraCapture` y marcado `IN_PROGRESS` desde Dashboard/Wizard:**
    - `CameraCapture.tsx` usa `photosRef.current` al aplicar resultados tras la compresión asíncrona y gestiona `ObjectURL`s exclusivamente dentro de `useEffect`.
    - Se extrajo `markAssignmentInProgressOfflineFirst` en `frontend/src/utils/assignmentStatus.ts` y se conectó en `NextAssignmentCard.tsx`, `useServiceLogWizard.ts` (Paso 1) y `useAssignments.ts`.

16. **`HIGH-18` — Privacidad y protección SSRF en `webhook_url`:**
    - `UserMeSerializer` usa `OrganizationPublicSerializer` (sin `webhook_url`) y `OrganizationSerializer.to_representation` oculta `webhook_url` cuando `not is_org_admin(request.user)`.
    - `validate_safe_webhook_url` exige HTTPS en producción, bloquea hostnames internos/sin dominio e IPs privadas/loopback/link-local (literales y resueltas vía DNS) tanto en `OrganizationSerializer.validate_webhook_url` como antes de `requests.post(..., allow_redirects=False)` en `reports/tasks.py`.

17. **`HIGH-19` — Saneamiento anti CSV Injection y política de contraseñas:**
    - `ExecutiveReportView` sanitiza todas las celdas de texto con `_sanitize_csv_cell` (`'`).
    - `OrganizationUserCreateSerializer` y `UserResetPasswordSerializer` invocan `django.contrib.auth.password_validation.validate_password()` con el usuario correspondiente.

18. **`HIGH-22` — Manejo de `ProtectedError` en `DELETE /api/v1/clients/{id}/`:**
    - `ClientViewSet.destroy()` captura `ProtectedError` y responde `409 Conflict` con un mensaje claro recomendando desactivar el cliente, evitando HTTP 500 y preservando `403` para `RECEPTION`.

### Medios (2 / 2)

19. **`MED-06` — Sincronización multi-pestaña y revocación JWT (`token_blacklist`):**
    - Habilitado `rest_framework_simplejwt.token_blacklist` con `BLACKLIST_AFTER_ROTATION = True`, nuevo endpoint `POST /api/v1/auth/logout/` invocado best-effort en `AuthContext.logout()`, y revocación automática de `OutstandingToken` al desactivar usuario o ejecutar `reset-password`.
    - `AuthProvider` escucha eventos `window.addEventListener('storage')` sobre `bitacora_access_token`, `bitacora_refresh_token` y `bitacora_user` para sincronizar cierres y cambios de cuenta entre pestañas.

20. **`MED-09` — Privacidad de PIN en PDF, higiene de archivos y `updated_at` en Taller:**
    - `workshop/pdf.py` enmascara `device_password` como `"Registrada (uso interno)"` por defecto (exponiéndolo solo con `?include_password=1`), y usa `computed_total`.
    - Señales `post_delete` (`on_commit`) en `WorkshopOrderPhoto` y `WorkshopOrder` eliminan archivos físicos en disco al borrar registros.
    - `WorkshopBase64OrImageField` impone límites de tamaño antes y después de decodificar (5 MB fotos, 1 MB firmas).
    - `WorkshopOrder.recalculate_total()` actualiza `updated_at=timezone.now()`.

---

## 4. Migraciones Creadas y Aplicadas

### Migración creada
- `backend/workshop/migrations/0003_alter_workshoporder_barcode_value_and_more.py`:
  - `AlterField` en `barcode_value`, `order_number` y `sequence_number` (remoción de `unique=True` global).
  - `AddConstraint`: `unique_workshop_seq_per_org`, `unique_workshop_order_number_per_org` y `unique_workshop_barcode_per_org`.

### Evidencia de ejecución (`migrate` y verificación)
```text
$ docker compose exec -T backend python manage.py migrate
Operations to perform:
  Apply all migrations: admin, auth, contenttypes, logs, sessions, token_blacklist, workshop
Running migrations:
  Applying token_blacklist.0001_initial... OK
  Applying token_blacklist.0002_outstandingtoken_jti_hex... OK
  Applying token_blacklist.0003_auto_20171017_2007... OK
  Applying token_blacklist.0004_auto_20171017_2013... OK
  Applying token_blacklist.0005_remove_outstandingtoken_jti... OK
  Applying token_blacklist.0006_auto_20171017_2113... OK
  Applying token_blacklist.0007_auto_20171017_2214... OK
  Applying token_blacklist.0008_migrate_to_bigautofield... OK
  Applying token_blacklist.0010_fix_migrate_to_bigautofield... OK
  Applying token_blacklist.0011_linearizes_history... OK
  Applying token_blacklist.0012_alter_outstandingtoken_user... OK
  Applying token_blacklist.0013_alter_blacklistedtoken_options_and_more... OK
  Applying workshop.0003_alter_workshoporder_barcode_value_and_more... OK

$ docker compose exec -T backend python manage.py makemigrations --check --dry-run
No changes detected
```

---

## 5. Evidencia Exacta de Validación

### 5.1 Suite de Pruebas Backend (34 / 34 OK)
```text
$ docker compose exec -T backend python manage.py test logs reports workshop -v 2
Found 34 test(s).
System check identified no issues (0 silenced).
test_admin_user_management_and_technician_forbidden (logs.tests.BitacoraAPITests) ... ok
test_auth_login_refresh_and_me (logs.tests.BitacoraAPITests) ... ok
test_client_crud_and_role_permissions (logs.tests.BitacoraAPITests) ... ok
test_idempotent_post_and_put_service_log (logs.tests.BitacoraAPITests) ... ok
test_multitenant_isolation (logs.tests.BitacoraAPITests) ... ok
test_organization_get_and_patch_permissions_logo_and_pdf_propagation (logs.tests.BitacoraAPITests) ... ok
test_phase1_client_delete_protected_returns_409_and_closed_log_is_immutable (logs.tests.BitacoraAPITests) ... ok
test_phase1_password_validators_jwt_logout_and_revocation (logs.tests.BitacoraAPITests) ... ok
test_phase1_security_webhook_ssrf_and_visibility (logs.tests.BitacoraAPITests) ... ok
test_phase1_weasyprint_url_fetcher_restricts_to_media_root (logs.tests.BitacoraAPITests) ... ok
test_reception_role_permissions_and_technician_exclusion (logs.tests.BitacoraAPITests) ... ok
test_reverse_proxy_headers_media_urls_localhost_and_production (logs.tests.BitacoraAPITests) ... ok
test_role_differentiation_service_logs_visibility_and_filters (logs.tests.BitacoraAPITests) ... ok
test_seed_demo_command_is_idempotent (logs.tests.BitacoraAPITests) ... ok
test_service_assignments_permissions_visibility_and_log_link (logs.tests.BitacoraAPITests) ... ok
test_upload_photos_and_signature (logs.tests.BitacoraAPITests) ... ok
test_executive_report_permissions_and_exports (reports.tests.ReportsModuleTests) ... ok
test_pdf_endpoint_enforces_technician_ownership_and_allows_admin (reports.tests.ReportsModuleTests) ... ok
test_phase1_csv_injection_sanitization_and_ssrf_webhook_guard (reports.tests.ReportsModuleTests) ... ok
test_process_closed_service_log_generates_pdf_sends_email_and_calls_webhook (reports.tests.ReportsModuleTests) ... ok
test_service_log_pdf_endpoint_returns_valid_pdf_and_enforces_tenant (reports.tests.ReportsModuleTests) ... ok
test_code128_barcode_svg_generation (workshop.tests.WorkshopAPITests) ... ok
test_create_order_and_automatic_correlative_and_barcode (workshop.tests.WorkshopAPITests) ... ok
test_filters_and_search_on_orders_list (workshop.tests.WorkshopAPITests) ... ok
test_items_crud_recalculates_total_amount (workshop.tests.WorkshopAPITests) ... ok
test_order_pdf_endpoint_renders_valid_pdf_and_enforces_permissions (workshop.tests.WorkshopAPITests) ... ok
test_permissions_roles_and_multi_tenant_isolation (workshop.tests.WorkshopAPITests) ... ok
test_phase1_per_org_sequence_pdf_css_escape_password_mask_and_overflow (workshop.tests.WorkshopAPITests) ... ok
test_phase1_state_machine_locks_reopen_and_read_only_fields (workshop.tests.WorkshopAPITests) ... ok
test_photos_upload_delete_and_cover_photo_in_kanban_list (workshop.tests.WorkshopAPITests) ... ok
test_reception_role_workshop_permissions_matrix (workshop.tests.WorkshopAPITests) ... ok
test_status_change_creates_history_and_handles_delivery (workshop.tests.WorkshopAPITests) ... ok
test_technical_diagnosis_and_resolution_notes_crud_and_pdf (workshop.tests.WorkshopAPITests) ... ok
test_workshop_orders_summary_endpoint_by_role_and_tenant (workshop.tests.WorkshopAPITests) ... ok

----------------------------------------------------------------------
Ran 34 tests in 61.904s

OK
```

### 5.2 Build de Producción Frontend y Validación Nginx
```text
$ docker compose build frontend
 => [builder 6/6] RUN npm run build                                       18.2s
 => [stage-1 3/3] COPY --from=builder /app/dist /usr/share/nginx/html      0.0s
 ✔ Image bitacora-pwa-frontend Built                                       19.0s

$ docker compose exec -T nginx nginx -t
nginx: the configuration file /etc/nginx/nginx.conf syntax is ok
nginx: configuration file /etc/nginx/nginx.conf test is successful
```

### 5.3 Resumen `git diff --stat` (estado de trabajo acumulado en la rama)
```text
 backend/core/auth.py                               |  51 +++
 backend/core/settings.py                           |   3 +-
 backend/core/urls.py                               |   6 +-
 backend/logs/serializers.py                        | 195 +++++++-
 backend/logs/tests.py                              | 492 ++++++++++++++++++++-
 backend/logs/urls.py                               |   2 +
 backend/logs/views.py                              | 101 ++++-
 backend/reports/tasks.py                           |  40 +-
 .../templates/reports/executive_report_pdf.html    |  13 +-
 .../reports/templates/reports/service_log_pdf.html |   4 +-
 backend/reports/tests.py                           |  35 ++
 backend/reports/views.py                           |  27 +-
 backend/workshop/models.py                         |  61 ++-
 backend/workshop/pdf.py                            |  34 +-
 backend/workshop/pdf_config.py                     |  33 +-
 backend/workshop/serializers.py                    | 140 +++++-
 .../templates/workshop/workshop_order_pdf.html     |   9 +-
 backend/workshop/tests.py                          | 306 +++++++++++++
 backend/workshop/views.py                          | 204 +++++++--
 frontend/index.html                                |   4 +-
 frontend/src/App.tsx                               |   9 +
 frontend/src/components/CameraCapture.tsx          |  63 ++-
 frontend/src/components/Layout.tsx                 | 121 +++--
 frontend/src/components/SyncStatusBadge.tsx        | 176 ++++++--
 .../components/assignments/AssignmentFormModal.tsx |  12 +-
 frontend/src/context/AuthContext.tsx               |  94 +++-
 frontend/src/db/indexedDb.ts                       |  69 +++
 .../src/features/dashboard/NextAssignmentCard.tsx  |  40 +-
 .../service-log-wizard/useServiceLogWizard.ts      | 129 +++++-
 .../workshop/detail/WorkshopEquipmentCard.tsx      |  33 +-
 .../workshop/detail/WorkshopItemsTable.tsx         | 100 ++++-
 .../workshop/detail/WorkshopOrderSidebar.tsx       |  63 ++-
 .../detail/WorkshopPhotoGallerySection.tsx         |  21 +-
 .../workshop/detail/WorkshopSignaturesSection.tsx  |  12 +-
 frontend/src/features/workshop/useWorkshopBoard.ts |  10 +-
 frontend/src/hooks/useAssignments.ts               |  56 +--
 frontend/src/hooks/useSyncQueue.ts                 |  43 +-
 frontend/src/pages/LoginPage.tsx                   |   4 +-
 frontend/src/pages/WorkshopBoardPage.tsx           |  16 +
 frontend/src/pages/WorkshopOrderDetailPage.tsx     | 107 +++--
 frontend/src/services/api.ts                       |  84 +++-
 frontend/src/services/workshopApi.ts               |  20 +-
 frontend/src/types/index.ts                        |  10 +
 frontend/vite.config.ts                            |   6 +-
 nginx/default.conf                                 |  22 +-
 45 files changed, 2738 insertions(+), 342 deletions(-)
```
*(Archivos nuevos creados en Fase 1: `backend/core/security.py`, `backend/workshop/migrations/0003_alter_workshoporder_barcode_value_and_more.py`, `frontend/src/utils/assignmentStatus.ts`, `docs/audits/remediacion-fase1-critica.md`.)*
