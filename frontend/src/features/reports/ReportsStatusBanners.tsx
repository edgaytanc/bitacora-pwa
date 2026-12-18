import { AlertTriangle, CloudOff, RefreshCw, X } from 'lucide-react';
import type { ExecutiveReportChannel } from '../../types';
import type { ReportFeedback } from './types';
import { formatReportDateTime } from './utils';

interface ReportsStatusBannersProps {
  isOfflineMode: boolean;
  isOnline: boolean;
  channel: ExecutiveReportChannel;
  isLogsCacheTruncated: boolean;
  localLogsCount: number;
  totalRemoteLogsCount: number;
  hasNonBlockingError: boolean;
  useLocalFallbackOnError: boolean;
  loadError: string | null;
  lastGeneratedAt: string | undefined;
  loading: boolean;
  isDateRangeInvalid: boolean;
  exportFeedback: ReportFeedback | null;
  onRetry: () => void;
  onDismissExportFeedback: () => void;
}

export function ReportsStatusBanners({
  isOfflineMode,
  isOnline,
  channel,
  isLogsCacheTruncated,
  localLogsCount,
  totalRemoteLogsCount,
  hasNonBlockingError,
  useLocalFallbackOnError,
  loadError,
  lastGeneratedAt,
  loading,
  isDateRangeInvalid,
  exportFeedback,
  onRetry,
  onDismissExportFeedback,
}: ReportsStatusBannersProps) {
  return (
    <>
      {isOfflineMode && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-card border border-accent bg-accent-soft px-4 py-3 text-xs text-ink"
        >
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <div className="space-y-1">
            <p>
              Modo offline: métricas calculadas localmente solo para{' '}
              <strong className="font-medium text-ink">Servicio en Sitio</strong>. Los datos de{' '}
              <strong className="font-medium text-ink">Taller Interno</strong> y la exportación
              PDF/CSV requieren conexión a internet.
            </p>
            {channel === 'WORKSHOP' && (
              <p className="font-medium text-ink">
                Cambia el canal a &quot;En sitio&quot; o &quot;Todos&quot; para consultar las
                bitácoras almacenadas en este dispositivo mientras recuperas conexión.
              </p>
            )}
            {isLogsCacheTruncated && channel !== 'WORKSHOP' && (
              <p className="font-medium text-ink">
                Estimación basada en <span className="measured">{localLogsCount}</span> de{' '}
                <span className="measured">
                  {totalRemoteLogsCount > 0 ? totalRemoteLogsCount : localLogsCount}
                </span>{' '}
                bitácoras sincronizadas en este dispositivo.
              </p>
            )}
          </div>
        </div>
      )}

      {hasNonBlockingError && loadError && (
        <div
          role="alert"
          className="flex flex-col gap-2.5 rounded-card border border-bad bg-bad-soft px-4 py-3 text-xs text-bad sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2 font-medium">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {loadError} Mostrando último corte guardado (
              <span className="measured">{formatReportDateTime(lastGeneratedAt)}</span>).
            </span>
          </div>
          <button
            type="button"
            disabled={loading || isDateRangeInvalid}
            onClick={onRetry}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-pill border border-bad/40 bg-paper-2 px-3 text-xs font-medium text-bad transition-colors duration-micro hover:bg-paper-3 sm:min-h-[32px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Reintentar</span>
          </button>
        </div>
      )}

      {useLocalFallbackOnError && loadError && isOnline && (
        <div
          role="status"
          className="flex flex-col gap-2.5 rounded-card border border-accent bg-accent-soft px-4 py-3 text-xs text-ink sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <div className="space-y-1">
              <p>
                Mostrando estimación local de{' '}
                <strong className="font-medium text-ink">Servicio en Sitio</strong> porque el
                servidor no respondió ({loadError}). Los datos de{' '}
                <strong className="font-medium text-ink">Taller Interno</strong> requieren conexión
                activa con el servidor.
              </p>
              {isLogsCacheTruncated && (
                <p className="font-medium text-ink">
                  Estimación basada en <span className="measured">{localLogsCount}</span> de{' '}
                  <span className="measured">
                    {totalRemoteLogsCount > 0 ? totalRemoteLogsCount : localLogsCount}
                  </span>{' '}
                  bitácoras sincronizadas en este dispositivo.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={loading || isDateRangeInvalid}
            onClick={onRetry}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-pill border border-rule-2 bg-paper-2 px-3 text-xs font-medium text-ink transition-colors duration-micro hover:bg-paper-3 sm:min-h-[32px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Reintentar servidor</span>
          </button>
        </div>
      )}

      {exportFeedback && (
        <div
          role={exportFeedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-card border px-4 py-2.5 text-xs font-medium ${
            exportFeedback.type === 'ok'
              ? 'border-ok bg-ok-soft text-ok'
              : 'border-bad bg-bad-soft text-bad'
          }`}
        >
          <span>{exportFeedback.text}</span>
          <button
            type="button"
            onClick={onDismissExportFeedback}
            aria-label="Cerrar aviso"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill transition-colors duration-micro hover:bg-paper-2/60 sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
