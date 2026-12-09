import { Database } from 'lucide-react';
import type { ExecutiveReportSummary } from '../../types';

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}

interface ReportsKpiStripProps {
  summary: ExecutiveReportSummary;
  pendingCount: number;
  errorCount: number;
  onOpenSyncDrawer: () => void;
}

export function ReportsKpiStrip({
  summary,
  pendingCount,
  errorCount,
  onOpenSyncDrawer,
}: ReportsKpiStripProps) {
  const completionWidth = Math.min(100, Math.max(0, summary.completion_rate));
  const clientCoveragePct =
    summary.active_clients_count > 0
      ? Math.min(
          100,
          Math.round((summary.clients_served_count / summary.active_clients_count) * 100)
        )
      : 0;
  const hasSyncQueueActivity = pendingCount > 0 || errorCount > 0;
  const remainingPending = Math.max(0, pendingCount - errorCount);

  return (
    <div className="space-y-2.5">
      <section
        aria-label="Resumen ejecutivo"
        className="panels grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]"
      >
        <div className="flex flex-col justify-between p-5">
          <span className="text-xs text-muted">Total de bitácoras</span>
          <div className="mt-2 flex items-baseline justify-between gap-4">
            <p className="measured text-4xl font-medium leading-none tracking-[-0.03em] text-ink sm:text-[2.75rem]">
              {summary.total_logs}
            </p>
            <div className="text-right">
              <p className="measured text-xl font-medium leading-none text-ok">
                {summary.completion_rate}%
              </p>
              <span className="mt-1 block text-xs text-muted">Tasa de cierre</span>
            </div>
          </div>
          <div
            role="progressbar"
            aria-label="Tasa de cierre de bitácoras"
            aria-valuenow={completionWidth}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-4 h-1.5 w-full overflow-hidden rounded-pill bg-paper-3"
          >
            <div className="h-full bg-ok" style={{ width: `${completionWidth}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <span>
              <span className="measured text-ink-2">{summary.clients_served_count}</span>{' '}
              {pluralize(summary.clients_served_count, 'cliente', 'clientes')}
            </span>
            <span>
              <span className="measured text-ink-2">{summary.technicians_active_count}</span>{' '}
              {pluralize(summary.technicians_active_count, 'técnico', 'técnicos')}
            </span>
          </div>
        </div>

        <div className="flex flex-col justify-between p-5">
          <span className="text-xs text-muted">Cerradas / Firmadas</span>
          <p className="measured mt-3 text-2xl font-medium leading-none text-ok">
            {summary.closed_or_signed}
          </p>
          <p className="mt-4 text-xs text-muted">
            <span className="measured text-ink-2">{summary.signed_count}</span>{' '}
            {pluralize(summary.signed_count, 'firmada', 'firmadas')} ·{' '}
            <span className="measured text-ink-2">{summary.closed_count}</span>{' '}
            {pluralize(summary.closed_count, 'cerrada', 'cerradas')}
          </p>
        </div>

        <div className="flex flex-col justify-between p-5">
          <span className="text-xs text-muted">Abiertas / En proceso</span>
          <p
            className={`measured mt-3 text-2xl font-medium leading-none ${
              summary.open_or_pending > 0 ? 'text-accent' : 'text-ink'
            }`}
          >
            {summary.open_or_pending}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span>
              <span className="measured text-ink-2">{summary.draft_count}</span>{' '}
              {pluralize(summary.draft_count, 'borrador', 'borradores')}
            </span>
            <span>
              <span className="measured text-ink-2">{summary.synced_count}</span>{' '}
              {pluralize(summary.synced_count, 'sincronizada', 'sincronizadas')}
            </span>
          </div>
        </div>

        <div className="flex flex-col justify-between p-5">
          <span className="text-xs text-muted">Cobertura de clientes</span>
          <div className="mt-3 flex items-baseline gap-1.5">
            <p className="measured text-2xl font-medium leading-none text-cool">
              {summary.clients_served_count}
            </p>
            <span className="measured text-xs text-muted">/ {summary.active_clients_count}</span>
          </div>
          <p className="mt-4 text-xs text-muted">
            {summary.active_clients_count > 0 ? (
              <>
                <span className="measured text-ink-2">{clientCoveragePct}%</span> de clientes activos
                atendidos
              </>
            ) : (
              'Sin clientes activos registrados'
            )}
          </p>
        </div>
      </section>

      {hasSyncQueueActivity && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-card border px-4 py-2.5 text-xs ${
            errorCount > 0
              ? 'border-bad/50 bg-bad-soft text-bad'
              : 'border-accent/40 bg-accent-soft text-ink'
          }`}
        >
          <div className="flex items-center gap-2">
            <Database className="h-3.5 w-3.5 shrink-0" />
            <span>
              Cola local de este dispositivo:{' '}
              {errorCount > 0 ? (
                <>
                  <span className="measured font-medium">{errorCount}</span>{' '}
                  {pluralize(errorCount, 'elemento', 'elementos')} con error de sincronización
                  {remainingPending > 0 ? (
                    <>
                      {' '}
                      y <span className="measured font-medium">{remainingPending}</span>{' '}
                      {pluralize(remainingPending, 'pendiente', 'pendientes')}
                    </>
                  ) : null}
                  .
                </>
              ) : (
                <>
                  <span className="measured font-medium">{pendingCount}</span>{' '}
                  {pluralize(pendingCount, 'elemento pendiente', 'elementos pendientes')} de subir.
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenSyncDrawer}
            className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-pill border border-rule-2 bg-paper-2 px-3 text-xs font-medium text-ink transition-colors duration-micro hover:bg-paper-3 sm:min-h-[32px] sm:px-2.5"
          >
            Abrir cola de sincronización
          </button>
        </div>
      )}
    </div>
  );
}
