import {
  Columns3,
  Filter,
  Flame,
  List,
  RotateCcw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import {
  WORKSHOP_ALL_STATUSES,
  WORKSHOP_STATUS_LABELS,
  type WorkshopStatus,
  type WorkshopViewMode,
} from '../../types/workshop';
import type { WorkshopTechnicianOption } from './useWorkshopBoard';

interface WorkshopFiltersBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  technicianFilter: string;
  onTechnicianFilterChange: (value: string) => void;
  technicianOptions: WorkshopTechnicianOption[];
  urgentOnly: boolean;
  onUrgentOnlyChange: (value: boolean) => void;
  urgentActiveCount: number;
  statusFilter: WorkshopStatus | null;
  onStatusFilterChange: (status: WorkshopStatus | null) => void;
  onClearStatusFilter: () => void;
  viewMode: WorkshopViewMode;
  onViewModeChange: (mode: WorkshopViewMode) => void;
  filteredCount: number;
  totalCount: number;
  hiddenCancelledInKanbanCount: number;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
}

export function WorkshopFiltersBar({
  search,
  onSearchChange,
  technicianFilter,
  onTechnicianFilterChange,
  technicianOptions,
  urgentOnly,
  onUrgentOnlyChange,
  urgentActiveCount,
  statusFilter,
  onStatusFilterChange,
  onClearStatusFilter,
  viewMode,
  onViewModeChange,
  filteredCount,
  totalCount,
  hiddenCancelledInKanbanCount,
  hasActiveFilters,
  onClearFilters,
}: WorkshopFiltersBarProps) {
  const visibleCount =
    viewMode === 'kanban'
      ? Math.max(0, filteredCount - hiddenCancelledInKanbanCount)
      : filteredCount;

  return (
    <div className="surface-card space-y-3 p-3.5 sm:p-4">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
        {/* Buscador en tiempo real */}
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Buscar órdenes de taller"
            placeholder="Buscar #Orden, cliente, número de serie o modelo…"
            className="field-input py-2 pl-9 pr-11 sm:pr-9"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:text-ink sm:right-1.5 sm:h-8 sm:w-8"
            >
              <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </button>
          )}
        </div>

        {/* Controles: filtro estado, filtro técnico, toggle urgentes y selector de vista */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[168px] flex-1 sm:flex-none">
            <Filter className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <select
              value={statusFilter || ''}
              onChange={(e) =>
                onStatusFilterChange((e.target.value as WorkshopStatus) || null)
              }
              aria-label="Filtrar por estado"
              className="field-input py-2 pl-8 pr-7 text-base sm:min-h-[38px] sm:py-1.5 sm:text-xs"
            >
              <option value="">Todos los estados</option>
              {WORKSHOP_ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {WORKSHOP_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <div className="relative min-w-[168px] flex-1 sm:flex-none">
            <UserCheck className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <select
              value={technicianFilter}
              onChange={(e) => onTechnicianFilterChange(e.target.value)}
              aria-label="Filtrar por técnico"
              className="field-input py-2 pl-8 pr-7 text-base sm:min-h-[38px] sm:py-1.5 sm:text-xs"
            >
              <option value="">Todos los técnicos</option>
              <option value="unassigned">Sin asignar</option>
              {technicianOptions.map((tech) => (
                <option key={tech.id} value={tech.id}>
                  {tech.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => onUrgentOnlyChange(!urgentOnly)}
            aria-pressed={urgentOnly}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:min-h-[38px] ${
              urgentOnly
                ? 'border-bad bg-bad-soft text-bad'
                : 'border-rule-2 bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
            }`}
          >
            <Flame className="h-3.5 w-3.5 shrink-0" />
            <span>Solo urgentes</span>
            <span className="measured">({urgentActiveCount})</span>
          </button>

          {/* Selector de vista Kanban / Lista */}
          <div
            role="group"
            aria-label="Vista del tablero de taller"
            className="inline-flex shrink-0 rounded-pill border border-rule bg-paper-3 p-0.5"
          >
            <button
              type="button"
              onClick={() => onViewModeChange('kanban')}
              aria-pressed={viewMode === 'kanban'}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:min-h-[34px] ${
                viewMode === 'kanban'
                  ? 'border-rule-2 bg-paper-2 text-ink'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('list')}
              aria-pressed={viewMode === 'list'}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:min-h-[34px] ${
                viewMode === 'list'
                  ? 'border-rule-2 bg-paper-2 text-ink'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Lista</span>
            </button>
          </div>
        </div>
      </div>

      {/* Resumen de resultados y chips activos */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-muted">
          <span>
            Mostrando{' '}
            <span className="measured font-medium text-ink">{visibleCount}</span> de{' '}
            <span className="measured font-medium text-ink-2">{totalCount}</span>{' '}
            {totalCount === 1 ? 'orden' : 'órdenes'}
            {hiddenCancelledInKanbanCount > 0 && (
              <>
                {' · '}
                <span className="measured font-medium text-ink-2">
                  {hiddenCancelledInKanbanCount}
                </span>{' '}
                {hiddenCancelledInKanbanCount === 1
                  ? 'cancelada oculta en Kanban'
                  : 'canceladas ocultas en Kanban'}
              </>
            )}
          </span>

          {statusFilter && (
            <button
              type="button"
              onClick={onClearStatusFilter}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-accent/40 bg-accent-soft px-3 py-1 text-xs font-medium text-ink transition-colors duration-micro hover:border-accent sm:min-h-[28px] sm:px-2.5 sm:py-0.5"
            >
              <span>Estado: {WORKSHOP_STATUS_LABELS[statusFilter]}</span>
              <X className="h-3.5 w-3.5 text-accent sm:h-3 sm:w-3" />
            </button>
          )}
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill px-3 py-1 text-xs font-medium text-ink-2 transition-colors duration-micro hover:bg-paper-3 hover:text-ink sm:min-h-[30px] sm:px-2.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Limpiar filtros</span>
          </button>
        )}
      </div>
    </div>
  );
}
