import type { ClientStatusFilter, ClientsCounts } from './useClientsManagement';

interface ClientsKpiStripProps {
  isLoading: boolean;
  counts: ClientsCounts;
  statusFilter: ClientStatusFilter;
  onSelectStatus: (status: ClientStatusFilter) => void;
}

export function ClientsKpiStrip({
  isLoading,
  counts,
  statusFilter,
  onSelectStatus,
}: ClientsKpiStripProps) {
  const baseButtonClasses =
    'flex min-w-0 flex-col justify-between p-3 text-left transition-colors duration-micro hover:bg-paper-3/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus sm:p-4';
  const activeButtonClasses = 'bg-accent-soft/45 ring-1 ring-inset ring-accent';

  return (
    <section aria-label="Resumen de clientes" className="panels grid-cols-3">
      <button
        type="button"
        aria-pressed={statusFilter === 'ALL'}
        onClick={() => onSelectStatus('ALL')}
        className={`${baseButtonClasses} ${statusFilter === 'ALL' ? activeButtonClasses : ''}`}
      >
        <p className="text-xs text-muted">Total clientes</p>
        <p className="measured mt-1 text-2xl font-medium text-ink">
          {isLoading ? '—' : counts.total}
        </p>
      </button>

      <button
        type="button"
        aria-pressed={statusFilter === 'ACTIVE'}
        onClick={() => onSelectStatus('ACTIVE')}
        className={`${baseButtonClasses} ${statusFilter === 'ACTIVE' ? activeButtonClasses : ''}`}
      >
        <p className="text-xs text-muted">Activos</p>
        <p className="measured mt-1 text-2xl font-medium text-ok">
          {isLoading ? '—' : counts.active}
        </p>
      </button>

      <button
        type="button"
        aria-pressed={statusFilter === 'INACTIVE'}
        onClick={() => onSelectStatus('INACTIVE')}
        className={`${baseButtonClasses} ${statusFilter === 'INACTIVE' ? activeButtonClasses : ''}`}
      >
        <p className="text-xs text-muted">Inactivos</p>
        <p className="measured mt-1 text-2xl font-medium text-muted">
          {isLoading ? '—' : counts.inactive}
        </p>
      </button>
    </section>
  );
}
