import { AlertTriangle, CheckCircle2, ChevronRight, FilterX, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { LocalServiceLog } from '../../db/indexedDb';
import {
  LogBusinessStatusBadge,
  LogSyncStateBadge,
  ServiceTypeBadge,
} from '../../components/StatusBadges';
import { formatShortDate } from './formatters';

interface ServiceLogListProps {
  logs: LocalServiceLog[];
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

interface EquipmentPart {
  label?: string;
  value: string;
  isMeasured?: boolean;
}

export function ServiceLogList({
  logs,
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
}: ServiceLogListProps) {
  return (
    <div className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule bg-paper-3/60 px-4 py-2 text-xs text-muted">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-ink-2">Registro de bitácoras</span>
          <span className="border-l border-rule pl-2">
            <span className="measured text-ink-2">{logs.length}</span> resultado
            {logs.length === 1 ? '' : 's'}
          </span>
          {isLogsCacheTruncated && (
            <span className="border-l border-rule pl-2 text-muted">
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
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-pill border border-rule-2 bg-paper-2 px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors duration-micro hover:bg-paper-3 hover:text-ink sm:min-h-[30px] sm:px-2.5 sm:py-1"
          >
            <FilterX className="h-3.5 w-3.5 shrink-0" />
            <span>Limpiar filtros</span>
          </button>
        )}
      </div>

      <div className="divide-y divide-rule">
        {logs.map((log) => {
          const eqParts: EquipmentPart[] = [];
          if (log.equipmentInfo?.brand) {
            eqParts.push({ value: log.equipmentInfo.brand });
          }
          if (log.equipmentInfo?.model) {
            eqParts.push({ value: log.equipmentInfo.model });
          }
          if (log.equipmentInfo?.serial) {
            eqParts.push({ value: log.equipmentInfo.serial, isMeasured: true });
          }
          if (log.equipmentInfo?.asset_tag) {
            eqParts.push({
              label: 'Activo:',
              value: log.equipmentInfo.asset_tag,
              isMeasured: true,
            });
          }

          const checkedCount = (log.checklist || []).filter((c) => c.checked).length;
          const totalChecklist = (log.checklist || []).length;
          const hasSignature = Boolean(log.signatureUrl || log.signatureBlob);
          const isItemRetrying = retryingLogId === log.id || log.syncStatus === 'SYNCING';

          return (
            <div
              key={log.id}
              className="transition-colors duration-micro hover:bg-paper-3/60"
            >
              <Link
                to={`/logs/${log.id}`}
                className="group block px-4 py-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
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

                    <h2 className="mt-1.5 max-w-none truncate text-sm font-medium tracking-normal text-ink transition-colors duration-micro group-hover:text-accent">
                      {log.clientName}
                    </h2>

                    {eqParts.length > 0 && (
                      <div className="mt-1 flex flex-wrap items-center gap-y-0.5 text-xs text-ink-2">
                        {eqParts.map((part, idx) => (
                          <span
                            key={`${part.value}-${idx}`}
                            className={idx > 0 ? 'ml-2 border-l border-rule pl-2' : ''}
                          >
                            {part.label ? `${part.label} ` : ''}
                            {part.isMeasured ? (
                              <span className="measured">{part.value}</span>
                            ) : (
                              part.value
                            )}
                          </span>
                        ))}
                      </div>
                    )}

                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">
                      {log.findings}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-y-1 text-xs text-muted">
                      <span className="measured">{formatShortDate(log.startedAt)}</span>
                      {log.technicianName && (
                        <span className="ml-2.5 border-l border-rule pl-2.5 text-ink-2">
                          {log.technicianName}
                        </span>
                      )}
                      {totalChecklist > 0 && (
                        <span className="ml-2.5 inline-flex items-center gap-1 border-l border-rule pl-2.5 text-ink-2">
                          <CheckCircle2 className="h-3 w-3 text-ok" />
                          <span className="measured">
                            {checkedCount}/{totalChecklist}
                          </span>
                        </span>
                      )}
                      {hasSignature && log.signedByName && (
                        <span className="ml-2.5 truncate border-l border-rule pl-2.5 text-ok">
                          Firmó: {log.signedByName}
                        </span>
                      )}
                    </div>
                  </div>

                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted transition-colors duration-micro group-hover:text-accent" />
                </div>
              </Link>

              {log.syncStatus === 'ERROR' && (
                <div
                  role="alert"
                  className="mx-4 mb-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-pill border border-bad/30 bg-bad-soft px-3 py-2 text-xs text-bad"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="font-medium">
                      {log.syncError || 'No se pudo sincronizar esta bitácora con el servidor.'}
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
          );
        })}
      </div>
    </div>
  );
}
