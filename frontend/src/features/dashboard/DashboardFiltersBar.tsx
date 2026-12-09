import { useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  List,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { LocalClient } from '../../db/indexedDb';
import { SERVICE_TYPE_LABELS, type ServiceType } from '../../types';
import {
  SERVICE_TYPE_OPTIONS,
  type FilterOption,
  type FilterTab,
  type ViewMode,
} from './types';

interface DashboardFiltersBarProps {
  isAdmin: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  filter: FilterTab;
  filterOptions: FilterOption[];
  onFilterChange: (tab: FilterTab) => void;
  serviceTypeFilter: ServiceType | 'ALL';
  onServiceTypeChange: (type: ServiceType | 'ALL') => void;
  selectedTechnicianName: string | null;
  onClearTechnicianFilter: () => void;
  clients: LocalClient[];
  clientFilter: string;
  onClientFilterChange: (clientId: string) => void;
  dateFrom: string;
  onDateFromChange: (value: string) => void;
  dateTo: string;
  onDateToChange: (value: string) => void;
  isDateRangeInvalid: boolean;
  activeSecondaryFiltersCount: number;
}

export function DashboardFiltersBar({
  isAdmin,
  search,
  onSearchChange,
  viewMode,
  onViewModeChange,
  filter,
  filterOptions,
  onFilterChange,
  serviceTypeFilter,
  onServiceTypeChange,
  selectedTechnicianName,
  onClearTechnicianFilter,
  clients,
  clientFilter,
  onClientFilterChange,
  dateFrom,
  onDateFromChange,
  dateTo,
  onDateToChange,
  isDateRangeInvalid,
  activeSecondaryFiltersCount,
}: DashboardFiltersBarProps) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const showSecondaryOnMobile = mobileFiltersOpen || isDateRangeInvalid;

  return (
    <div className="surface-card space-y-3 p-3.5 sm:p-4">
      {/* Buscador + controles de vista / filtros secundarios en móvil */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Buscar bitácoras"
            placeholder="Buscar cliente, folio #, serie, activo o hallazgo…"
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

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          {/* Alternador Lista vs Agenda/Línea de tiempo */}
          <div
            role="group"
            aria-label="Modo de visualización"
            className="inline-flex shrink-0 rounded-pill border border-rule bg-paper-3 p-0.5"
          >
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
            <button
              type="button"
              onClick={() => onViewModeChange('timeline')}
              aria-pressed={viewMode === 'timeline'}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:min-h-[34px] ${
                viewMode === 'timeline'
                  ? 'border-rule-2 bg-paper-2 text-ink'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Agenda</span>
            </button>
          </div>

          {/* Toggle colapsable de filtros secundarios en móvil (< 640px) */}
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            aria-expanded={showSecondaryOnMobile}
            aria-controls="dashboard-secondary-filters"
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:hidden ${
              showSecondaryOnMobile || activeSecondaryFiltersCount > 0
                ? 'border-accent/40 bg-accent-soft text-accent'
                : 'border-rule-2 bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span>Filtros</span>
            {activeSecondaryFiltersCount > 0 && (
              <span className="measured inline-flex min-w-[1.25rem] items-center justify-center rounded border border-accent/30 bg-paper-2 px-1.5 py-0.5 text-[11px] font-medium text-accent">
                {activeSecondaryFiltersCount}
              </span>
            )}
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-micro ${
                showSecondaryOnMobile ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {/* Pestañas principales de estado (siempre visibles) */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {filterOptions.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onFilterChange(tab.id)}
                aria-pressed={active}
                className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:min-h-[34px] ${
                  active
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-rule bg-paper-3 text-ink-2 hover:border-rule-2 hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`measured rounded px-1.5 py-0.5 text-xs ${
                    active
                      ? 'border border-accent-ink/25 bg-accent-ink/10 text-accent-ink'
                      : 'bg-paper-2 text-muted'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filtros secundarios: colapsables en móvil (< 640px), visibles en sm+ */}
      <div
        id="dashboard-secondary-filters"
        className={showSecondaryOnMobile ? 'space-y-3' : 'hidden sm:block sm:space-y-3'}
      >
        {/* Filtro por tipo de servicio + chip de técnico activo */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs text-muted">
              <SlidersHorizontal className="h-3 w-3" />
              Servicio:
            </span>
            <button
              type="button"
              onClick={() => onServiceTypeChange('ALL')}
              aria-pressed={serviceTypeFilter === 'ALL'}
              className={`inline-flex min-h-[44px] items-center rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:min-h-[34px] sm:px-2.5 sm:py-1 ${
                serviceTypeFilter === 'ALL'
                  ? 'border-rule-2 bg-paper-3 text-ink'
                  : 'border-transparent text-muted hover:bg-paper-3 hover:text-ink'
              }`}
            >
              Todos
            </button>
            {SERVICE_TYPE_OPTIONS.map((type) => {
              const active = serviceTypeFilter === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => onServiceTypeChange(active ? 'ALL' : type)}
                  aria-pressed={active}
                  className={`inline-flex min-h-[44px] items-center rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro sm:min-h-[34px] sm:px-2.5 sm:py-1 ${
                    active
                      ? 'border-rule-2 bg-paper-3 text-ink'
                      : 'border-transparent text-muted hover:bg-paper-3 hover:text-ink'
                  }`}
                >
                  {SERVICE_TYPE_LABELS[type]}
                </button>
              );
            })}
          </div>

          {selectedTechnicianName && (
            <button
              type="button"
              onClick={onClearTechnicianFilter}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-accent/30 bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent transition-colors duration-micro hover:border-accent sm:min-h-[34px] sm:px-2.5 sm:py-1"
            >
              <span>Técnico: {selectedTechnicianName}</span>
              <X className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
            </button>
          )}
        </div>

        {/* Filtros avanzados de supervisión para ADMIN: Cliente y Rango de Fechas (16px anti-zoom iOS) */}
        {isAdmin && (
          <div className="space-y-2 border-t border-rule pt-2.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="min-w-0">
                <label
                  htmlFor="dash-client-filter"
                  className="mb-1 block text-xs font-medium text-muted"
                >
                  Cliente
                </label>
                <select
                  id="dash-client-filter"
                  value={clientFilter}
                  onChange={(e) => onClientFilterChange(e.target.value)}
                  className="field-input py-1.5 text-base sm:text-xs"
                >
                  <option value="">Todos los clientes</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="dash-date-from"
                  className="mb-1 block text-xs font-medium text-muted"
                >
                  Desde
                </label>
                <input
                  id="dash-date-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => onDateFromChange(e.target.value)}
                  aria-invalid={isDateRangeInvalid || undefined}
                  className={`field-input measured py-1.5 text-base sm:text-xs ${
                    isDateRangeInvalid ? 'border-bad' : ''
                  }`}
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="dash-date-to"
                  className="mb-1 block text-xs font-medium text-muted"
                >
                  Hasta
                </label>
                <input
                  id="dash-date-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => onDateToChange(e.target.value)}
                  aria-invalid={isDateRangeInvalid || undefined}
                  className={`field-input measured py-1.5 text-base sm:text-xs ${
                    isDateRangeInvalid ? 'border-bad' : ''
                  }`}
                />
              </div>
            </div>

            {isDateRangeInvalid && (
              <p
                role="alert"
                className="flex items-center gap-1.5 rounded-pill border border-bad/30 bg-bad-soft px-3 py-2 text-xs font-medium text-bad"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>La fecha &apos;Desde&apos; no puede ser posterior a &apos;Hasta&apos;.</span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
