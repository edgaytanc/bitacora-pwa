import type { AssignmentsKpiKey } from '../../hooks/useAssignments';

interface AssignmentsKpiCounts {
  pending: number;
  inProgress: number;
  completed: number;
  overdue: number;
  today: number;
}

interface AssignmentsKpiStripProps {
  isAdmin: boolean;
  isLoading: boolean;
  counts: AssignmentsKpiCounts;
  activeKpi: AssignmentsKpiKey | null;
  onSelectKpi: (key: AssignmentsKpiKey) => void;
}

interface KpiItemConfig {
  key: AssignmentsKpiKey;
  label: string;
  value: number;
  valueClass: string;
  activeDotClass: string;
}

export function AssignmentsKpiStrip({
  isAdmin,
  isLoading,
  counts,
  activeKpi,
  onSelectKpi,
}: AssignmentsKpiStripProps) {
  const items: KpiItemConfig[] = isAdmin
    ? [
        {
          key: 'PENDING',
          label: 'Pendientes',
          value: counts.pending,
          valueClass: 'text-accent',
          activeDotClass: 'bg-accent',
        },
        {
          key: 'IN_PROGRESS',
          label: 'En progreso',
          value: counts.inProgress,
          valueClass: 'text-cool',
          activeDotClass: 'bg-cool',
        },
        {
          key: 'OVERDUE',
          label: 'Vencidas',
          value: counts.overdue,
          valueClass: counts.overdue > 0 ? 'text-bad' : 'text-ink',
          activeDotClass: 'bg-bad',
        },
        {
          key: 'COMPLETED',
          label: 'Completadas',
          value: counts.completed,
          valueClass: 'text-ok',
          activeDotClass: 'bg-ok',
        },
      ]
    : [
        {
          key: 'OVERDUE',
          label: 'Vencidas',
          value: counts.overdue,
          valueClass: counts.overdue > 0 ? 'text-bad' : 'text-ink',
          activeDotClass: 'bg-bad',
        },
        {
          key: 'TODAY',
          label: 'Hoy',
          value: counts.today,
          valueClass: 'text-accent',
          activeDotClass: 'bg-accent',
        },
        {
          key: 'IN_PROGRESS',
          label: 'En progreso',
          value: counts.inProgress,
          valueClass: 'text-cool',
          activeDotClass: 'bg-cool',
        },
        {
          key: 'COMPLETED',
          label: 'Completadas',
          value: counts.completed,
          valueClass: 'text-ok',
          activeDotClass: 'bg-ok',
        },
      ];

  return (
    <section
      aria-label="Indicadores operativos"
      className="panels grid-cols-2 sm:grid-cols-4"
    >
      {items.map((item) => {
        const isActive = activeKpi === item.key;
        return (
          <button
            key={item.key}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelectKpi(item.key)}
            className={`group flex flex-col items-start p-4 text-left transition-colors duration-micro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus ${
              isActive ? '!bg-paper-3' : 'hover:!bg-paper'
            }`}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted group-hover:text-ink-2">
                {item.label}
              </span>
              {isActive && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-2">
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${item.activeDotClass}`}
                  />
                  Activo
                </span>
              )}
            </div>
            <span className={`measured mt-1.5 text-2xl font-medium ${item.valueClass}`}>
              {isLoading ? '—' : item.value}
            </span>
          </button>
        );
      })}
    </section>
  );
}
