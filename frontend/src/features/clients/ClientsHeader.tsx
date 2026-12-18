import { Plus, RefreshCw } from 'lucide-react';

interface ClientsHeaderProps {
  isAdmin: boolean;
  isOnline: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onCreate: () => void;
}

export function ClientsHeader({
  isAdmin,
  isOnline,
  refreshing,
  onRefresh,
  onCreate,
}: ClientsHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="max-w-none text-2xl font-medium tracking-[-0.03em] text-ink">
            {isAdmin ? 'Gestión de Clientes' : 'Directorio de Clientes'}
          </h1>
          {isAdmin && (
            <span className="inline-flex items-center rounded-pill border border-accent/30 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent lg:hidden">
              Admin
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-muted">
          {isAdmin
            ? 'Administra el directorio de clientes para servicio en sitio y taller. Los cambios se sincronizan para uso offline.'
            : 'Consulta, registra y actualiza clientes activos para recepción en taller y atención técnica.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRefresh}
          disabled={!isOnline || refreshing}
          className="btn-secondary whitespace-nowrap"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
          />
          <span>Actualizar</span>
        </button>

        <button
          type="button"
          onClick={onCreate}
          disabled={!isOnline}
          title={!isOnline ? 'Requiere conexión a internet para crear clientes' : 'Crear cliente'}
          className="btn-primary whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Nuevo Cliente</span>
        </button>
      </div>
    </div>
  );
}
