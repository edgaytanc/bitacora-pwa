import { RotateCcw, Search, X } from 'lucide-react';
import type { UserRoleFilter, UserStatusFilter, UsersCounts } from './useUsersManagement';

interface UsersFiltersBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  roleFilter: UserRoleFilter;
  onRoleFilterChange: (role: UserRoleFilter) => void;
  statusFilter: UserStatusFilter;
  onStatusFilterChange: (status: UserStatusFilter) => void;
  counts: UsersCounts;
  filteredCount: number;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

export function UsersFiltersBar({
  search,
  onSearchChange,
  roleFilter,
  onRoleFilterChange,
  statusFilter,
  onStatusFilterChange,
  counts,
  filteredCount,
  hasActiveFilters,
  onClearFilters,
}: UsersFiltersBarProps) {
  return (
    <div className="surface-card space-y-3 p-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label="Buscar usuarios por nombre, usuario o correo"
          placeholder="Buscar por nombre, usuario o correo…"
          className="field-input pl-10 pr-12 sm:pr-10"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Limpiar búsqueda"
            className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:text-ink sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'ALL', label: 'Todos los roles', count: counts.total },
              { id: 'TECHNICIAN', label: 'Técnicos', count: counts.technicians },
              { id: 'RECEPTION', label: 'Recepción', count: counts.reception },
              { id: 'ADMIN', label: 'Administradores', count: counts.admins },
            ] as const
          ).map((tab) => {
            const active = roleFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => onRoleFilterChange(tab.id)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:min-h-[36px] ${
                  active
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-rule bg-paper-3 text-ink-2 hover:border-rule-2 hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span className="measured text-xs opacity-80">{tab.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-1.5">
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
                aria-pressed={active}
                onClick={() => onStatusFilterChange(tab.id)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:min-h-[36px] ${
                  active
                    ? 'border-rule-2 bg-paper-3 text-ink'
                    : 'border-transparent text-muted hover:bg-paper-3 hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span className="measured text-xs opacity-80">{tab.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2.5 text-xs text-muted">
        <p>
          Mostrando <span className="measured font-medium text-ink">{filteredCount}</span> de{' '}
          <span className="measured font-medium text-ink">{counts.total}</span>{' '}
          {counts.total === 1 ? 'usuario' : 'usuarios'}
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
