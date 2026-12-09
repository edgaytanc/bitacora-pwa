import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  CloudOff,
  Database,
  ExternalLink,
  FileText,
  RefreshCw,
  Wifi,
  X,
} from 'lucide-react';
import { db } from '../db/indexedDb';
import { useSync } from '../context/SyncContext';
import { ASSIGNMENT_STATUS_LABELS, SERVICE_TYPE_LABELS } from '../types';

function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function SyncStatusBadge() {
  const navigate = useNavigate();
  const {
    isOnline,
    isSyncing,
    pendingCount,
    errorCount,
    lastSyncedAt,
    lastSyncMessage,
    syncNow,
    syncSingleLog,
    syncSingleAssignment,
    syncDrawerOpen,
    openSyncDrawer,
    closeSyncDrawer,
  } = useSync();

  const [retryingId, setRetryingId] = useState<string | null>(null);
  const drawerPanelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const queuedLogs = useLiveQuery(
    () =>
      db.serviceLogs
        .where('syncStatus')
        .anyOf(['PENDING', 'SYNCING', 'ERROR'])
        .reverse()
        .sortBy('updatedAt'),
    [],
    []
  );

  const queuedAssignments = useLiveQuery(
    () =>
      db.serviceAssignments
        .where('syncStatus')
        .anyOf(['PENDING', 'SYNCING', 'ERROR'])
        .reverse()
        .sortBy('updatedAt'),
    [],
    []
  );

  useEffect(() => {
    if (!syncDrawerOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.requestAnimationFrame(() => {
      drawerPanelRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeSyncDrawer();
        return;
      }
      if (e.key === 'Tab' && drawerPanelRef.current) {
        const focusables = Array.from(
          drawerPanelRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || !drawerPanelRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !drawerPanelRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [syncDrawerOpen, closeSyncDrawer]);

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
    ? `Última sincronización: ${formatShortTime(lastSyncedAt)}`
    : 'Abrir panel de cola local';

  const handleRetryLog = async (logId: string) => {
    setRetryingId(logId);
    try {
      await syncSingleLog(logId);
    } catch {
      // El error actualizado se refleja directamente en caché local (syncError)
    } finally {
      setRetryingId(null);
    }
  };

  const handleRetryAssignment = async (assignmentId: string) => {
    setRetryingId(assignmentId);
    try {
      await syncSingleAssignment(assignmentId);
    } catch {
      // El error actualizado se refleja directamente en caché local (syncError)
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <>
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={openSyncDrawer}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border px-2.5 text-xs font-medium transition-colors duration-micro hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:h-9 sm:min-h-0 ${statusClasses}`}
          aria-expanded={syncDrawerOpen}
          aria-haspopup="dialog"
          aria-label={`Estado de red: ${statusLabel}. ${pendingCount} pendiente${pendingCount === 1 ? '' : 's'}, ${errorCount} con error. Abrir panel de cola offline`}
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
              className={`measured ml-0.5 inline-flex min-w-[1.25rem] items-center justify-center rounded px-1.5 py-0.5 text-[11px] font-medium leading-none ${
                errorCount > 0
                  ? 'bg-bad text-bad-ink'
                  : !isOnline
                    ? 'bg-accent text-accent-ink'
                    : 'bg-cool text-cool-ink'
              }`}
            >
              {pendingCount}
            </span>
          )}
        </button>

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
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-pill border border-rule-2 bg-paper-2 px-2.5 text-xs font-medium text-ink transition-colors duration-micro hover:bg-paper-3 disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:min-h-0 sm:min-w-0"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${
              isSyncing ? 'animate-spin text-cool motion-reduce:animate-none' : 'text-muted'
            }`}
          />
          <span className="hidden md:inline">
            {isSyncing ? 'Sincronizando…' : 'Sincronizar'}
          </span>
        </button>
      </div>

      {/* Drawer / Panel de Cola Offline montado en Portal para escapar del stacking context del header */}
      {syncDrawerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sync-queue-drawer-title"
            onClick={closeSyncDrawer}
            className="fixed inset-0 z-modal flex justify-end bg-ink/40 backdrop-blur-[1px]"
          >
            <div
              ref={drawerPanelRef}
              tabIndex={-1}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full max-w-md flex-col border-l border-rule bg-paper-2 text-ink focus:outline-none"
            >
              {/* Cabecera */}
              <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-4 sm:px-5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-cool">
                    <Database className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h2
                      id="sync-queue-drawer-title"
                      className="max-w-none truncate text-base font-medium text-ink"
                    >
                      Cola de Sincronización
                    </h2>
                    <p className="text-xs text-muted">
                      {isOnline ? 'Conexión activa' : 'Sin conexión a internet'}
                      {lastSyncedAt ? (
                        <>
                          {' · Última sync '}
                          <span className="measured">{formatShortTime(lastSyncedAt)}</span>
                        </>
                      ) : (
                        ''
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeSyncDrawer}
                  aria-label="Cerrar panel de cola"
                  className="flex h-11 w-11 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink sm:h-9 sm:w-9"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Estado resumen */}
              <div className="space-y-2 border-b border-rule bg-paper-3 px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-ink-2">
                    Pendientes:{' '}
                    <span className="measured text-ink">{pendingCount}</span>
                  </span>
                  <span
                    className={`font-medium ${errorCount > 0 ? 'text-bad' : 'text-muted'}`}
                  >
                    Con error:{' '}
                    <span className="measured">{errorCount}</span>
                  </span>
                </div>
                {lastSyncMessage && (
                  <p
                    role="status"
                    className={`text-xs ${errorCount > 0 ? 'text-bad' : 'text-ink-2'}`}
                  >
                    {lastSyncMessage}
                  </p>
                )}
                {!isOnline && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-accent">
                    <CloudOff className="h-3.5 w-3.5 shrink-0" />
                    Los registros locales se enviarán automáticamente al recuperar señal.
                  </p>
                )}
              </div>

              {/* Listado de elementos en cola */}
              <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
                {queuedLogs.length === 0 && queuedAssignments.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-card border border-rule bg-paper-3 px-4 py-10 text-center">
                    <CheckCircle2 className="h-8 w-8 text-ok" />
                    <p className="mt-2.5 text-sm font-medium text-ink">
                      Todo sincronizado
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      No hay bitácoras ni asignaciones pendientes en este dispositivo.
                    </p>
                  </div>
                ) : (
                  <>
                    {queuedLogs.length > 0 && (
                      <div className="space-y-2.5">
                        <p className="text-xs font-medium text-muted">
                          Bitácoras en cola (<span className="measured">{queuedLogs.length}</span>)
                        </p>
                        {queuedLogs.map((log) => {
                          const isErr = log.syncStatus === 'ERROR';
                          const isItemSyncing =
                            log.syncStatus === 'SYNCING' || retryingId === log.id;
                          return (
                            <div
                              key={log.id}
                              className={`space-y-2.5 rounded-card border p-3.5 ${
                                isErr
                                  ? 'border-bad/40 bg-bad-soft'
                                  : 'border-rule bg-paper-3'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="flex items-center gap-1.5 truncate text-sm font-medium text-ink">
                                    <FileText className="h-3.5 w-3.5 shrink-0 text-accent" />
                                    <span className="truncate">{log.clientName}</span>
                                  </p>
                                  <p className="mt-0.5 text-xs text-muted">
                                    {SERVICE_TYPE_LABELS[log.serviceType]} ·{' '}
                                    <span className="measured">
                                      {formatShortTime(log.updatedAt)}
                                    </span>
                                  </p>
                                </div>

                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
                                    isErr
                                      ? 'border-bad/40 bg-paper-2 text-bad'
                                      : isItemSyncing
                                        ? 'border-cool/40 bg-cool-soft text-cool'
                                        : 'border-accent/40 bg-accent-soft text-accent'
                                  }`}
                                >
                                  {isErr ? (
                                    <>
                                      <AlertTriangle className="h-3 w-3" />
                                      Error
                                    </>
                                  ) : isItemSyncing ? (
                                    <>
                                      <RefreshCw className="h-3 w-3 animate-spin motion-reduce:animate-none" />
                                      Enviando
                                    </>
                                  ) : (
                                    <>
                                      <Clock className="h-3 w-3" />
                                      Pendiente
                                    </>
                                  )}
                                </span>
                              </div>

                              {log.syncError && (
                                <p
                                  role="alert"
                                  className="rounded-pill border border-bad/30 bg-paper-2 px-2.5 py-2 text-xs text-bad"
                                >
                                  {log.syncError}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                <button
                                  type="button"
                                  disabled={!isOnline || isSyncing || isItemSyncing}
                                  onClick={() => void handleRetryLog(log.id)}
                                  className="btn-primary min-h-[44px] px-3 py-1.5 text-xs sm:min-h-[36px]"
                                >
                                  <RefreshCw
                                    className={`h-3.5 w-3.5 ${
                                      isItemSyncing
                                        ? 'animate-spin motion-reduce:animate-none'
                                        : ''
                                    }`}
                                  />
                                  <span>Reintentar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    closeSyncDrawer();
                                    navigate(`/logs/${log.id}`);
                                  }}
                                  className="btn-secondary min-h-[44px] px-3 py-1.5 text-xs sm:min-h-[36px]"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  <span>Abrir bitácora</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {queuedAssignments.length > 0 && (
                      <div className="space-y-2.5">
                        <p className="text-xs font-medium text-muted">
                          Asignaciones por actualizar (
                          <span className="measured">{queuedAssignments.length}</span>)
                        </p>
                        {queuedAssignments.map((item) => {
                          const isErr = item.syncStatus === 'ERROR';
                          const isItemSyncing =
                            item.syncStatus === 'SYNCING' || retryingId === item.id;
                          const targetStatus = item.pendingStatus || item.status;
                          return (
                            <div
                              key={item.id}
                              className={`space-y-2.5 rounded-card border p-3.5 ${
                                isErr
                                  ? 'border-bad/40 bg-bad-soft'
                                  : 'border-rule bg-paper-3'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="flex items-center gap-1.5 truncate text-sm font-medium text-ink">
                                    <CalendarCheck2 className="h-3.5 w-3.5 shrink-0 text-cool" />
                                    <span className="truncate">{item.title}</span>
                                  </p>
                                  <p className="mt-0.5 text-xs text-muted">
                                    {item.clientName} · Estado:{' '}
                                    {ASSIGNMENT_STATUS_LABELS[targetStatus]}
                                  </p>
                                </div>
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
                                    isErr
                                      ? 'border-bad/40 bg-paper-2 text-bad'
                                      : isItemSyncing
                                        ? 'border-cool/40 bg-cool-soft text-cool'
                                        : 'border-accent/40 bg-accent-soft text-accent'
                                  }`}
                                >
                                  {isErr ? 'Error' : isItemSyncing ? 'Enviando' : 'Pendiente'}
                                </span>
                              </div>

                              {item.syncError && (
                                <p
                                  role="alert"
                                  className="rounded-pill border border-bad/30 bg-paper-2 px-2.5 py-2 text-xs text-bad"
                                >
                                  {item.syncError}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                <button
                                  type="button"
                                  disabled={!isOnline || isSyncing || isItemSyncing}
                                  onClick={() => void handleRetryAssignment(item.id)}
                                  className="btn-primary min-h-[44px] px-3 py-1.5 text-xs sm:min-h-[36px]"
                                >
                                  <RefreshCw
                                    className={`h-3.5 w-3.5 ${
                                      isItemSyncing
                                        ? 'animate-spin motion-reduce:animate-none'
                                        : ''
                                    }`}
                                  />
                                  <span>Reintentar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    closeSyncDrawer();
                                    navigate('/assignments');
                                  }}
                                  className="btn-secondary min-h-[44px] px-3 py-1.5 text-xs sm:min-h-[36px]"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  <span>Ver asignaciones</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Footer de acción global */}
              <div className="flex items-center justify-between gap-2 border-t border-rule px-4 py-3 safe-bottom sm:px-5">
                <button
                  type="button"
                  onClick={closeSyncDrawer}
                  className="btn-secondary"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  disabled={!isOnline || isSyncing}
                  onClick={() => void syncNow()}
                  className="btn-primary flex-1 sm:flex-none"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${
                      isSyncing ? 'animate-spin motion-reduce:animate-none' : ''
                    }`}
                  />
                  <span>{isSyncing ? 'Sincronizando…' : 'Sincronizar todo ahora'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
