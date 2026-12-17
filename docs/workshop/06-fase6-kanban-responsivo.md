# Fase 6 — Corrección Responsiva del Tablero Kanban (Sin Scroll Horizontal en Escritorio)

Documento de cierre de la **Fase 6** del módulo de **Taller Interno (`/workshop`)** en TRAZIX. Detalla la causa raíz del desbordamiento horizontal en el tablero Kanban, la migración a un layout fluido con CSS Grid sin scroll horizontal en escritorio y tablet, los ajustes de densidad aplicados a las tarjetas con **`pbakaus/impeccable`**, y la evidencia de compilación y aislamiento de cambios.

---

## 1. Causa Raíz del Desbordamiento Horizontal

El problema detectado en [WorkshopKanbanBoard.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopKanbanBoard.tsx) (y replicado en el estado de carga de [WorkshopSkeleton.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopSkeleton.tsx)) se debía a cuatro factores acumulados dentro del contenedor principal de la aplicación:

1. **Ancho mínimo fijo en columnas Flexbox (`lg:min-w-[216px]`):**
   Cada una de las 5 columnas (`Nuevo`, `En progreso`, `Pendiente`, `Entrega`, `Listo`) declaraba `w-[268px] shrink-0 lg:w-auto lg:min-w-[216px] lg:flex-1` dentro de un contenedor `flex min-w-max gap-3 lg:min-w-0` envuelto en `overflow-x-auto`.
   - El ancho mínimo agregado de las 5 columnas en escritorio era:
     `5 × 216px + 4 × 12px (gap-3) = 1128px`.
2. **Ancho útil real del área de contenido en escritorio (con sidebar abierto):**
   En `Layout.tsx` (fuera del módulo `workshop`, sin modificar), el sidebar fijo ocupa `lg:w-64` (`256px`) desde `1024px`, y `<main>` aplica `max-w-6xl` (`1152px`) con padding horizontal `sm:px-6` (`48px` totales). Por tanto, el ancho útil real disponible para `WorkshopBoardPage.tsx` es:
   - `1024px` (`lg:`): `1024 - 256 - 48 = 720px` (desbordaba **+408px**).
   - `1280px` (`xl:`): `1280 - 256 - 48 = 976px` (desbordaba **+152px**).
   - `1366px` (`xl:`): `1366 - 256 - 48 = 1062px` (desbordaba **+66px**).
   - `1440px` y `1920px`: `1152 - 48 = 1104px` (desbordaba **+24px**).
   En **todas** las resoluciones de escritorio (incluso `1920px`), `1128px > ancho útil`, cortando sistemáticamente la columna `Listo` y activando la barra de desplazamiento horizontal.
3. **Anchos rígidos en tablet/móvil (`w-[268px] shrink-0` + `min-w-max`):**
   Debajo de `1024px`, las 5 columnas forzaban `5 × 268px + 48px = 1388px` de ancho continuo con `overflow-x-auto`.
4. **Ausencia de `min-w-0` en columnas, tarjetas y controles internos:**
   Sin `min-w-0` en `<article>`, filas flex y `<select>`, el tamaño intrínseco mínimo (`min-width: auto`) permitía que nombres largos, números de serie o las opciones del selector de estado expandieran la pista de la columna.

---

## 2. Breakpoints y Reglas CSS Grid Aplicadas

### 2.1 Contenedor de Página ([WorkshopBoardPage.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/pages/WorkshopBoardPage.tsx))
- Se verificó que `WorkshopBoardPage.tsx` no impone ninguna restricción `max-w-*` sobre el tablero Kanban (los únicos `max-w-md` existen únicamente en los párrafos centrados de estados vacíos/error).
- Se endureció el contenedor raíz con `w-full min-w-0 space-y-5` para aprovechar el 100% del ancho disponible y evitar que cualquier hijo flex/grid provoque expansión horizontal.

### 2.2 Tablero Kanban y Skeleton ([WorkshopKanbanBoard.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopKanbanBoard.tsx) y [WorkshopSkeleton.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopSkeleton.tsx))
- Se eliminaron por completo `overflow-x-auto`, `-mx-1`, `min-w-max`, `w-[268px] shrink-0` y `lg:min-w-[216px]`.
- Se aplicó CSS Grid fluido con pistas iguales `repeat(N, minmax(0, 1fr))` (clase estándar de Tailwind `grid-cols-N`) y `min-w-0` en la sección, el grid, cada columna y la lista de tarjetas:

```tsx
<section aria-label="Tablero Kanban de taller" className="w-full min-w-0">
  <div className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
```

| Viewport | Breakpoint | Sidebar (`lg:w-64`) | Regla Grid | Pistas CSS (`minmax(0, 1fr)`) | Ancho útil aprox. | Ancho por columna | Scroll horizontal |
| :--- | :--- | :---: | :--- | :--- | :---: | :---: | :---: |
| `< 640px` (móvil) | base | Oculto | `grid-cols-1` *(Lista por defecto)* | `repeat(1, minmax(0, 1fr))` | `336px–615px` | `336px–615px` | **0px** |
| `640px–767px` | `sm:` | Oculto | `sm:grid-cols-2` *(Lista por defecto)* | `repeat(2, minmax(0, 1fr))` | `592px–719px` | `290px–353px` | **0px** |
| `768px–1023px` (tablet) | `md:` | Oculto | `md:grid-cols-3` | `repeat(3, minmax(0, 1fr))` | `720px–975px` | `232px–317px` | **0px** |
| `1024px–1279px` | `lg:` | Abierto (`256px`) | `md:grid-cols-3` | `repeat(3, minmax(0, 1fr))` | `720px–975px` | `232px–317px` | **0px** |
| `1280px` (escritorio) | `xl:` | Abierto (`256px`) | `xl:grid-cols-5` | `repeat(5, minmax(0, 1fr))` | `976px` | **`185.6px`** | **0px** |
| `1366px` (escritorio) | `xl:` | Abierto (`256px`) | `xl:grid-cols-5` | `repeat(5, minmax(0, 1fr))` | `1062px` | **`202.8px`** | **0px** |
| `1440px` (escritorio) | `xl:` | Abierto (`256px`) | `xl:grid-cols-5` | `repeat(5, minmax(0, 1fr))` | `1104px` | **`211.2px`** | **0px** |
| `1920px` (Full HD) | `2xl:` | Abierto (`256px`) | `xl:grid-cols-5` | `repeat(5, minmax(0, 1fr))` | `1104px` | **`211.2px`** | **0px** |

> **Nota sobre `lg:` (`1024px–1279px`):** Al abrirse el sidebar fijo de `256px` en `1024px`, el ancho útil del contenido vuelve a `720px` (idéntico al de una tablet `768px`). Mantener 3 columnas en `md:`–`lg:` y activar las 5 columnas en `xl:` (`>= 1280px`) evita comprimir las tarjetas a `~134px` y garantiza lectura cómoda sin scroll horizontal en todos los tamaños.
>
> **Nota sobre móvil (`< 768px`):** `useWorkshopBoard.ts` mantiene `viewMode = 'list'` por defecto cuando `window.innerWidth < 768`; si el usuario cambia manualmente a vista Kanban, las columnas se apilan limpiamente en `grid-cols-1` (o `sm:grid-cols-2` entre `640px` y `767px`) con zona vacía compacta (`min-h-[112px]`).

---

## 3. Ajustes Visuales y de Densidad Aplicados con `pbakaus/impeccable`

Siguiendo la guía **Operate Mode**, **Adapt**, **Layout** y **Craft Floor** de `pbakaus/impeccable` (precisión operativa, ritmo de espaciado en múltiplos de 4px, truncado defensivo sin sacrificar jerarquía y adherencia total a `tokens.css` en modo claro y oscuro), se refinaron [WorkshopKanbanBoard.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopKanbanBoard.tsx) y [WorkshopOrderCard.tsx](file:///home/david/workspace/python/bitacora-pwa/frontend/src/features/workshop/WorkshopOrderCard.tsx):

- **Ritmo de columnas y tarjetas:**
  - Encabezados de columna compactos (`px-2.5 py-2`) con `title={column.fullLabel}` y `truncate`, manteniendo la etiqueta visible y el contador tabular `.measured` sin recortes.
  - Contenedor interno de tarjetas ajustado a `gap-2 p-2` (`8px`, equivalente a `--space-xs`) y padding de tarjeta `p-3 xl:p-2.5`, liberando espacio útil interno (`145.6px` en `1280px`, `162.8px` en `1366px` y `171.2px` en `1440px–1920px`).
  - Miniatura de portada con altura equilibrada (`h-24 xl:h-20`) para evitar tarjetas excesivamente alargadas en 5 columnas.
- **Fila superior (Código + Urgencia + Drag/Bloqueo):**
  - Escala tipográfica refinada en 5 columnas (`xl:px-1.5 xl:text-[11px]` para `#A1001`, `xl:text-[10px]` para `Urgente`, icono `GripVertical` de `14px`) para que convivan en una sola línea a `1280px`, manteniendo `flex-wrap` como respaldo para códigos largos.
- **Truncado estricto (`min-w-0` + `truncate`) y tooltips `title`:**
  - Aplicado explícitamente en **nombre de cliente** (`text-sm xl:text-[13px]`), **modelo de equipo** (`text-xs`), **número de serie `S/N`** (`text-[11px] measured`) y **técnico asignado**, asegurando que ninguna cadena extensa pueda ensanchar su columna y conservando acceso al texto completo al pasar el cursor (`title`).
- **Chips de accesorios y selector rápido de estado:**
  - Contenedor de chips (`Cargador`, `Maletín`, `Backup`) con `min-w-0 flex-wrap gap-1` y chips `max-w-full leading-tight` para envoltura ordenada en 1–2 líneas sin desbordar.
  - Selector `<select>` reforzado con `w-full min-w-0 max-w-full truncate`, manteniendo `min-h-[44px] text-base` en móvil (objetivo táctil accesible y anti-zoom iOS) y `sm:min-h-[34px] xl:min-h-[32px] xl:px-2 xl:text-[11px]` en escritorio.
- **Pie de tarjeta con `flex-wrap` inteligente (técnico + importe `Q`):**
  - Fila del pie estructurada con `flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1`:
    - El técnico usa `flex-1 basis-[76px] min-w-0` con `truncate`.
    - El importe `.measured` (`Q`) usa `ml-auto shrink-0`.
    - Con importes cortos (`Q 0.00`) ambos permanecen alineados en una sola línea; con importes extensos (`Q 12,450.00`) en columnas de `1280px`, el importe salta limpiamente a una segunda línea alineada a la derecha sin aplastar ni truncar ilegiblemente el nombre del técnico.
  - Acción inferior **«Abrir orden / Cotizar →»** ajustada con `min-w-0 truncate`, `px-2.5 py-1.5 xl:px-2 xl:text-[11px]` y objetivos táctiles `min-h-[44px]` en móvil / `sm:min-h-[34px] xl:min-h-[32px]` en escritorio.
- **Coherencia con `tokens.css` (claro y oscuro):**
  - Se utilizaron únicamente tokens semánticos existentes (`paper-2`, `paper-3`, `ink`, `ink-2`, `muted`, `rule`, `rule-2`, `accent`, `accent-soft`, `cool`, `cool-soft`, `ok`, `ok-soft`, `bad`, `bad-soft`, `focus`), sin colores fijos ni estilos fuera del sistema.

---

## 4. Verificación: Build de Producción y `git diff --stat`

### 4.1 Build de Producción (`docker compose build frontend`)

Comando ejecutado: `docker compose build frontend` (`npm run build` → `tsc -b && vite build`)

```text
> bitacora-pwa-frontend@1.0.0 build
> tsc -b && vite build

vite v6.4.6 building for production...
✓ built in 4.74s

PWA v0.21.2
precache  13 entries (1152.87 KiB)
  dist/sw.js
  dist/workbox-e5929aca.js

✔ Image bitacora-pwa-frontend Built 16.1s
```

- **Resultado:** `exit code 0` · **0 errores de TypeScript (`tsc -b`)**, **0 errores de Vite/PWA**.

### 4.2 Resumen de Cambios (`git diff --stat`)

**Archivos modificados específicamente en Fase 6 (100% dentro del módulo `workshop`):**

```text
 .../src/features/workshop/WorkshopKanbanBoard.tsx  | 23 ++---
 .../src/features/workshop/WorkshopOrderCard.tsx    | 99 ++++++++++++++--------
 .../src/features/workshop/WorkshopSkeleton.tsx     | 28 +++---
 frontend/src/pages/WorkshopBoardPage.tsx           |  2 +-
 4 files changed, 91 insertions(+), 61 deletions(-)
```

**Salida completa de `git diff --stat` en el árbol de trabajo** *(incluye los cambios acumulados de Fase 5 aún sin commit en el repositorio; ningún archivo fuera de `workshop` fue modificado en Fase 6)*:

```text
 backend/workshop/models.py                         |   8 +
 backend/workshop/pdf.py                            |   2 +
 backend/workshop/serializers.py                    |   2 +
 .../templates/workshop/workshop_order_pdf.html     |  29 +++
 backend/workshop/tests.py                          | 119 ++++++++++
 frontend/src/components/CameraCapture.tsx          | 243 ++++++++++++---------
 .../features/workshop/NewWorkshopOrderModal.tsx    |  11 +-
 .../src/features/workshop/WorkshopKanbanBoard.tsx  |  23 +-
 .../src/features/workshop/WorkshopOrderCard.tsx    |  99 ++++++---
 .../src/features/workshop/WorkshopSkeleton.tsx     |  28 +--
 .../workshop/detail/WorkshopEquipmentCard.tsx      |   4 +-
 .../detail/WorkshopPhotoGallerySection.tsx         |   2 +
 frontend/src/pages/WorkshopBoardPage.tsx           |   2 +-
 frontend/src/pages/WorkshopOrderDetailPage.tsx     |  42 +++-
 frontend/src/types/workshop.ts                     |   6 +
 15 files changed, 444 insertions(+), 176 deletions(-)
```

**Archivo de documentación creado en Fase 6:**
- [06-fase6-kanban-responsivo.md](file:///home/david/workspace/python/bitacora-pwa/docs/workshop/06-fase6-kanban-responsivo.md)
