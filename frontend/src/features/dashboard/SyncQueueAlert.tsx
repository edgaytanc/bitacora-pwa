import { AlertTriangle, Clock, CloudOff, RefreshCw } from 'lucide-react';
import { formatQueueBreakdown } from './formatters';

interface SyncQueueAlertProps {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  errorCount: number;
  pendingLogsCount: number;
  pendingAssignmentsCount: number;
  errorLogsCount: number;
  errorAssignmentsCount: number;
  lastPullError: string | null;
  allLogsCount: number;
  onSyncNow: () => Promise<void>;
}

export function SyncQueueAlert({
  isOnline,
  isSyncing,
  pendingCount,
  errorCount,
  pendingLogsCount,
  pendingAssignmentsCount,
  errorLogsCount,
  errorAssignmentsCount,
  lastPullError,
  allLogsCount,
  onSyncNow,
}: SyncQueueAlertProps) {
  if (pendingCount === 0 && !(lastPullError && allLogsCount > 0)) {
    return null;
  }

  return (
    <div className="space-y-3">
      {/* Aviso prioritario de cola local / errores (desglosado por bitácoras y asignaciones) */}
      {pendingCount > 0 && (
        <div
          role={errorCount > 0 ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-3 text-xs ${
            errorCount > 0
              ? 'border-bad/30 bg-bad-soft text-bad'
              : 'border-accent/30 bg-accent-soft text-accent'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            {errorCount > 0 ? (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            ) : !isOnline ? (
              <CloudOff className="h-4 w-4 shrink-0" />
            ) : (
              <Clock className="h-4 w-4 shrink-0" />
            )}
            <span className="font-medium">
              {errorCount > 0 ? (
                <>
                  <span className="measured">
                    {formatQueueBreakdown(errorLogsCount, errorAssignmentsCount)}
                  </span>{' '}
                  con error al sincronizar. Revisa o reintenta.
                </>
              ) : isOnline ? (
                <>
                  <span className="measured">
                    {formatQueueBreakdown(pendingLogsCount, pendingAssignmentsCount)}
                  </span>{' '}
                  en cola local esperando sincronización.
                </>
              ) : (
                <>
                  <span className="measured">
                    {formatQueueBreakdown(pendingLogsCount, pendingAssignmentsCount)}
                  </span>{' '}
                  {pendingLogsCount + pendingAssignmentsCount === 1
                    ? 'resguardada en este dispositivo esperando conexión.'
                    : 'resguardadas en este dispositivo esperando conexión.'}
                </>
              )}
            </span>
          </div>
          {isOnline && (
            <button
              type="button"
              onClick={() => void onSyncNow()}
              disabled={isSyncing}
              className="btn-secondary min-h-[44px] px-3 py-1.5 text-xs sm:min-h-[34px]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-cool ${
                  isSyncing ? 'animate-spin motion-reduce:animate-none' : ''
                }`}
              />
              <span>{isSyncing ? 'Sincronizando…' : 'Sincronizar ahora'}</span>
            </button>
          )}
        </div>
      )}

      {/* Aviso no bloqueante de error al actualizar desde el servidor (preservando caché local) */}
      {lastPullError && allLogsCount > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-bad/30 bg-bad-soft px-4 py-3 text-xs text-bad"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0">
              <p className="font-medium">
                No se pudo actualizar desde el servidor. Mostrando los registros guardados en este
                dispositivo.
              </p>
              <p className="mt-0.5 text-bad/90">{lastPullError}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={!isOnline || isSyncing}
            onClick={() => void onSyncNow()}
            className="btn-secondary min-h-[44px] shrink-0 px-3 py-1.5 text-xs sm:min-h-[34px]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-cool ${
                isSyncing ? 'animate-spin motion-reduce:animate-none' : ''
              }`}
            />
            <span>{isSyncing ? 'Reintentando…' : 'Reintentar'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
