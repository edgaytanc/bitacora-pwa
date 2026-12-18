import { Building2 } from 'lucide-react';
import type { ClientStatusFilter, ClientsCounts } from './useClientsManagement';

interface ClientsKpiStripProps {
  isAdmin: boolean;
  isLoading: boolean;
  counts: ClientsCounts;
  statusFilter: ClientStatusFilter;
  onSelectStatus: (status: ClientStatusFilter) => void;
}

export function ClientsKpiStrip({
  isAdmin,
  isLoading,
  counts,
  statusFilter,
  onSelectStatus,
}: ClientsKpiStripProps) {
  // Para RECEPTION, la API retorna solo clientes activos: evitar celdas muertas de Inactivos (HIGH-20)
  if (!isAdmin) {
    return (
      <section
        aria-label="Resumen de clientes activos"
        className="surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-ok/30 bg-ok-soft text-ok">
            <Building2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink">Clientes activos en catálogo</p>
            <p className="text-xs text-muted">
              Disponibles para órdenes de taller y servicios técnicos
            </p>
          </div>
        </div>
        <p className="measured text-2xl font-medium text-ok">
          {isLoading ? '—' : counts.active}
        </p>
      </section>
    );
  }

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
