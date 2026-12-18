import { AlertTriangle, CalendarClock, RefreshCw, RotateCcw, Search, X } from 'lucide-react';
import type { LocalClient } from '../../db/indexedDb';
import { SERVICE_TYPE_LABELS, type ServiceType } from '../../types';
import type {
  FilterTab,
  FilterTabOption,
  TechFilterOption,
} from '../../hooks/useAssignments';
import type { DateWindowFilter } from '../../utils/assignmentSchedule';

interface AssignmentsFilterBarProps {
  isAdmin: boolean;
  isOnline: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  statusFilter: FilterTab;
  onStatusFilterChange: (value: FilterTab) => void;
  filterTabs: FilterTabOption[];
  dateWindowFilter: DateWindowFilter;
  onDateWindowFilterChange: (value: DateWindowFilter) => void;
  overdueCount: number;
  todayCount: number;
  serviceTypeFilter: ServiceType | '';
  onServiceTypeFilterChange: (value: ServiceType | '') => void;
  techFilter: string;
  onTechFilterChange: (value: string) => void;
  techFilterOptions: TechFilterOption[];
  clientFilter: string;
  onClientFilterChange: (value: string) => void;
  clients: LocalClient[];
  usersError: string | null;
  loadingUsers: boolean;
  onRetryUsers: () => void;
  filteredCount: number;
  totalCount: number;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

const DATE_WINDOW_OPTIONS: { id: DateWindowFilter; label: string }[] = [
  { id: 'ALL', label: 'Todas las fechas' },
  { id: 'OVERDUE', label: 'Vencidas' },
  { id: 'TODAY', label: 'Hoy' },
  { id: 'WEEK', label: 'Esta semana' },
  { id: 'UNSCHEDULED', label: 'Sin fecha' },
];

const SERVICE_TYPES: ServiceType[] = ['CORRECTIVE', 'PREVENTIVE', 'INSTALLATION', 'SURVEY'];

export function AssignmentsFilterBar({
  isAdmin,
  isOnline,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  filterTabs,
  dateWindowFilter,
  onDateWindowFilterChange,
  overdueCount,
  todayCount,
  serviceTypeFilter,
  onServiceTypeFilterChange,
  techFilter,
  onTechFilterChange,
  techFilterOptions,
  clientFilter,
  onClientFilterChange,
  clients,
  usersError,
  loadingUsers,
  onRetryUsers,
  filteredCount,
  totalCount,
  hasActiveFilters,
  onClearFilters,
}: AssignmentsFilterBarProps) {
  return (
    <div className="surface-card space-y-3 p-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label={
            isAdmin
              ? 'Buscar asignaciones por servicio, cliente, ubicación o técnico'
              : 'Buscar asignaciones por servicio, cliente, ubicación o equipo'
          }
          placeholder={
            isAdmin
              ? 'Buscar por servicio, cliente, ubicación o técnico…'
              : 'Buscar por servicio, cliente, ubicación o equipo…'
          }
          className="field-input pl-10 pr-12 sm:pr-10"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Limpiar búsqueda"
            className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-2 hover:text-ink sm:right-1 sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </button>
        )}
      </div>

      {/* Tabs de estado con objetivo táctil >= 44px en móvil (A-04) */}
      <div className="flex flex-wrap gap-1.5">
        {filterTabs.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => onStatusFilterChange(tab.id)}
              className={`inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:min-h-[34px] ${
                active
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-rule bg-paper-3 text-ink-2 hover:border-rule-2 hover:text-ink'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`measured text-[11px] ${
                  active ? 'text-accent-ink opacity-85' : 'text-muted'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Ventana de fecha con objetivo táctil >= 44px en móvil (A-04) */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-rule pt-3">
        <span className="inline-flex items-center gap-1 pr-1 text-xs font-medium text-muted">
          <CalendarClock className="h-3.5 w-3.5 shrink-0" />
          <span>Fecha:</span>
        </span>
        {DATE_WINDOW_OPTIONS.map((opt) => {
          const active = dateWindowFilter === opt.id;
          const badgeCount =
            opt.id === 'OVERDUE' ? overdueCount : opt.id === 'TODAY' ? todayCount : null;
          const isOverdueHighlight = opt.id === 'OVERDUE' && overdueCount > 0 && !active;

          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => onDateWindowFilterChange(opt.id)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:min-h-[34px] sm:px-2.5 sm:py-1 ${
                active
                  ? opt.id === 'OVERDUE'
                    ? 'border-bad bg-bad text-bad-ink'
                    : 'border-cool bg-cool text-cool-ink'
                  : isOverdueHighlight
                    ? 'border-bad/40 bg-bad-soft text-bad hover:border-bad'
                    : 'border-rule bg-paper-3 text-ink-2 hover:border-rule-2 hover:text-ink'
              }`}
            >
              <span>{opt.label}</span>
              {badgeCount !== null && badgeCount > 0 && (
                <span
                  className={`measured text-[11px] ${
                    active
                      ? 'opacity-90'
                      : isOverdueHighlight
                        ? 'text-bad'
                        : 'text-muted'
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Filtros avanzados de despacho (Administrador) — field-input sm:text-xs conserva 16px anti-zoom iOS (A-04) */}
      {isAdmin && (
        <div className="space-y-2.5 border-t border-rule pt-3">
          {usersError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-pill border border-bad/50 bg-bad-soft px-3 py-2 text-xs font-medium text-bad"
            >
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{usersError}</span>
              </span>
              <button
                type="button"
                onClick={onRetryUsers}
                disabled={!isOnline || loadingUsers}
                className="btn-secondary text-xs"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingUsers ? 'animate-spin motion-reduce:animate-none' : ''}`}
                />
                <span>Reintentar carga de técnicos</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="assign-filter-tech"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Técnico
              </label>
              <select
                id="assign-filter-tech"
                value={techFilter}
                onChange={(e) => onTechFilterChange(e.target.value)}
                className="field-input sm:text-xs"
              >
                <option value="">Todos los técnicos</option>
                {techFilterOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="assign-filter-client"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Cliente
              </label>
              <select
                id="assign-filter-client"
                value={clientFilter}
                onChange={(e) => onClientFilterChange(e.target.value)}
                className="field-input sm:text-xs"
              >
                <option value="">Todos los clientes</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="assign-filter-service-type"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Tipo de servicio
              </label>
              <select
                id="assign-filter-service-type"
                value={serviceTypeFilter}
                onChange={(e) =>
                  onServiceTypeFilterChange(e.target.value as ServiceType | '')
                }
                className="field-input sm:text-xs"
              >
                <option value="">Todos los tipos</option>
                {SERVICE_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {SERVICE_TYPE_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Contador de resultados + Limpiar filtros */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2.5 text-xs">
        <p className="text-muted">
          Mostrando{' '}
          <span className="measured font-medium text-ink">{filteredCount}</span> de{' '}
          <span className="measured font-medium text-ink">{totalCount}</span>{' '}
          {totalCount === 1 ? 'asignación' : 'asignaciones'}
        </p>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-rule-2 bg-paper-3 px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-micro hover:border-accent hover:text-accent sm:min-h-[32px] sm:px-2.5 sm:py-1"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
            <span>Limpiar filtros</span>
          </button>
        )}
      </div>
    </div>
  );
}
