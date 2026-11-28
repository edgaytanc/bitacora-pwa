import { AlertTriangle, CloudOff, RefreshCw, Wifi } from 'lucide-react';
import { useSync } from '../context/SyncContext';

export function SyncStatusBadge() {
  const { isOnline, isSyncing, pendingCount, errorCount, syncNow } = useSync();

  return (
    <div className="flex items-center gap-2">
      {/* Indicador de conectividad + pendientes */}
      <div
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
          !isOnline
            ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40'
            : errorCount > 0
              ? 'bg-red-500/20 text-red-200 ring-1 ring-red-400/40'
              : pendingCount > 0
                ? 'bg-blue-500/20 text-blue-200 ring-1 ring-blue-400/40'
                : 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
        }`}
        role="status"
        aria-live="polite"
      >
        {!isOnline ? (
          <CloudOff className="h-3.5 w-3.5 shrink-0" />
        ) : errorCount > 0 ? (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <Wifi className="h-3.5 w-3.5 shrink-0" />
        )}

        <span>{isOnline ? 'En línea' : 'Sin red'}</span>

        {pendingCount > 0 && (
          <span className="ml-0.5 inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-white/20 px-1.5 py-0.2 text-[11px] font-bold text-white">
            {pendingCount}
          </span>
        )}
      </div>

      {/* Botón manual de sincronización */}
      <button
        type="button"
        onClick={() => void syncNow()}
        disabled={!isOnline || isSyncing}
        title={
          !isOnline
            ? 'Sin conexión a internet'
            : isSyncing
              ? 'Sincronizando...'
              : 'Sincronizar ahora'
        }
        className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-100 ring-1 ring-slate-700 transition hover:bg-slate-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
        <span className="hidden sm:inline">{isSyncing ? 'Sincronizando' : 'Sincronizar'}</span>
      </button>
    </div>
  );
}
