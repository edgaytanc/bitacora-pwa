import { AlertTriangle, CloudOff, RefreshCw, Wifi } from 'lucide-react';
import { useSync } from '../context/SyncContext';

export function SyncStatusBadge() {
  const { isOnline, isSyncing, pendingCount, errorCount, lastSyncedAt, syncNow } = useSync();

  const statusClasses = !isOnline
    ? 'bg-amber-500/15 text-amber-800 ring-amber-500/30 dark:text-amber-300'
    : errorCount > 0
      ? 'bg-rose-500/15 text-rose-700 ring-rose-500/30 dark:text-rose-300'
      : isSyncing
        ? 'bg-cyan-500/15 text-cyan-700 ring-cyan-500/30 dark:text-cyan-300'
        : pendingCount > 0
          ? 'bg-indigo-500/15 text-indigo-700 ring-indigo-500/30 dark:text-indigo-300'
          : 'bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300';

  const statusLabel = !isOnline
    ? 'Offline'
    : isSyncing
      ? 'Sincronizando'
      : errorCount > 0
        ? 'Error'
        : 'Online';

  const lastSyncTooltip = lastSyncedAt
    ? `Última sincronización: ${new Date(lastSyncedAt).toLocaleTimeString('es-MX', {
        hour: '2-digit',
        minute: '2-digit',
      })}`
    : 'Sincronizar cola local';

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {/* Pill de conectividad y cola local */}
      <div
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-semibold ring-1 transition-colors ${statusClasses}`}
        role="status"
        aria-live="polite"
        title={lastSyncTooltip}
      >
        {!isOnline ? (
          <CloudOff className="h-3.5 w-3.5 shrink-0" />
        ) : errorCount > 0 ? (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <span className="relative flex h-2 w-2 shrink-0">
            {isSyncing && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
            )}
            <Wifi className="sr-only" />
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                isSyncing
                  ? 'bg-cyan-500'
                  : pendingCount > 0
                    ? 'bg-indigo-500'
                    : 'bg-emerald-500'
              }`}
            />
          </span>
        )}

        <span className="leading-none">{statusLabel}</span>

        {pendingCount > 0 && (
          <span
            title={`${pendingCount} elemento(s) en cola local`}
            className={`ml-0.5 inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
              errorCount > 0
                ? 'bg-rose-600 text-white'
                : !isOnline
                  ? 'bg-amber-600 text-white'
                  : 'bg-indigo-600 text-white dark:bg-indigo-500'
            }`}
          >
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
              ? 'Sincronizando bitácoras...'
              : lastSyncTooltip
        }
        aria-label={isSyncing ? 'Sincronizando' : 'Sincronizar ahora'}
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin text-cyan-500' : ''}`} />
        <span className="hidden md:inline">{isSyncing ? 'Sincronizando...' : 'Sincronizar'}</span>
      </button>
    </div>
  );
}
