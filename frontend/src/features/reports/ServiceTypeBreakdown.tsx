import { ArrowUpRight, BarChart3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  ExecutiveReportFilters,
  ExecutiveServiceTypeRow,
  ServiceType,
} from '../../types';
import { buildDashboardLogsUrl } from './utils';

// Paleta categórica sobria sin asociar mantenimiento correctivo al rojo de error del sistema
const SERVICE_BAR_COLORS: Record<ServiceType, string> = {
  PREVENTIVE: 'bg-ok',
  CORRECTIVE: 'bg-accent',
  INSTALLATION: 'bg-cool',
  SURVEY: 'bg-ink-2',
};

interface ServiceTypeBreakdownProps {
  rows: ExecutiveServiceTypeRow[];
  totalLogs: number;
  filters: ExecutiveReportFilters;
  onToggleServiceType: (serviceType: ServiceType) => void;
}

export function ServiceTypeBreakdown({
  rows,
  totalLogs,
  filters,
  onToggleServiceType,
}: ServiceTypeBreakdownProps) {
  return (
    <section className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-5 py-3.5">
        <h2 className="flex max-w-none items-center gap-2 text-sm font-medium text-ink">
          <BarChart3 className="h-4 w-4 shrink-0 text-muted" />
          <span>Desglose por Tipo de Servicio (En sitio)</span>
        </h2>
        <span className="text-xs text-muted">
          <span className="measured text-ink-2">{totalLogs}</span>{' '}
          {totalLogs === 1 ? 'bitácora en total' : 'bitácoras en total'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-px bg-rule sm:grid-cols-2">
        {rows.map((row) => {
          const isActive = filters.service_type === row.service_type;
          const clampedPct = Math.min(100, Math.max(0, row.percentage));
          const drilldownUrl = buildDashboardLogsUrl(filters, {
            service_type: row.service_type,
          });
          return (
            <div
              key={row.service_type}
              className={`flex flex-col justify-between p-4 transition-colors duration-micro ${
                isActive ? 'bg-accent-soft/40' : 'bg-paper-2'
              }`}
            >
              <button
                type="button"
                aria-pressed={isActive}
                onClick={() => onToggleServiceType(row.service_type)}
                className="block w-full rounded-pill text-left transition-opacity duration-micro hover:opacity-90"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="inline-flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                    <span>{row.label}</span>
                    {isActive && (
                      <span className="rounded-pill border border-accent/40 bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                        Filtrado
                      </span>
                    )}
                  </span>
                  <span className="measured text-xs text-ink-2">
                    {row.count} ({row.percentage}%)
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`Participación de servicio ${row.label}`}
                  aria-valuenow={clampedPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="mt-2.5 h-1.5 w-full overflow-hidden rounded-pill bg-paper-3"
                >
                  <div
                    className={`h-full ${SERVICE_BAR_COLORS[row.service_type] || 'bg-accent'}`}
                    style={{ width: `${clampedPct}%` }}
                  />
                </div>
                <div className="mt-2.5 flex items-center justify-between text-xs text-muted">
                  <span>
                    Cerradas / firmadas:{' '}
                    <span className="measured text-ok">{row.closed_or_signed}</span>
                  </span>
                  <span>
                    Abiertas:{' '}
                    <span
                      className={`measured ${row.open_or_pending > 0 ? 'text-accent' : 'text-ink-2'}`}
                    >
                      {row.open_or_pending}
                    </span>
                  </span>
                </div>
              </button>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-rule/70 pt-1 text-xs sm:pt-2">
                <span className="text-muted">
                  {isActive ? 'Toca arriba para quitar filtro' : 'Toca arriba para filtrar'}
                </span>
                <Link
                  to={drilldownUrl}
                  className="inline-flex min-h-[44px] items-center gap-1 font-medium text-cool transition-colors duration-micro hover:underline sm:min-h-0"
                >
                  <span>Ver bitácoras</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
