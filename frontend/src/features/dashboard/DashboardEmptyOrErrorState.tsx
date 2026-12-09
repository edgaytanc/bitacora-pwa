import { AlertTriangle, CloudOff, FileText, FilterX, Plus, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';

type EmptyOrErrorMode = 'network-error' | 'empty' | 'filtered-empty';

interface DashboardEmptyOrErrorStateProps {
  mode: EmptyOrErrorMode;
  isOnline: boolean;
  isSyncing: boolean;
  errorMessage?: string | null;
  isDateRangeInvalid?: boolean;
  hasActiveFilters: boolean;
  onRetry: () => Promise<void>;
  onClearFilters: () => void;
}

export function DashboardEmptyOrErrorState({
  mode,
  isOnline,
  isSyncing,
  errorMessage,
  isDateRangeInvalid = false,
  hasActiveFilters,
  onRetry,
  onClearFilters,
}: DashboardEmptyOrErrorStateProps) {
  if (mode === 'network-error') {
    return (
      <div
        role="alert"
        className="surface-card border-bad/40 bg-bad-soft/40 px-6 py-12 text-center"
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-bad/30 bg-bad-soft text-bad">
          {isOnline ? (
            <AlertTriangle className="h-5 w-5" />
          ) : (
            <CloudOff className="h-5 w-5" />
          )}
        </div>
        <h2 className="mx-auto mt-3 max-w-none text-base font-medium tracking-normal text-ink">
          No pudimos cargar las bitácoras
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-bad">
          {errorMessage || 'No fue posible conectar con el servidor. Verifica tu red e intenta de nuevo.'}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            disabled={!isOnline || isSyncing}
            onClick={() => void onRetry()}
            className="btn-primary"
          >
            <RefreshCw
              className={`h-4 w-4 ${isSyncing ? 'animate-spin motion-reduce:animate-none' : ''}`}
            />
            <span>{isSyncing ? 'Reintentando…' : 'Reintentar'}</span>
          </button>
          <Link to="/new" className="btn-secondary">
            <Plus className="h-4 w-4" />
            <span>Nueva Bitácora</span>
          </Link>
        </div>
      </div>
    );
  }

  if (mode === 'filtered-empty') {
    return (
      <div className="surface-card border-dashed px-6 py-12 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill bg-paper-3 text-muted">
          <FilterX className="h-5 w-5" />
        </div>
        <h2 className="mx-auto mt-3 max-w-none text-base font-medium tracking-normal text-ink">
          Sin coincidencias para los filtros actuales
        </h2>
        <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
          {isDateRangeInvalid
            ? "La fecha 'Desde' es posterior a 'Hasta'. Ajusta el rango o limpia los filtros activos."
            : 'Ajusta el término de búsqueda o limpia los filtros activos para volver a ver tus registros.'}
        </p>
        {hasActiveFilters && (
          <div className="mt-5 flex justify-center">
            <button type="button" onClick={onClearFilters} className="btn-primary">
              <FilterX className="h-4 w-4" />
              <span>Limpiar filtros</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="surface-card border-dashed px-6 py-12 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill bg-paper-3 text-muted">
        <FileText className="h-5 w-5" />
      </div>
      <h2 className="mx-auto mt-3 max-w-none text-base font-medium tracking-normal text-ink">
        Aún no hay bitácoras registradas
      </h2>
      <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
        Registra tu primera visita técnica en campo. Funciona incluso sin conexión a internet.
      </p>
      <div className="mt-5 flex justify-center">
        <Link to="/new" className="btn-primary">
          <Plus className="h-4 w-4" />
          <span>Crear primera bitácora</span>
        </Link>
      </div>
    </div>
  );
}
