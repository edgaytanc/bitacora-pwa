import { useMemo, useState } from 'react';
import { ArrowUpRight, Filter, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ExecutiveReportFilters, ExecutiveTechnicianRow } from '../../types';
import type { TechnicianSortKey } from './types';
import { buildDashboardLogsUrl, formatReportDateTime } from './utils';

interface TechnicianBreakdownSectionProps {
  rows: ExecutiveTechnicianRow[];
  filters: ExecutiveReportFilters;
  onToggleTechnician: (technicianId: string) => void;
}

function toTimestamp(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

export function TechnicianBreakdownSection({
  rows,
  filters,
  onToggleTechnician,
}: TechnicianBreakdownSectionProps) {
  const [sortKey, setSortKey] = useState<TechnicianSortKey>('total_logs');

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      if (sortKey === 'open_or_pending') {
        if (b.open_or_pending !== a.open_or_pending) return b.open_or_pending - a.open_or_pending;
        return b.total_logs - a.total_logs;
      }
      if (sortKey === 'completion_rate_asc') {
        if (a.completion_rate !== b.completion_rate) return a.completion_rate - b.completion_rate;
        return b.open_or_pending - a.open_or_pending;
      }
      if (sortKey === 'last_activity') {
        const diff = toTimestamp(b.last_activity) - toTimestamp(a.last_activity);
        if (diff !== 0) return diff;
        return b.total_logs - a.total_logs;
      }
      if (b.total_logs !== a.total_logs) return b.total_logs - a.total_logs;
      return a.technician_name.localeCompare(b.technician_name, 'es');
    });
    return copy;
  }, [rows, sortKey]);

  return (
    <section className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-5 py-3.5">
        <div className="flex items-center gap-2">
          <h2 className="flex max-w-none items-center gap-2 text-sm font-medium text-ink">
            <Users className="h-4 w-4 shrink-0 text-muted" />
            <span>Desglose por Técnico</span>
          </h2>
          <span className="measured rounded-pill border border-rule bg-paper-3 px-2 py-0.5 text-xs text-ink-2">
            {rows.length}
          </span>
        </div>

        {rows.length > 1 && (
          <div className="flex items-center gap-1.5">
            <label htmlFor="rep-tech-sort" className="text-xs text-muted">
              Orden:
            </label>
            <select
              id="rep-tech-sort"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as TechnicianSortKey)}
              className="min-h-[44px] rounded-pill border border-rule-2 bg-paper-3 px-2.5 py-1 text-base text-ink sm:min-h-[32px] sm:text-xs"
            >
              <option value="total_logs">Más bitácoras</option>
              <option value="open_or_pending">Más abiertas</option>
              <option value="completion_rate_asc">Menor tasa de cierre</option>
              <option value="last_activity">Última actividad</option>
            </select>
          </div>
        )}
      </div>

      {sortedRows.length === 0 ? (
        <p className="p-6 text-center text-xs text-muted">
          Sin bitácoras registradas por técnico en este corte.
        </p>
      ) : (
        <>
          {/* Vista móvil en tarjetas (< md) */}
          <div className="divide-y divide-rule md:hidden">
            {sortedRows.map((row) => {
              const isActive = filters.technician === row.technician_id;
              const drilldownUrl = buildDashboardLogsUrl(filters, {
                technician: row.technician_id,
              });
              return (
                <div
                  key={row.technician_id}
                  className={`space-y-3 p-4 transition-colors duration-micro ${
                    isActive ? 'bg-accent-soft/40' : 'bg-paper-2'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">
                        {row.technician_name}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        Tasa de cierre:{' '}
                        <span className="measured text-ink-2">{row.completion_rate}%</span>
                      </p>
                    </div>
                    {isActive && (
                      <span className="shrink-0 rounded-pill border border-accent/40 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                        Filtrado
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-pill border border-rule bg-paper-3 px-3 py-2 text-center text-xs">
                    <div>
                      <span className="block text-[11px] text-muted">Bitácoras</span>
                      <span className="measured font-medium text-ink">{row.total_logs}</span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-muted">Cerradas</span>
                      <span className="measured font-medium text-ok">{row.closed_or_signed}</span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-muted">Abiertas</span>
                      <span
                        className={`measured font-medium ${
                          row.open_or_pending > 0 ? 'text-accent' : 'text-ink-2'
                        }`}
                      >
                        {row.open_or_pending}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-muted">
                    Última actividad:{' '}
                    <span className="measured text-ink-2">
                      {formatReportDateTime(row.last_activity)}
                    </span>
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => onToggleTechnician(row.technician_id)}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-pill border px-3 text-xs font-medium transition-colors duration-micro ${
                        isActive
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-rule-2 bg-paper-2 text-ink hover:bg-paper-3'
                      }`}
                    >
                      <Filter className="h-3.5 w-3.5" />
                      <span>{isActive ? 'Quitar filtro' : 'Filtrar'}</span>
                    </button>
                    <Link
                      to={drilldownUrl}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-pill border border-rule-2 bg-paper-2 px-3 text-xs font-medium text-cool transition-colors duration-micro hover:bg-paper-3"
                    >
                      <span>Ver bitácoras</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Vista escritorio en tabla hairline (md+) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <caption className="visually-hidden">
                Desglose de bitácoras agrupadas por técnico
              </caption>
              <thead className="border-b border-rule bg-paper-3 text-xs font-medium text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Técnico
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">
                    Bitácoras
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">
                    Cerradas
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">
                    Abiertas
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">
                    Última actividad
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Detalle
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {sortedRows.map((row) => {
                  const isActive = filters.technician === row.technician_id;
                  const drilldownUrl = buildDashboardLogsUrl(filters, {
                    technician: row.technician_id,
                  });
                  return (
                    <tr
                      key={row.technician_id}
                      onClick={() => onToggleTechnician(row.technician_id)}
                      className={`cursor-pointer transition-colors duration-micro ${
                        isActive ? 'bg-accent-soft/40' : 'hover:bg-paper-3/60'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          aria-pressed={isActive}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleTechnician(row.technician_id);
                          }}
                          title={row.technician_name}
                          className="block max-w-[220px] truncate text-left font-medium text-ink hover:underline"
                        >
                          {row.technician_name}
                        </button>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                          <span>
                            Cierre:{' '}
                            <span className="measured text-ink-2">{row.completion_rate}%</span>
                          </span>
                          {isActive && (
                            <span className="rounded-pill border border-accent/40 bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                              Filtrado
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="measured px-3 py-3 text-right font-medium text-ink">
                        {row.total_logs}
                      </td>
                      <td className="measured px-3 py-3 text-right text-ok">
                        {row.closed_or_signed}
                      </td>
                      <td
                        className={`measured px-3 py-3 text-right ${
                          row.open_or_pending > 0 ? 'text-accent' : 'text-ink-2'
                        }`}
                      >
                        {row.open_or_pending}
                      </td>
                      <td className="measured whitespace-nowrap px-3 py-3 text-right text-xs text-muted">
                        {formatReportDateTime(row.last_activity)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <Link
                          to={drilldownUrl}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 font-medium text-cool transition-colors duration-micro hover:underline"
                        >
                          <span>Ver bitácoras</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
