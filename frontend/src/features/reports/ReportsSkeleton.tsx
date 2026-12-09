export function ReportsSkeleton() {
  const pulse = 'animate-pulse motion-reduce:animate-none rounded-pill bg-paper-3';

  return (
    <div
      aria-busy="true"
      aria-label="Cargando reporte ejecutivo"
      className="space-y-6"
    >
      {/* Skeleton banda de alcance */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className={`${pulse} h-4 w-44`} />
          <div className={`${pulse} h-5 w-20`} />
        </div>
        <div className={`${pulse} h-4 w-36`} />
      </div>

      {/* Skeleton banda KPI (.panels) */}
      <div className="panels grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="flex flex-col justify-between p-5">
          <div className={`${pulse} h-3.5 w-28`} />
          <div className="mt-3 flex items-baseline justify-between gap-4">
            <div className={`${pulse} h-10 w-20`} />
            <div className="space-y-1.5 text-right">
              <div className={`${pulse} ml-auto h-6 w-14`} />
              <div className={`${pulse} ml-auto h-3 w-20`} />
            </div>
          </div>
          <div className={`${pulse} mt-4 h-1.5 w-full`} />
          <div className="mt-3 flex gap-4">
            <div className={`${pulse} h-3.5 w-20`} />
            <div className={`${pulse} h-3.5 w-20`} />
          </div>
        </div>

        {[0, 1, 2].map((idx) => (
          <div key={idx} className="flex flex-col justify-between p-5">
            <div className={`${pulse} h-3.5 w-32`} />
            <div className={`${pulse} mt-4 h-7 w-16`} />
            <div className={`${pulse} mt-5 h-3.5 w-36`} />
          </div>
        ))}
      </div>

      {/* Skeleton distribución por estado */}
      <div className="surface-card space-y-3 p-4">
        <div className="flex items-center justify-between">
          <div className={`${pulse} h-4 w-40`} />
          <div className={`${pulse} hidden h-3.5 w-52 sm:block`} />
        </div>
        <div className={`${pulse} h-2 w-full`} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className={`${pulse} h-11 sm:h-9`} />
          ))}
        </div>
      </div>

      {/* Skeleton desglose por tipo de servicio */}
      <div className="surface-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-rule px-5 py-3.5">
          <div className={`${pulse} h-4 w-48`} />
          <div className={`${pulse} h-3.5 w-24`} />
        </div>
        <div className="grid grid-cols-1 gap-px bg-rule sm:grid-cols-2">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="space-y-3 bg-paper-2 p-4">
              <div className="flex items-center justify-between">
                <div className={`${pulse} h-4 w-28`} />
                <div className={`${pulse} h-3.5 w-16`} />
              </div>
              <div className={`${pulse} h-1.5 w-full`} />
              <div className="flex items-center justify-between">
                <div className={`${pulse} h-3.5 w-28`} />
                <div className={`${pulse} h-3.5 w-20`} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Skeleton tablas Técnico y Cliente */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {[0, 1].map((panel) => (
          <div key={panel} className="surface-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-rule px-5 py-3.5">
              <div className={`${pulse} h-4 w-40`} />
              <div className={`${pulse} h-7 w-32`} />
            </div>
            <div className="divide-y divide-rule">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center justify-between gap-4 px-4 py-3.5">
                  <div className="space-y-1.5">
                    <div className={`${pulse} h-4 w-36`} />
                    <div className={`${pulse} h-3 w-24`} />
                  </div>
                  <div className="flex items-center gap-3">
                    <div className={`${pulse} h-4 w-8`} />
                    <div className={`${pulse} h-4 w-8`} />
                    <div className={`${pulse} h-4 w-16`} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
