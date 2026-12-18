import { Wrench } from 'lucide-react';
import type { ExecutiveWorkshopStatusRow } from '../../types';
import type { WorkshopStatus } from '../../types/workshop';
import { formatQuetzales } from '../workshop/utils';

const WORKSHOP_SEGMENT_COLORS: Record<WorkshopStatus, string> = {
  NEW: 'bg-ink-2',
  IN_PROGRESS: 'bg-cool',
  PENDING_APPROVAL: 'bg-accent',
  READY_FOR_DELIVERY: 'bg-ok',
  DELIVERED: 'bg-muted',
  CANCELLED: 'bg-bad',
};

interface WorkshopStatusBreakdownBarProps {
  rows: ExecutiveWorkshopStatusRow[];
  totalOrders: number;
  totalAmount: string;
}

export function WorkshopStatusBreakdownBar({
  rows,
  totalOrders,
  totalAmount,
}: WorkshopStatusBreakdownBarProps) {
  return (
    <section className="surface-card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex max-w-none items-center gap-2 text-sm font-medium text-ink">
          <Wrench className="h-4 w-4 shrink-0 text-muted" />
          <span>Estados de Taller Interno</span>
        </h2>
        <span className="text-xs text-muted">
          <span className="measured text-ink-2">{totalOrders}</span>{' '}
          {totalOrders === 1 ? 'orden' : 'órdenes'} ·{' '}
          <span className="measured font-medium text-ink">{formatQuetzales(totalAmount)}</span>
        </span>
      </div>

      {/* Barra segmentada proporcional */}
      <div
        role="img"
        aria-label={`Distribución porcentual de ${totalOrders} órdenes de taller por estado`}
        className="flex h-2 w-full overflow-hidden rounded-pill bg-paper-3"
      >
        {totalOrders > 0 &&
          rows.map((row) => {
            if (row.count <= 0) return null;
            const width = Math.min(100, Math.max(0, row.percentage));
            return (
              <div
                key={row.status}
                title={`${row.label}: ${row.count} (${row.percentage}%)`}
                className={`h-full transition-all duration-short ${
                  WORKSHOP_SEGMENT_COLORS[row.status]
                }`}
                style={{ width: `${width}%` }}
              />
            );
          })}
      </div>

      {/* Celdas resumen por estado */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {rows.map((row) => (
          <div
            key={row.status}
            className="flex flex-col justify-between gap-1 rounded-pill border border-rule bg-paper-3 px-3 py-2 text-xs"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`h-2 w-2 shrink-0 rounded-full ${WORKSHOP_SEGMENT_COLORS[row.status]}`}
              />
              <span className="truncate font-medium text-ink">{row.label}</span>
            </span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="measured text-ink-2">
                {row.count} <span className="text-muted">({row.percentage}%)</span>
              </span>
              {row.amount && Number.parseFloat(row.amount) > 0 && (
                <span className="measured text-[11px] text-muted">
                  {formatQuetzales(row.amount)}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
