interface DashboardSkeletonProps {
  variant: 'kpis' | 'list';
  isAdmin: boolean;
}

export function DashboardSkeleton({ variant, isAdmin }: DashboardSkeletonProps) {
  if (variant === 'kpis') {
    const slots = isAdmin ? [1, 2, 3, 4] : [1, 2, 3];
    return (
      <section
        aria-busy="true"
        aria-label="Cargando indicadores clave"
        className={`panels ${isAdmin ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-3'}`}
      >
        {slots.map((slot) => (
          <div
            key={slot}
            className={`min-w-0 animate-pulse motion-reduce:animate-none ${
              isAdmin ? 'p-4' : 'p-3 sm:p-4'
            }`}
          >
            <div className="h-3.5 w-24 max-w-full rounded bg-paper-3" />
            <div className="mt-2.5 h-7 w-14 rounded bg-paper-3" />
            <div className="mt-2.5 h-3 w-32 max-w-full rounded bg-paper-3" />
          </div>
        ))}
      </section>
    );
  }

  return (
    <div
      className="surface-card divide-y divide-rule overflow-hidden"
      aria-busy="true"
      aria-label="Cargando bitácoras"
    >
      <div className="flex items-center justify-between border-b border-rule bg-paper-3/60 px-4 py-2.5">
        <div className="h-3.5 w-32 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
        <div className="h-3.5 w-20 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
      </div>
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="animate-pulse px-4 py-3.5 motion-reduce:animate-none">
          <div className="flex flex-wrap items-center gap-2">
            <div className="h-4 w-14 rounded bg-paper-3" />
            <div className="h-5 w-24 rounded bg-paper-3" />
            <div className="h-5 w-20 rounded bg-paper-3" />
            <div className="h-5 w-24 rounded bg-paper-3" />
          </div>
          <div className="mt-2.5 h-4 w-2/3 rounded bg-paper-3" />
          <div className="mt-2 h-3.5 w-5/6 rounded bg-paper-3" />
          <div className="mt-2.5 flex items-center gap-3">
            <div className="h-3 w-24 rounded bg-paper-3" />
            <div className="h-3 w-28 rounded bg-paper-3" />
            <div className="h-3 w-12 rounded bg-paper-3" />
          </div>
        </div>
      ))}
    </div>
  );
}
