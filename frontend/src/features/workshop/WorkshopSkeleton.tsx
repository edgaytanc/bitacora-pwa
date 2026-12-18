import type { WorkshopViewMode } from '../../types/workshop';

interface WorkshopSkeletonProps {
  variant?: 'kpis' | 'board';
  viewMode?: WorkshopViewMode;
}

export function WorkshopSkeleton({
  variant = 'board',
  viewMode = 'kanban',
}: WorkshopSkeletonProps) {
  if (variant === 'kpis') {
    return (
      <section
        aria-busy="true"
        aria-label="Cargando indicadores de taller"
        className="panels grid-cols-2 lg:grid-cols-4"
      >
        {[1, 2, 3, 4].map((slot) => (
          <div
            key={slot}
            className="min-w-0 animate-pulse p-4 motion-reduce:animate-none"
          >
            <div className="h-3.5 w-24 max-w-full rounded bg-paper-3" />
            <div className="mt-2.5 h-7 w-12 rounded bg-paper-3" />
            <div className="mt-2.5 h-3 w-32 max-w-full rounded bg-paper-3" />
          </div>
        ))}
      </section>
    );
  }

  if (viewMode === 'list') {
    return (
      <div
        aria-busy="true"
        aria-label="Cargando listado de órdenes de taller"
        className="surface-card divide-y divide-rule overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-rule bg-paper-3/60 px-4 py-2.5">
          <div className="h-3.5 w-40 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
          <div className="h-3.5 w-24 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
        </div>
        {[1, 2, 3, 4, 5].map((row) => (
          <div
            key={row}
            className="flex animate-pulse items-center justify-between gap-4 px-4 py-4 motion-reduce:animate-none"
          >
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <div className="h-12 w-12 shrink-0 rounded-pill bg-paper-3" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex gap-2">
                  <div className="h-4 w-16 rounded bg-paper-3" />
                  <div className="h-4 w-24 rounded bg-paper-3" />
                </div>
                <div className="h-4 w-2/5 rounded bg-paper-3" />
                <div className="h-3 w-3/5 rounded bg-paper-3" />
              </div>
            </div>
            <div className="hidden items-center gap-4 sm:flex">
              <div className="h-8 w-32 rounded-pill bg-paper-3" />
              <div className="h-4 w-20 rounded bg-paper-3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      aria-busy="true"
      aria-label="Cargando tablero Kanban de taller"
      className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5"
    >
      {[1, 2, 3, 4, 5].map((col) => (
        <div
          key={col}
          className="flex min-w-0 flex-col rounded-card border border-rule bg-paper-3/50"
        >
          <div className="flex items-center justify-between border-b border-rule px-2.5 py-2">
            <div className="h-3.5 w-20 max-w-full animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
            <div className="h-5 w-6 shrink-0 animate-pulse rounded bg-paper-3 motion-reduce:animate-none" />
          </div>
          <div className="space-y-2 p-2">
            {[1, 2].map((card) => (
              <div
                key={card}
                className="min-w-0 animate-pulse space-y-2 rounded-card border border-rule bg-paper-2 p-3 motion-reduce:animate-none xl:p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="h-4 w-14 rounded bg-paper-3" />
                  <div className="h-4 w-10 rounded bg-paper-3" />
                </div>
                {card === 1 && <div className="h-24 w-full rounded-pill bg-paper-3 xl:h-20" />}
                <div className="space-y-1.5">
                  <div className="h-4 w-4/5 rounded bg-paper-3" />
                  <div className="h-3.5 w-3/5 rounded bg-paper-3" />
                </div>
                <div className="h-8 w-full rounded-pill bg-paper-3" />
                <div className="flex items-center justify-between gap-2 border-t border-rule pt-2">
                  <div className="h-3 w-20 rounded bg-paper-3" />
                  <div className="h-3.5 w-14 rounded bg-paper-3" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
