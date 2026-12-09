export function AssignmentsSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Cargando asignaciones de servicio"
      className="surface-card overflow-hidden"
    >
      <div className="hidden items-center justify-between border-b border-rule bg-paper-3 px-5 py-2.5 text-xs font-medium text-muted lg:flex">
        <span>Agenda de servicio y detalles de despacho</span>
        <span>Acciones</span>
      </div>

      <div className="divide-y divide-rule">
        {[1, 2, 3].map((row) => (
          <div
            key={row}
            className="animate-pulse bg-paper-2 p-4 motion-reduce:animate-none sm:p-5"
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 flex-1 space-y-3">
                {/* Badges */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="h-5 w-20 rounded bg-paper-3" />
                  <div className="h-5 w-24 rounded bg-paper-3" />
                  <div className="h-5 w-28 rounded bg-paper-3" />
                </div>

                {/* Título y descripción */}
                <div className="space-y-2">
                  <div className="h-5 w-3/4 rounded-pill bg-paper-3 sm:w-2/3" />
                  <div className="h-3.5 w-full rounded-pill bg-paper-3 sm:w-4/5" />
                </div>

                {/* Bloque de metadatos (cliente, dirección, fecha, técnico) */}
                <div className="grid grid-cols-1 gap-x-5 gap-y-2.5 rounded-pill border border-rule bg-paper-3 px-3.5 py-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-36 rounded bg-paper-2" />
                    <div className="h-3 w-28 rounded bg-paper-2" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-44 rounded bg-paper-2" />
                    <div className="h-3 w-32 rounded bg-paper-2" />
                  </div>
                  <div className="h-3.5 w-36 rounded bg-paper-2" />
                  <div className="h-3.5 w-32 rounded bg-paper-2" />
                </div>
              </div>

              {/* Columna de acciones */}
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:w-48 lg:flex-col">
                <div className="h-12 w-full rounded-pill bg-paper-3 sm:h-10 sm:w-36 lg:w-full" />
                <div className="h-11 w-full rounded-pill bg-paper-3 sm:h-10 sm:w-32 lg:w-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
