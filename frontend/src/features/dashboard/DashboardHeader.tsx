import { BarChart3, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatShortDate } from './formatters';

interface DashboardHeaderProps {
  isAdmin: boolean;
  lastSyncedAt: string | null;
  lastSyncMessage: string | null;
}

export function DashboardHeader({
  isAdmin,
  lastSyncedAt,
  lastSyncMessage,
}: DashboardHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="max-w-none text-2xl font-medium text-ink">
          {isAdmin ? 'Tablero de Supervisión' : 'Mi Operación en Campo'}
        </h1>
        <p className="mt-1 text-xs text-muted">
          {lastSyncedAt ? (
            <>
              Última sincronización:{' '}
              <span className="measured text-ink-2">{formatShortDate(lastSyncedAt)}</span>
              {lastSyncMessage ? ` · ${lastSyncMessage}` : ''}
            </>
          ) : lastSyncMessage ? (
            lastSyncMessage
          ) : isAdmin ? (
            'Bitácoras de toda tu organización sincronizadas en tiempo real'
          ) : (
            'Tus visitas técnicas registradas en local y sincronizadas'
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isAdmin && (
          <Link to="/reports" className="btn-secondary">
            <BarChart3 className="h-4 w-4 text-cool" />
            <span>Reportes</span>
          </Link>
        )}
        <Link to="/new" className="btn-primary hidden sm:inline-flex">
          <Plus className="h-4 w-4" />
          <span>Nueva Bitácora</span>
        </Link>
      </div>
    </div>
  );
}
