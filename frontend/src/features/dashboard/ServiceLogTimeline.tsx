import { AlertTriangle, ChevronRight, FilterX, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  LogBusinessStatusBadge,
  LogSyncStateBadge,
  ServiceTypeBadge,
} from '../../components/StatusBadges';
import { formatTimeOnly } from './formatters';
import type { TimelineGroup } from './types';

interface ServiceLogTimelineProps {
  groups: TimelineGroup[];
  filteredCount: number;
  allLogsCount: number;
  isAdmin: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  isLogsCacheTruncated: boolean;
  totalRemoteLogsCount: number;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  retryingLogId: string | null;
  onRetrySingleLog: (logId: string) => Promise<void>;
}

export function ServiceLogTimeline({
  groups,
  filteredCount,
  allLogsCount,
  isAdmin,
  isOnline,
  isSyncing,
  isLogsCacheTruncated,
  totalRemoteLogsCount,
  hasActiveFilters,
  onClearFilters,
  retryingLogId,
  onRetrySingleLog,
}: ServiceLogTimelineProps) {
  return (
    <div className="space-y-5">
      {(isLogsCacheTruncated || hasActiveFilters) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-rule bg-paper-2 px-4 py-2.5 text-xs text-muted">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              <span className="measured text-ink-2">{filteredCount}</span> resultado
              {filteredCount === 1 ? '' : 's'}
            </span>
            {isLogsCacheTruncated && (
              <span className="border-l border-rule pl-2">
                Mostrando los últimos{' '}
                <span className="measured text-ink-2">{allLogsCount}</span> en caché local de{' '}
                <span className="measured text-ink-2">{totalRemoteLogsCount}</span> totales
                {isAdmin && (
                  <>
                    {' · '}
                    <Link
                      to="/reports"
                      className="font-medium text-accent underline underline-offset-2 hover:opacity-80"
                    >
                      Ver histórico en Reportes
                    </Link>
                  </>
                )}
              </span>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-pill border border-rule-2 bg-paper-3 px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors duration-micro hover:bg-paper hover:text-ink sm:min-h-[30px] sm:px-2.5 sm:py-1"
            >
              <FilterX className="h-3.5 w-3.5 shrink-0" />
              <span>Limpiar filtros</span>
            </button>
          )}
        </div>
      )}

      {groups.map((group) => (
        <div key={group.dateKey} className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-pill border border-rule bg-paper-3 px-2.5 py-1 text-xs font-medium capitalize text-ink">
              {group.label}
            </span>
            <span className="text-xs text-muted">
              <span className="measured text-ink-2">{group.items.length}</span> visita
              {group.items.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="relative space-y-2.5 pl-5 before:absolute before:bottom-2 before:left-[6px] before:top-2 before:w-px before:bg-rule-2">
            {group.items.map((log) => {
              const hasSignature = Boolean(log.signatureUrl || log.signatureBlob);
              const isItemRetrying = retryingLogId === log.id || log.syncStatus === 'SYNCING';

              return (
                <div key={log.id} className="relative">
                  <span
                    aria-hidden="true"
                    className={`absolute -left-5 top-4 h-3 w-3 rounded-full border-2 border-paper ${
                      log.syncStatus === 'ERROR'
                        ? 'bg-bad'
                        : log.syncStatus !== 'SYNCED'
                          ? 'bg-accent'
                          : log.status === 'SIGNED' || log.status === 'CLOSED'
                            ? 'bg-ok'
                            : 'bg-cool'
                    }`}
                  />

                  <div className="surface-card overflow-hidden transition-colors duration-micro hover:border-rule-2">
                    <Link
                      to={`/logs/${log.id}`}
                      className="group flex items-center justify-between gap-3 px-3.5 py-3 transition-colors duration-micro hover:bg-paper-3/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="measured text-xs text-muted">
                            {formatTimeOnly(log.startedAt)}
                          </span>
                          <span className="measured text-xs font-medium text-accent">
                            {log.correlative
                              ? `#${String(log.correlative).padStart(4, '0')}`
                              : 'LOCAL'}
                          </span>
                          <ServiceTypeBadge type={log.serviceType} />
                          <LogBusinessStatusBadge
                            logStatus={log.status}
                            hasSignature={hasSignature}
                          />
                          <LogSyncStateBadge syncStatus={log.syncStatus} />
                        </div>

                        <p className="mt-1.5 truncate text-sm font-medium text-ink transition-colors duration-micro group-hover:text-accent">
                          {log.clientName}
                        </p>
                        <p className="mt-0.5 line-clamp-1 text-xs text-muted">{log.findings}</p>
                      </div>

                      <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-colors duration-micro group-hover:text-accent" />
                    </Link>

                    {log.syncStatus === 'ERROR' && (
                      <div
                        role="alert"
                        className="mx-3.5 mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-pill border border-bad/30 bg-bad-soft px-3 py-2 text-xs text-bad"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span className="font-medium">
                            {log.syncError ||
                              'No se pudo sincronizar esta bitácora con el servidor.'}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={!isOnline || isSyncing || isItemRetrying}
                          onClick={() => void onRetrySingleLog(log.id)}
                          className="btn-secondary min-h-[44px] shrink-0 px-3 py-1.5 text-xs sm:min-h-[34px]"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 text-cool ${
                              isItemRetrying ? 'animate-spin motion-reduce:animate-none' : ''
                            }`}
                          />
                          <span>{isItemRetrying ? 'Reintentando…' : 'Reintentar'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
