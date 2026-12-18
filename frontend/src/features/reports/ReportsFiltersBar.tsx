import { AlertTriangle, ArrowLeftRight, Calendar, Filter, Layers } from 'lucide-react';
import {
  EXECUTIVE_CHANNEL_LABELS,
  LOG_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  type ExecutiveReportChannel,
  type ExecutiveReportFilters,
  type LogStatus,
  type ServiceType,
} from '../../types';
import {
  REPORT_CHANNELS,
  REPORT_LOG_STATUSES,
  REPORT_SERVICE_TYPES,
} from './offlineReportAggregator';
import type { ClientOption, DatePresetId, DatePresetOption, TechnicianOption } from './types';

interface ReportsFiltersBarProps {
  filters: ExecutiveReportFilters;
  hasActiveFilters: boolean;
  isDateRangeInvalid: boolean;
  isOnline: boolean;
  datePresets: DatePresetOption[];
  activePreset: DatePresetId | null;
  technicianOptions: TechnicianOption[];
  techniciansError: string | null;
  clientOptions: ClientOption[];
  onFilterChange: <K extends keyof ExecutiveReportFilters>(
    key: K,
    value: ExecutiveReportFilters[K]
  ) => void;
  onApplyDatePreset: (presetId: DatePresetId) => void;
  onSwapDateRange: () => void;
  onClearDateRange: () => void;
  onClearFilters: () => void;
  onRetryTechnicians: () => void;
}

export function ReportsFiltersBar({
  filters,
  hasActiveFilters,
  isDateRangeInvalid,
  isOnline,
  datePresets,
  activePreset,
  technicianOptions,
  techniciansError,
  clientOptions,
  onFilterChange,
  onApplyDatePreset,
  onSwapDateRange,
  onClearDateRange,
  onClearFilters,
  onRetryTechnicians,
}: ReportsFiltersBarProps) {
  const activeChannel: ExecutiveReportChannel = filters.channel || 'ALL';
  const isWorkshopOnly = activeChannel === 'WORKSHOP';

  return (
    <section className="surface-card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex max-w-none items-center gap-2 text-sm font-medium text-ink">
          <Filter className="h-4 w-4 shrink-0 text-muted" />
          <span>Filtros del reporte</span>
        </h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex min-h-[44px] items-center rounded-pill px-2.5 text-xs font-medium text-accent transition-colors duration-micro hover:bg-accent-soft sm:min-h-[32px]"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {/* Selector segmentado de canal + presets rápidos de periodo */}
      <div className="flex flex-col gap-3 border-b border-rule pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs text-muted">
            <Layers className="h-3.5 w-3.5" />
            <span>Canal:</span>
          </span>
          <div
            role="group"
            aria-label="Canal de servicio"
            className="inline-grid w-full grid-cols-3 rounded-pill border border-rule bg-paper-3 p-0.5 sm:inline-flex sm:w-auto"
          >
            {REPORT_CHANNELS.map((ch) => {
              const isSelected = activeChannel === ch;
              return (
                <button
                  key={ch}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onFilterChange('channel', ch)}
                  className={`min-h-[40px] rounded-[4px] px-3 text-xs font-medium transition-colors duration-micro focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus sm:min-h-[30px] sm:px-3 ${
                    isSelected
                      ? 'border border-rule-2 bg-paper-2 text-ink'
                      : 'border border-transparent text-muted hover:text-ink'
                  }`}
                >
                  {EXECUTIVE_CHANNEL_LABELS[ch]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-xs text-muted">
            <Calendar className="h-3.5 w-3.5" />
            <span>Periodo rápido:</span>
          </span>
          {datePresets.map((preset) => {
            const isActive = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onApplyDatePreset(preset.id)}
                className={`min-h-[44px] rounded-pill border px-3 text-xs font-medium transition-colors duration-micro sm:min-h-[32px] sm:px-2.5 ${
                  isActive
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-rule bg-paper-3 text-ink-2 hover:border-rule-2 hover:text-ink'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div>
          <label htmlFor="rep-date-from" className="mb-1 block text-xs text-muted">
            Desde
          </label>
          <input
            id="rep-date-from"
            type="date"
            value={filters.date_from || ''}
            max={filters.date_to || undefined}
            aria-invalid={isDateRangeInvalid || undefined}
            aria-describedby={isDateRangeInvalid ? 'rep-date-range-error' : undefined}
            onChange={(e) => onFilterChange('date_from', e.target.value)}
            className={`field-input measured text-base sm:text-xs ${
              isDateRangeInvalid ? 'border-bad' : ''
            }`}
          />
        </div>

        <div>
          <label htmlFor="rep-date-to" className="mb-1 block text-xs text-muted">
            Hasta
          </label>
          <input
            id="rep-date-to"
            type="date"
            value={filters.date_to || ''}
            min={filters.date_from || undefined}
            aria-invalid={isDateRangeInvalid || undefined}
            aria-describedby={isDateRangeInvalid ? 'rep-date-range-error' : undefined}
            onChange={(e) => onFilterChange('date_to', e.target.value)}
            className={`field-input measured text-base sm:text-xs ${
              isDateRangeInvalid ? 'border-bad' : ''
            }`}
          />
        </div>

        <div>
          <label htmlFor="rep-technician" className="mb-1 block text-xs text-muted">
            Técnico
          </label>
          <select
            id="rep-technician"
            value={filters.technician || ''}
            onChange={(e) => onFilterChange('technician', e.target.value)}
            className="field-input text-base sm:text-xs"
          >
            <option value="">Todos los técnicos</option>
            {technicianOptions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          {isOnline && techniciansError && (
            <div
              role="alert"
              className="mt-1 flex items-center justify-between gap-2 text-xs text-bad"
            >
              <span className="truncate" title={techniciansError}>
                {techniciansError}
              </span>
              <button
                type="button"
                onClick={onRetryTechnicians}
                className="inline-flex min-h-[44px] shrink-0 items-center px-1.5 font-medium underline hover:opacity-80 sm:min-h-[24px]"
              >
                Reintentar
              </button>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="rep-client" className="mb-1 block text-xs text-muted">
            Cliente
          </label>
          <select
            id="rep-client"
            value={filters.client || ''}
            onChange={(e) => onFilterChange('client', e.target.value)}
            className="field-input text-base sm:text-xs"
          >
            <option value="">Todos los clientes</option>
            {clientOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="rep-status" className="mb-1 block text-xs text-muted">
            Estado (En sitio)
          </label>
          <select
            id="rep-status"
            value={filters.status || ''}
            disabled={isWorkshopOnly}
            onChange={(e) => onFilterChange('status', (e.target.value as LogStatus | '') || '')}
            className="field-input text-base disabled:cursor-not-allowed disabled:opacity-50 sm:text-xs"
          >
            <option value="">{isWorkshopOnly ? 'Aplica solo en sitio' : 'Todos los estados'}</option>
            {REPORT_LOG_STATUSES.map((st) => (
              <option key={st} value={st}>
                {LOG_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="rep-service-type" className="mb-1 block text-xs text-muted">
            Tipo de servicio
          </label>
          <select
            id="rep-service-type"
            value={filters.service_type || ''}
            disabled={isWorkshopOnly}
            onChange={(e) =>
              onFilterChange('service_type', (e.target.value as ServiceType | '') || '')
            }
            className="field-input text-base disabled:cursor-not-allowed disabled:opacity-50 sm:text-xs"
          >
            <option value="">{isWorkshopOnly ? 'Aplica solo en sitio' : 'Todos los tipos'}</option>
            {REPORT_SERVICE_TYPES.map((st) => (
              <option key={st} value={st}>
                {SERVICE_TYPE_LABELS[st]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isDateRangeInvalid && (
        <div
          id="rep-date-range-error"
          role="alert"
          className="flex flex-col gap-2 rounded-pill border border-bad bg-bad-soft px-3.5 py-2.5 text-xs text-bad sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2 font-medium">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              La fecha &quot;Desde&quot; no puede ser posterior a &quot;Hasta&quot;. Ajusta el rango
              para consultar o exportar el reporte.
            </span>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSwapDateRange}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-bad/40 bg-paper-2 px-3 text-xs font-medium text-bad transition-colors duration-micro hover:bg-paper-3 sm:min-h-[32px] sm:px-2.5"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>Intercambiar fechas</span>
            </button>
            <button
              type="button"
              onClick={onClearDateRange}
              className="inline-flex min-h-[44px] items-center rounded-pill px-2.5 text-xs font-medium text-bad underline hover:opacity-80 sm:min-h-[32px]"
            >
              Limpiar fechas
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
