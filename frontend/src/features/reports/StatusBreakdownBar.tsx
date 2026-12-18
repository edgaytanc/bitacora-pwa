import { Layers } from 'lucide-react';
import type { ExecutiveStatusRow, LogStatus } from '../../types';

const STATUS_SEGMENT_COLORS: Record<LogStatus, string> = {
  DRAFT: 'bg-muted',
  SYNCED: 'bg-cool',
  SIGNED: 'bg-accent',
  CLOSED: 'bg-ok',
};

const STATUS_DOT_COLORS: Record<LogStatus, string> = {
  DRAFT: 'bg-muted',
  SYNCED: 'bg-cool',
  SIGNED: 'bg-accent',
  CLOSED: 'bg-ok',
};

interface StatusBreakdownBarProps {
  rows: ExecutiveStatusRow[];
  totalLogs: number;
  activeStatus: LogStatus | '' | undefined;
  onToggleStatus: (status: LogStatus) => void;
}

export function StatusBreakdownBar({
  rows,
  totalLogs,
  activeStatus,
  onToggleStatus,
}: StatusBreakdownBarProps) {
  return (
    <section className="surface-card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex max-w-none items-center gap-2 text-sm font-medium text-ink">
          <Layers className="h-4 w-4 shrink-0 text-muted" />
          <span>Distribución por Estado (En sitio)</span>
        </h2>
        <span className="text-xs text-muted">
          Toca un estado para filtrar el reporte
        </span>
      </div>

      {/* Barra segmentada proporcional */}
      <div
        role="img"
        aria-label={`Distribución porcentual de ${totalLogs} bitácoras por estado`}
        className="flex h-2 w-full overflow-hidden rounded-pill bg-paper-3"
      >
        {totalLogs > 0 &&
          rows.map((row) => {
            if (row.count <= 0) return null;
            const width = Math.min(100, Math.max(0, row.percentage));
            return (
              <div
                key={row.status}
                title={`${row.label}: ${row.count} (${row.percentage}%)`}
                className={`h-full transition-all duration-short ${
                  STATUS_SEGMENT_COLORS[row.status]
                } ${activeStatus && activeStatus !== row.status ? 'opacity-35' : ''}`}
                style={{ width: `${width}%` }}
              />
            );
          })}
      </div>

      {/* Chips clicables por estado */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {rows.map((row) => {
          const isActive = activeStatus === row.status;
          return (
            <button
              key={row.status}
              type="button"
              aria-pressed={isActive}
              onClick={() => onToggleStatus(row.status)}
              className={`flex min-h-[44px] items-center justify-between gap-2 rounded-pill border px-3 py-2 text-left text-xs transition-colors duration-micro sm:min-h-[36px] ${
                isActive
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-rule bg-paper-3 text-ink hover:border-rule-2 hover:bg-paper'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT_COLORS[row.status]}`}
                />
                <span className="truncate font-medium">{row.label}</span>
              </span>
              <span className="measured shrink-0 text-ink-2">
                {row.count} <span className="text-muted">({row.percentage}%)</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
