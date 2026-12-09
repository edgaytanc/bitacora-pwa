import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CloudOff,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import type { LocalServiceLog } from '../../db/indexedDb';

interface LogSyncBannerProps {
  log: LocalServiceLog;
  isOnline: boolean;
  isSyncing: boolean;
  showJustSavedBanner: boolean;
  savedOfflineInitial: boolean;
  onDismissJustSaved: () => void;
  onRetrySync: () => void;
}

/**
 * Unifica el aviso inmediato tras guardar (/new) y el estado de cola/error offline
 * en un único banner contextual para evitar mensajes duplicados apilados.
 */
export function LogSyncBanner({
  log,
  isOnline,
  isSyncing,
  showJustSavedBanner,
  savedOfflineInitial,
  onDismissJustSaved,
  onRetrySync,
}: LogSyncBannerProps) {
  const isSynced = log.syncStatus === 'SYNCED';

  if (isSynced && !showJustSavedBanner) {
    return null;
  }

  if (isSynced && showJustSavedBanner) {
    return (
      <div
        role="status"
        className="flex items-start justify-between gap-2 rounded-card border border-ok/40 bg-ok-soft px-4 py-3 text-xs text-ok"
      >
        <div className="flex items-start gap-2.5 py-1">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">
              {log.correlative ? (
                <>
                  Sincronizada en servidor (Folio{' '}
                  <span className="measured">#{String(log.correlative).padStart(4, '0')}</span>)
                </>
              ) : (
                'Sincronizada en servidor'
              )}
            </p>
            <p className="mt-0.5 text-ink-2">
              Tu bitácora, evidencia y estado ya están respaldados en el servidor.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismissJustSaved}
          aria-label="Ocultar aviso de guardado"
          className="-mr-1.5 -mt-1 flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-pill text-current opacity-80 transition-opacity duration-micro hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-[36px] sm:min-w-[36px]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (log.syncStatus === 'ERROR') {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-bad/40 bg-bad-soft px-4 py-3 text-xs text-bad"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
          <div>
            <p className="font-medium">
              {showJustSavedBanner
                ? 'Guardada en este dispositivo, pero falló la sincronización'
                : 'Error al sincronizar esta bitácora'}
            </p>
            <p className="mt-0.5 text-ink-2">
              {log.syncError || 'Reintenta el envío cuando la red esté estable.'}
            </p>
          </div>
        </div>

        {isOnline && (
          <button
            type="button"
            onClick={onRetrySync}
            disabled={isSyncing}
            className="btn-primary whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin motion-reduce:animate-none' : ''}`}
            />
            <span>Reintentar ahora</span>
          </button>
        )}
      </div>
    );
  }

  if (log.syncStatus === 'SYNCING') {
    return (
      <div
        role="status"
        className="flex items-start gap-2.5 rounded-card border border-cool/40 bg-cool-soft px-4 py-3 text-xs text-cool"
      >
        <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" />
        <div>
          <p className="font-medium">Sincronizando bitácora con el servidor…</p>
          <p className="mt-0.5 text-ink-2">
            Enviando datos y archivos adjuntos al servidor.
          </p>
        </div>
      </div>
    );
  }

  // PENDING
  const isOfflinePending = !isOnline || savedOfflineInitial;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-accent/40 bg-accent-soft px-4 py-3 text-xs text-accent"
    >
      <div className="flex items-start gap-2.5">
        {isOfflinePending ? (
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        ) : (
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        )}
        <div>
          <p className="font-medium">
            {isOfflinePending
              ? 'Guardada en este dispositivo (cola offline)'
              : 'Guardada localmente (pendiente de subir al servidor)'}
          </p>
          <p className="mt-0.5 text-ink-2">
            {isOnline
              ? 'Puedes subirla ahora o esperar la sincronización automática.'
              : 'Se enviará automáticamente en cuanto recuperes conexión a internet.'}
          </p>
        </div>
      </div>

      {isOnline && (
        <button
          type="button"
          onClick={onRetrySync}
          disabled={isSyncing}
          className="btn-primary whitespace-nowrap"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin motion-reduce:animate-none' : ''}`}
          />
          <span>Sincronizar ahora</span>
        </button>
      )}
    </div>
  );
}
