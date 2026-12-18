import { RotateCcw, Search, X } from 'lucide-react';
import type { ClientStatusFilter, ClientsCounts } from './useClientsManagement';

interface ClientsFiltersBarProps {
  isAdmin: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  statusFilter: ClientStatusFilter;
  onStatusFilterChange: (status: ClientStatusFilter) => void;
  counts: ClientsCounts;
  filteredCount: number;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

export function ClientsFiltersBar({
  isAdmin,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  counts,
  filteredCount,
  hasActiveFilters,
  onClearFilters,
}: ClientsFiltersBarProps) {
  return (
    <div className="surface-card space-y-3 p-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Buscar clientes por nombre, contacto, correo, teléfono o dirección"
            placeholder="Buscar por nombre, contacto, correo, teléfono o dirección…"
            className="field-input pl-9 pr-12 lg:pr-10"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:text-ink lg:h-9 lg:w-9"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: 'Todos', count: counts.total },
                { id: 'ACTIVE', label: 'Activos', count: counts.active },
                { id: 'INACTIVE', label: 'Inactivos', count: counts.inactive },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onStatusFilterChange(tab.id)}
                  aria-pressed={active}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro lg:min-h-[36px] ${
                    active
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-rule bg-paper-3 text-ink-2 hover:border-rule-2 hover:text-ink'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="measured text-xs opacity-80">{tab.count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2.5 text-xs text-muted">
        <p>
          Mostrando <span className="measured font-medium text-ink">{filteredCount}</span> de{' '}
          <span className="measured font-medium text-ink">
            {isAdmin ? counts.total : counts.active}
          </span>{' '}
          {isAdmin
            ? counts.total === 1
              ? 'cliente'
              : 'clientes'
            : counts.active === 1
              ? 'cliente activo'
              : 'clientes activos'}
        </p>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-pill px-3 py-1 text-xs font-medium text-accent transition-colors duration-micro hover:bg-accent-soft sm:min-h-[36px]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Limpiar filtros</span>
          </button>
        )}
      </div>
    </div>
  );
}
