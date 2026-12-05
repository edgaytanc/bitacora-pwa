import { AlertTriangle, CloudOff, RefreshCw, Wifi } from 'lucide-react';
import { useSync } from '../context/SyncContext';

export function SyncStatusBadge() {
  const { isOnline, isSyncing, pendingCount, errorCount, lastSyncedAt, syncNow } = useSync();

  const statusClasses = !isOnline
    ? 'border-accent/40 bg-accent-soft text-accent'
    : errorCount > 0
      ? 'border-bad/40 bg-bad-soft text-bad'
      : isSyncing
        ? 'border-cool/40 bg-cool-soft text-cool'
        : pendingCount > 0
          ? 'border-cool/40 bg-cool-soft text-cool'
          : 'border-ok/40 bg-ok-soft text-ok';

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
    <div className="flex items-center gap-2">
      <div
        className={`inline-flex h-9 items-center gap-1.5 rounded-pill border px-2.5 text-xs font-medium transition-colors duration-micro ${statusClasses}`}
        role="status"
        aria-live="polite"
        title={lastSyncTooltip}
      >
        {!isOnline ? (
          <CloudOff className="h-3.5 w-3.5 shrink-0" />
        ) : errorCount > 0 ? (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <Wifi className="h-3.5 w-3.5 shrink-0" />
        )}

        <span className="leading-none">{statusLabel}</span>

        {pendingCount > 0 && (
          <span
            title={`${pendingCount} elemento(s) en cola local`}
            className={`measured ml-0.5 inline-flex min-w-[1.25rem] items-center justify-center rounded px-1.5 py-0.5 text-[11px] font-medium leading-none ${
              errorCount > 0
                ? 'bg-bad text-accent-ink'
                : !isOnline
                  ? 'bg-accent text-accent-ink'
                  : 'bg-cool text-accent-ink'
            }`}
          >
            {pendingCount}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={() => void syncNow()}
        disabled={!isOnline || isSyncing}
        title={
          !isOnline
            ? 'Sin conexión a internet'
            : isSyncing
              ? 'Sincronizando bitácoras…'
              : lastSyncTooltip
        }
        aria-label={isSyncing ? 'Sincronizando' : 'Sincronizar ahora'}
        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-pill border border-rule-2 bg-paper-2 px-2.5 text-xs font-medium text-ink transition-colors duration-micro hover:bg-paper-3 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin text-cool motion-reduce:animate-none' : 'text-muted'}`} />
        <span className="hidden md:inline">{isSyncing ? 'Sincronizando…' : 'Sincronizar'}</span>
      </button>
    </div>
  );
}
