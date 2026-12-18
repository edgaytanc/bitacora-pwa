import { Clock, Cloud, CloudOff, Loader2, X } from 'lucide-react';
import type { ReportDataSource, ScopeChip, ScopeFilterKey } from './types';
import { formatReportDateTime } from './utils';

interface ReportsScopeSummaryProps {
  periodLabel: string;
  generatedAt: string;
  dataSource: ReportDataSource;
  isRefreshing: boolean;
  scopeChips: ScopeChip[];
  onRemoveFilter: (key: ScopeFilterKey) => void;
  onClearAll: () => void;
}

export function ReportsScopeSummary({
  periodLabel,
  generatedAt,
  dataSource,
  isRefreshing,
  scopeChips,
  onRemoveFilter,
  onClearAll,
}: ReportsScopeSummaryProps) {
  const isServer = dataSource === 'server';

  return (
    <section
      aria-label="Alcance y frescura del reporte"
      className="surface-card flex flex-col gap-2.5 px-4 py-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span className="text-muted">
            Alcance: <span className="font-medium text-ink">{periodLabel}</span>
          </span>

          <span
            className={`inline-flex items-center gap-1 rounded-pill border px-2 py-0.5 text-[11px] font-medium ${
              isServer
                ? 'border-ok/30 bg-ok-soft text-ok'
                : 'border-accent/40 bg-accent-soft text-accent'
            }`}
          >
            {isServer ? <Cloud className="h-3 w-3" /> : <CloudOff className="h-3 w-3" />}
            <span>{isServer ? 'Servidor' : 'Caché local offline'}</span>
          </span>

          {isRefreshing && (
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1 rounded-pill border border-cool/30 bg-cool-soft px-2 py-0.5 text-[11px] font-medium text-cool"
            >
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>Actualizando métricas…</span>
            </span>
          )}
        </div>

        <div className="inline-flex items-center gap-1.5 text-muted">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>
            Corte: <span className="measured text-ink-2">{formatReportDateTime(generatedAt)}</span>
          </span>
        </div>
      </div>

      {scopeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-rule pt-2.5">
          {scopeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-pill border border-rule-2 bg-paper-3 pl-2.5 pr-0.5 text-xs text-ink sm:min-h-[28px] sm:pr-1"
            >
              <span className="text-muted">{chip.label}:</span>
              <span className="font-medium text-ink">{chip.value}</span>
              <button
                type="button"
                onClick={() => onRemoveFilter(chip.key)}
                aria-label={`Quitar filtro ${chip.label}: ${chip.value}`}
                className="flex h-11 w-11 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-2 hover:text-ink sm:h-6 sm:w-6"
              >
                <X className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
              </button>
            </span>
          ))}

          {scopeChips.length > 1 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex min-h-[44px] items-center rounded-pill px-2.5 text-xs font-medium text-accent transition-colors duration-micro hover:bg-accent-soft sm:min-h-[28px]"
            >
              Limpiar todos
            </button>
          )}
        </div>
      )}
    </section>
  );
}
