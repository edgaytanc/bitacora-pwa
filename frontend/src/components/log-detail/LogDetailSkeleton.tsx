export function LogDetailSkeleton() {
  return (
    <div
      role="status"
      aria-label="Cargando detalle de bitácora"
      className="mx-auto max-w-5xl space-y-5"
    >
      {/* Cabecera superior: botón volver + folio + chips duales */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="h-11 w-28 animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none sm:h-9" />
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-6 w-24 animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none" />
          <div className="h-6 w-20 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
          <div className="h-6 w-24 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
        </div>
      </div>

      {/* Franja de 4 métricas KPI */}
      <div className="panels grid-cols-2 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="space-y-2 px-4 py-3">
            <div className="h-3 w-20 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
            <div className="h-4 w-28 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
          </div>
        ))}
      </div>

      {/* Barra de acciones agrupada (Documento + Gestión del servicio) */}
      <div className="surface-card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <div className="h-3 w-16 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
          <div className="flex gap-2">
            <div className="h-11 w-40 animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none sm:h-10" />
            <div className="h-11 w-32 animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none sm:h-10" />
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="h-3 w-28 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
          <div className="flex gap-2">
            <div className="h-11 w-24 animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none sm:h-10" />
            <div className="h-11 w-32 animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none sm:h-10" />
          </div>
        </div>
      </div>

      {/* Contenido en 2 columnas (8 / 4 en escritorio) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Columna principal: Ficha técnica */}
        <div className="surface-card space-y-6 p-5 sm:p-6 lg:col-span-8">
          <div className="space-y-2.5 border-b border-rule pb-4">
            <div className="flex gap-2">
              <div className="h-5 w-24 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
              <div className="h-5 w-36 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
            </div>
            <div className="h-7 w-3/4 animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none" />
            <div className="h-3.5 w-1/2 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
          </div>

          {/* Equipo intervenido */}
          <div className="space-y-2.5">
            <div className="h-4 w-36 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
            <div className="panels grid-cols-1 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="space-y-1.5 px-3.5 py-2.5">
                  <div className="h-3 w-16 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
                  <div className="h-4 w-28 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
                </div>
              ))}
            </div>
          </div>

          {/* Diagnóstico y trabajo realizado */}
          <div className="space-y-4">
            <div className="space-y-2 rounded-pill bg-paper-3 p-4">
              <div className="h-4 w-40 animate-pulse rounded bg-paper-2 motion-reduce:animate-none" />
              <div className="h-3.5 w-full animate-pulse rounded bg-paper-2 motion-reduce:animate-none" />
              <div className="h-3.5 w-5/6 animate-pulse rounded bg-paper-2 motion-reduce:animate-none" />
            </div>
            <div className="space-y-2 rounded-pill bg-paper-3 p-4">
              <div className="h-4 w-32 animate-pulse rounded bg-paper-2 motion-reduce:animate-none" />
              <div className="h-3.5 w-4/5 animate-pulse rounded bg-paper-2 motion-reduce:animate-none" />
            </div>
          </div>

          {/* Checklist */}
          <div className="space-y-2.5 border-t border-rule pt-5">
            <div className="flex items-center justify-between">
              <div className="h-4 w-32 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
              <div className="h-5 w-20 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
            </div>
            <div className="h-1.5 w-full animate-pulse rounded-full bg-paper-3 motion-reduce:animate-none" />
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-10 w-full animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none"
              />
            ))}
          </div>

          {/* Galería de fotos */}
          <div className="space-y-3 border-t border-rule pt-5">
            <div className="h-4 w-40 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="aspect-[4/3] w-full animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none"
                />
              ))}
            </div>
          </div>
        </div>

        {/* Columna lateral: Trazabilidad */}
        <aside className="lg:col-span-4">
          <div className="surface-card space-y-4 p-5">
            <div className="h-4 w-44 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between border-b border-rule pb-2.5"
                >
                  <div className="h-3 w-20 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
                  <div className="h-3.5 w-28 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
                </div>
              ))}
              <div className="space-y-1.5 pt-1">
                <div className="h-3 w-28 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
                <div className="h-9 w-full animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none" />
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
