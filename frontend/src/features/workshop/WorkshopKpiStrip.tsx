import type { WorkshopStatus } from '../../types/workshop';
import type { WorkshopKpiCounts } from './useWorkshopBoard';

interface WorkshopKpiStripProps {
  isLoading: boolean;
  counts: WorkshopKpiCounts;
  activeStatus: WorkshopStatus | null;
  onSelectStatus: (status: WorkshopStatus) => void;
}

interface KpiCellConfig {
  status: WorkshopStatus;
  label: string;
  value: number;
  sublabel: string;
  valueClass: string;
  activeDotClass: string;
}

export function WorkshopKpiStrip({
  isLoading,
  counts,
  activeStatus,
  onSelectStatus,
}: WorkshopKpiStripProps) {
  const cells: KpiCellConfig[] = [
    {
      status: 'NEW',
      label: 'Nuevas',
      value: counts.newCount,
      sublabel:
        counts.newUrgentCount > 0
          ? `${counts.newUrgentCount} urgente${counts.newUrgentCount === 1 ? '' : 's'} nueva${counts.newUrgentCount === 1 ? '' : 's'}`
          : 'Recién ingresadas',
      valueClass: 'text-ink',
      activeDotClass: 'bg-ink-2',
    },
    {
      status: 'IN_PROGRESS',
      label: 'En progreso',
      value: counts.inProgressCount,
      sublabel: 'Diagnóstico y reparación',
      valueClass: counts.inProgressCount > 0 ? 'text-cool' : 'text-ink',
      activeDotClass: 'bg-cool',
    },
    {
      status: 'PENDING_APPROVAL',
      label: 'Pendiente confirmación',
      value: counts.pendingApprovalCount,
      sublabel: 'Esperando respuesta cliente',
      valueClass: counts.pendingApprovalCount > 0 ? 'text-accent' : 'text-ink',
      activeDotClass: 'bg-accent',
    },
    {
      status: 'READY_FOR_DELIVERY',
      label: 'Listas para entrega',
      value: counts.readyForDeliveryCount,
      sublabel: `${counts.deliveredCount} entregada${counts.deliveredCount === 1 ? '' : 's'}`,
      valueClass: counts.readyForDeliveryCount > 0 ? 'text-ok' : 'text-ink',
      activeDotClass: 'bg-ok',
    },
  ];

  return (
    <section
      aria-label="Indicadores de taller"
      className="panels grid-cols-2 lg:grid-cols-4"
    >
      {cells.map((cell) => {
        const isActive = activeStatus === cell.status;
        return (
          <button
            key={cell.status}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelectStatus(cell.status)}
            className={`group min-w-0 p-3.5 text-left transition-colors duration-micro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus sm:p-4 ${
              isActive ? 'bg-accent-soft/45 ring-1 ring-inset ring-accent' : 'hover:bg-paper-3/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-medium text-muted group-hover:text-ink-2">
                {cell.label}
              </p>
              {isActive && (
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-ink-2">
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${cell.activeDotClass}`}
                  />
                  Activo
                </span>
              )}
            </div>
            <p className={`measured mt-1.5 text-2xl font-medium ${cell.valueClass}`}>
              {isLoading ? '—' : cell.value}
            </p>
            <p className="mt-1 truncate text-xs text-muted">
              {isLoading ? 'Calculando…' : cell.sublabel}
            </p>
          </button>
        );
      })}
    </section>
  );
}
