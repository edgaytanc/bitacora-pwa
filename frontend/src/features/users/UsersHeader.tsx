import { Plus, RefreshCw } from 'lucide-react';

interface UsersHeaderProps {
  isOnline: boolean;
  loading: boolean;
  onRefresh: () => void;
  onCreate: () => void;
}

export function UsersHeader({ isOnline, loading, onRefresh, onCreate }: UsersHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="flex items-center gap-2.5">
          <h1 className="max-w-none text-2xl font-medium tracking-[-0.03em] text-ink">
            Usuarios y Roles
          </h1>
          <span className="inline-flex items-center rounded-pill border border-accent/30 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent lg:hidden">
            Admin
          </span>
        </div>
        <p className="mt-1 text-sm text-muted">
          Administra técnicos, personal de recepción y administradores dentro de tu organización.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRefresh}
          disabled={!isOnline || loading}
          className="btn-secondary whitespace-nowrap"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`}
          />
          <span>Actualizar</span>
        </button>

        <button
          type="button"
          onClick={onCreate}
          disabled={!isOnline}
          className="btn-primary whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Nuevo Usuario</span>
        </button>
      </div>
    </div>
  );
}
