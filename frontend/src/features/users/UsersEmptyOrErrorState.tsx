import { AlertTriangle, CloudOff, Plus, RefreshCw, RotateCcw, Users } from 'lucide-react';
import { USER_ROLE_LABELS } from '../../types';
import type { UserRoleFilter, UserStatusFilter } from './useUsersManagement';

interface UsersEmptyOrErrorStateProps {
  loadError: string | null;
  isOnline: boolean;
  totalUsers: number;
  hasActiveFilters: boolean;
  search: string;
  roleFilter: UserRoleFilter;
  statusFilter: UserStatusFilter;
  onRetry: () => void;
  onClearFilters: () => void;
  onCreate: () => void;
}

export function UsersEmptyOrErrorState({
  loadError,
  isOnline,
  totalUsers,
  hasActiveFilters,
  search,
  roleFilter,
  statusFilter,
  onRetry,
  onClearFilters,
  onCreate,
}: UsersEmptyOrErrorStateProps) {
  // 1. Error bloqueante (sin datos cargados y loadError activo)
  if (loadError && totalUsers === 0) {
    return (
      <div
        role="alert"
        className="surface-card border-bad/40 bg-bad-soft/40 px-6 py-10 text-center"
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-bad/40 bg-bad-soft text-bad">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
          No se pudieron cargar los usuarios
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

  // 2. Sin conexión sin datos locales
  if (!isOnline && totalUsers === 0) {
    return (
      <div className="surface-card border-dashed px-6 py-10 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-accent/40 bg-accent-soft text-accent">
          <CloudOff className="h-5 w-5" />
        </div>
        <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
          Administración de usuarios no disponible sin conexión
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
          La consulta y gestión de cuentas, roles y contraseñas requiere conexión activa con el
          servidor. Al recuperar señal, el directorio se cargará automáticamente.
        </p>
      </div>
    );
  }

  // 3. Vacío real (0 registros en la organización)
  if (totalUsers === 0) {
    return (
      <div className="surface-card border-dashed px-6 py-12 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-rule bg-paper-3 text-muted">
          <Users className="h-5 w-5" />
        </div>
        <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
          No hay usuarios registrados
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
          Crea el primer operador o administrador para comenzar a asignar bitácoras en tu
          organización.
        </p>
        {isOnline && (
          <div className="mt-4">
            <button
              type="button"
              onClick={onCreate}
              className="btn-primary min-h-[44px] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Crear primer usuario</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // 4. Vacío por filtros activos
  const filterSummaryParts: string[] = [];
  if (search.trim()) filterSummaryParts.push(`búsqueda "${search.trim()}"`);
  if (roleFilter !== 'ALL') filterSummaryParts.push(`rol ${USER_ROLE_LABELS[roleFilter]}`);
  if (statusFilter === 'ACTIVE') filterSummaryParts.push('estado Activos');
  if (statusFilter === 'INACTIVE') filterSummaryParts.push('estado Inactivos');

  return (
    <div className="surface-card border-dashed px-6 py-12 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-rule bg-paper-3 text-muted">
        <Users className="h-5 w-5" />
      </div>
      <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
        Sin usuarios para los filtros actuales
      </h2>
      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
        {filterSummaryParts.length > 0
          ? `No se encontraron coincidencias para ${filterSummaryParts.join(' · ')}.`
          : 'Prueba ajustando la búsqueda o los filtros de rol y estado.'}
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
