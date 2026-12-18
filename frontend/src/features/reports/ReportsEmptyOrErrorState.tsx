import {
  AlertTriangle,
  CalendarCheck2,
  ClipboardList,
  Database,
  FilterX,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ScopeChip } from './types';

export type ReportsEmptyOrErrorMode = 'error' | 'empty' | 'filtered-empty';

interface ReportsEmptyOrErrorStateProps {
  mode: ReportsEmptyOrErrorMode;
  errorMessage?: string | null;
  scopeChips?: ScopeChip[];
  localLogsCount?: number;
  loading?: boolean;
  onRetry?: () => void;
  onUseLocalFallback?: () => void;
  onClearFilters?: () => void;
}

export function ReportsEmptyOrErrorState({
  mode,
  errorMessage,
  scopeChips = [],
  localLogsCount = 0,
  loading = false,
  onRetry,
  onUseLocalFallback,
  onClearFilters,
}: ReportsEmptyOrErrorStateProps) {
  if (mode === 'error') {
    return (
      <section
        role="alert"
        className="surface-card flex flex-col items-center px-5 py-8 text-center"
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-pill border border-bad/40 bg-bad-soft text-bad">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <h2 className="mt-3 max-w-none text-base font-medium text-ink">
          No se pudo cargar el reporte ejecutivo
        </h2>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">
          {errorMessage || 'Ocurrió un problema de conexión con el servidor.'}
        </p>
        <div className="mt-5 flex w-full max-w-md flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-center">
          {onRetry && (
            <button
              type="button"
              disabled={loading}
              onClick={onRetry}
              className="btn-primary min-h-[44px] sm:min-h-[40px]"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Reintentar</span>
            </button>
          )}
          {onUseLocalFallback && (
            <button
              type="button"
              onClick={onUseLocalFallback}
              className="btn-secondary min-h-[44px] sm:min-h-[40px]"
            >
              <Database className="h-4 w-4 text-cool" />
              <span>
                Ver estimación con caché local
                {localLogsCount > 0 ? ` (${localLogsCount})` : ''}
              </span>
            </button>
          )}
        </div>
      </section>
    );
  }

  if (mode === 'filtered-empty') {
    return (
      <section className="surface-card flex flex-col items-center px-5 py-8 text-center">
        <span className="flex h-11 w-11 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-muted">
          <FilterX className="h-5 w-5" />
        </span>
        <h2 className="mt-3 max-w-none text-base font-medium text-ink">
          Sin registros para los criterios seleccionados
        </h2>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">
          Ajusta el canal, el periodo o limpia los filtros activos para volver a consultar la
          operación.
        </p>

        {scopeChips.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            {scopeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1 rounded-pill border border-rule bg-paper-3 px-2.5 py-1 text-xs text-ink-2"
              >
                <span className="text-muted">{chip.label}:</span>
                <span className="font-medium text-ink">{chip.value}</span>
              </span>
            ))}
          </div>
        )}

        {onClearFilters && (
          <div className="mt-5">
            <button
              type="button"
              onClick={onClearFilters}
              className="btn-primary min-h-[44px]"
            >
              <FilterX className="h-4 w-4" />
              <span>Limpiar filtros</span>
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="surface-card flex flex-col items-center px-5 py-8 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-muted">
        <ClipboardList className="h-5 w-5" />
      </span>
      <h2 className="mt-3 max-w-none text-base font-medium text-ink">
        Aún no hay servicios registrados
      </h2>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">
        Cuando tu equipo registre bitácoras en sitio u órdenes de taller interno, verás aquí los
        indicadores ejecutivos unificados por técnico, cliente y canal.
      </p>
      <div className="mt-5 flex w-full max-w-md flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-center">
        <Link to="/new" className="btn-primary min-h-[44px] sm:min-h-[40px]">
          <PlusCircle className="h-4 w-4" />
          <span>Nueva bitácora</span>
        </Link>
        <Link to="/workshop" className="btn-secondary min-h-[44px] sm:min-h-[40px]">
          <CalendarCheck2 className="h-4 w-4" />
          <span>Ir a Taller</span>
        </Link>
      </div>
    </section>
  );
}
