import { AlertTriangle, Building2, CloudOff, Plus, RefreshCw, RotateCcw } from 'lucide-react';
import type { ClientStatusFilter } from './useClientsManagement';

interface ClientsEmptyOrErrorStateProps {
  isAdmin: boolean;
  loadError: string | null;
  isOnline: boolean;
  totalClients: number;
  hasActiveFilters: boolean;
  search: string;
  statusFilter: ClientStatusFilter;
  onRetry: () => void;
  onClearFilters: () => void;
  onCreate: () => void;
}

export function ClientsEmptyOrErrorState({
  isAdmin,
  loadError,
  isOnline,
  totalClients,
  hasActiveFilters,
  search,
  statusFilter,
  onRetry,
  onClearFilters,
  onCreate,
}: ClientsEmptyOrErrorStateProps) {
  // 1. Error bloqueante (sin caché local y loadError activo)
  if (loadError && totalClients === 0) {
    return (
      <div
        role="alert"
        className="surface-card border-bad/40 bg-bad-soft/40 px-6 py-10 text-center"
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-bad/40 bg-bad-soft text-bad">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
          No se pudo cargar el catálogo de clientes
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-2">{loadError}</p>
        <div className="mt-4">
          <button
            type="button"
            onClick={onRetry}
            disabled={!isOnline}
            className="btn-primary min-h-[44px] whitespace-nowrap"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Reintentar</span>
          </button>
        </div>
      </div>
    );
  }

  // 2. Sin conexión y sin caché local
  if (!isOnline && totalClients === 0) {
    return (
      <div className="surface-card border-dashed px-6 py-10 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-accent/40 bg-accent-soft text-accent">
          <CloudOff className="h-5 w-5" />
        </div>
        <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
          Sin conexión y sin catálogo en caché local
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
          Aún no hay clientes guardados en este dispositivo. La gestión requiere conexión y el
          directorio se sincronizará automáticamente al reconectar.
        </p>
      </div>
    );
  }

  // 3. Vacío real (0 clientes en la organización)
  if (totalClients === 0) {
    return (
      <div className="surface-card border-dashed px-6 py-12 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-rule bg-paper-3 text-muted">
          <Building2 className="h-5 w-5" />
        </div>
        <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
          No hay clientes registrados
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
          Crea tu primer cliente para registrar órdenes de taller, bitácoras y asignaciones en
          campo.
        </p>
        {isOnline && (
          <div className="mt-4">
            <button
              type="button"
              onClick={onCreate}
              className="btn-primary min-h-[44px] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Crear primer cliente</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // 4. Vacío por filtros activos
  const filterSummaryParts: string[] = [];
  if (search.trim()) filterSummaryParts.push(`búsqueda "${search.trim()}"`);
  if (isAdmin && statusFilter === 'ACTIVE') filterSummaryParts.push('estado Activos');
  if (isAdmin && statusFilter === 'INACTIVE') filterSummaryParts.push('estado Inactivos');

  return (
    <div className="surface-card border-dashed px-6 py-12 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-rule bg-paper-3 text-muted">
        <Building2 className="h-5 w-5" />
      </div>
      <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
        Sin resultados para los filtros actuales
      </h2>
      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
        {filterSummaryParts.length > 0
          ? `No se encontraron coincidencias para ${filterSummaryParts.join(' · ')}.`
          : isAdmin
            ? 'Prueba con otro término de búsqueda o cambia el filtro de estado.'
            : 'Prueba con otro término de búsqueda.'}
      </p>
      {hasActiveFilters && (
        <div className="mt-4">
          <button
            type="button"
            onClick={onClearFilters}
            className="btn-secondary min-h-[44px] whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Limpiar filtros</span>
          </button>
        </div>
      )}
    </div>
  );
}
