import { useMemo, useState } from 'react';
import { ArrowUpRight, Building2, Filter } from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  ExecutiveClientRow,
  ExecutiveReportChannel,
  ExecutiveReportFilters,
} from '../../types';
import { formatQuetzales } from '../workshop/utils';
import type { ClientSortKey } from './types';
import { buildDashboardLogsUrl, formatReportDateTime } from './utils';

interface ClientBreakdownSectionProps {
  rows: ExecutiveClientRow[];
  filters: ExecutiveReportFilters;
  onToggleClient: (clientId: string) => void;
}

function toTimestamp(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

function toAmount(raw: string | number | undefined): number {
  const num = typeof raw === 'number' ? raw : Number.parseFloat(String(raw ?? '0'));
  return Number.isFinite(num) ? num : 0;
}

export function ClientBreakdownSection({
  rows,
  filters,
  onToggleClient,
}: ClientBreakdownSectionProps) {
  const [sortKey, setSortKey] = useState<ClientSortKey>('total_count');
  const channel: ExecutiveReportChannel = filters.channel || 'ALL';
  const showWorkshopAmount = channel !== 'FIELD';

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const aTotal = a.total_count ?? a.total_logs;
      const bTotal = b.total_count ?? b.total_logs;
      const aField = a.field_count ?? a.total_logs;
      const bField = b.field_count ?? b.total_logs;
      const aWorkshop = a.workshop_count ?? 0;
      const bWorkshop = b.workshop_count ?? 0;

      if (sortKey === 'field_count') {
        if (bField !== aField) return bField - aField;
        return bTotal - aTotal;
      }
      if (sortKey === 'workshop_count') {
        if (bWorkshop !== aWorkshop) return bWorkshop - aWorkshop;
        return bTotal - aTotal;
      }
      if (sortKey === 'workshop_amount') {
        const diff = toAmount(b.workshop_amount) - toAmount(a.workshop_amount);
        if (diff !== 0) return diff;
        return bTotal - aTotal;
      }
      if (sortKey === 'last_activity') {
        const diff =
          toTimestamp(b.last_service_at || b.last_activity) -
          toTimestamp(a.last_service_at || a.last_activity);
        if (diff !== 0) return diff;
        return bTotal - aTotal;
      }
      if (bTotal !== aTotal) return bTotal - aTotal;
      return a.client_name.localeCompare(b.client_name, 'es');
    });
    return copy;
  }, [rows, sortKey]);

  return (
    <section className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-5 py-3.5">
        <div className="flex items-center gap-2">
          <h2 className="flex max-w-none items-center gap-2 text-sm font-medium text-ink">
            <Building2 className="h-4 w-4 shrink-0 text-muted" />
            <span>Desglose por Cliente</span>
          </h2>
          <span className="measured rounded-pill border border-rule bg-paper-3 px-2 py-0.5 text-xs text-ink-2">
            {rows.length}
          </span>
        </div>

        {rows.length > 1 && (
          <div className="flex items-center gap-1.5">
            <label htmlFor="rep-client-sort" className="text-xs text-muted">
              Orden:
            </label>
            <select
              id="rep-client-sort"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as ClientSortKey)}
              className="min-h-[44px] rounded-pill border border-rule-2 bg-paper-3 px-2.5 py-1 text-base text-ink sm:min-h-[32px] sm:text-xs"
            >
              <option value="total_count">Más servicios</option>
              <option value="field_count">Más en sitio</option>
              <option value="workshop_count">Más en taller</option>
              {showWorkshopAmount && <option value="workshop_amount">Mayor facturación (Q)</option>}
              <option value="last_activity">Última actividad</option>
            </select>
          </div>
        )}
      </div>

      {sortedRows.length === 0 ? (
        <p className="p-6 text-center text-xs text-muted">
          Sin servicios registrados por cliente en este corte.
        </p>
      ) : (
        <>
          {/* Vista móvil en tarjetas (< md) */}
          <div className="divide-y divide-rule md:hidden">
            {sortedRows.map((row) => {
              const isActive = filters.client === row.client_id;
              const fieldCount = row.field_count ?? row.total_logs;
              const workshopCount = row.workshop_count ?? 0;
              const totalCount = row.total_count ?? fieldCount + workshopCount;
              const lastService = row.last_service_at || row.last_activity;
              const drilldownUrl = buildDashboardLogsUrl(filters, {
                client: row.client_id,
              });

              return (
                <div
                  key={row.client_id}
                  className={`space-y-3 p-4 transition-colors duration-micro ${
                    isActive ? 'bg-accent-soft/40' : 'bg-paper-2'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{row.client_name}</p>
                      {!row.is_active && (
                        <span className="mt-1 inline-block rounded-pill bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                          Inactivo
                        </span>
                      )}
                    </div>
                    {isActive && (
                      <span className="shrink-0 rounded-pill border border-accent/40 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                        Filtrado
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-pill border border-rule bg-paper-3 px-3 py-2 text-center text-xs">
                    <div>
                      <span className="block text-[11px] text-muted">En sitio</span>
                      <span
                        className={`measured font-medium ${
                          fieldCount > 0 ? 'text-cool' : 'text-muted'
                        }`}
                      >
                        {fieldCount}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-muted">En taller</span>
                      <span
                        className={`measured font-medium ${
                          workshopCount > 0 ? 'text-accent' : 'text-muted'
                        }`}
                      >
                        {workshopCount}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-muted">Total</span>
                      <span className="measured font-medium text-ink">{totalCount}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    {showWorkshopAmount && (
                      <span>
                        Taller:{' '}
                        <span className="measured font-medium text-ink">
                          {formatQuetzales(row.workshop_amount)}
                        </span>
                      </span>
                    )}
                    <span>
                      Última:{' '}
                      <span className="measured text-ink-2">
                        {formatReportDateTime(lastService)}
                      </span>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => onToggleClient(row.client_id)}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-pill border px-3 text-xs font-medium transition-colors duration-micro ${
                        isActive
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-rule-2 bg-paper-2 text-ink hover:bg-paper-3'
                      }`}
                    >
                      <Filter className="h-3.5 w-3.5" />
                      <span>{isActive ? 'Quitar filtro' : 'Filtrar'}</span>
                    </button>
                    {channel === 'WORKSHOP' || (fieldCount === 0 && workshopCount > 0) ? (
                      <Link
                        to="/workshop"
                        className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-pill border border-rule-2 bg-paper-2 px-3 text-xs font-medium text-accent transition-colors duration-micro hover:bg-paper-3"
                      >
                        <span>Ver taller</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : (
                      <Link
                        to={drilldownUrl}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-pill border border-rule-2 bg-paper-2 px-3 text-xs font-medium text-cool transition-colors duration-micro hover:bg-paper-3"
                      >
                        <span>Ver bitácoras</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Vista escritorio en tabla hairline (md+) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <caption className="visually-hidden">
                Desglose unificado de servicios en sitio y taller agrupados por cliente
              </caption>
              <thead className="border-b border-rule bg-paper-3 text-xs font-medium text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Cliente
                  </th>
                  <th scope="col" className="px-2.5 py-3 text-right font-medium">
                    En sitio
                  </th>
                  <th scope="col" className="px-2.5 py-3 text-right font-medium">
                    En taller
                  </th>
                  <th scope="col" className="px-2.5 py-3 text-right font-medium">
                    Total
                  </th>
                  {showWorkshopAmount && (
                    <th scope="col" className="px-2.5 py-3 text-right font-medium">
                      Taller (Q)
                    </th>
                  )}
                  <th scope="col" className="px-2.5 py-3 text-right font-medium">
                    Última actividad
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Detalle
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {sortedRows.map((row) => {
                  const isActive = filters.client === row.client_id;
                  const fieldCount = row.field_count ?? row.total_logs;
                  const workshopCount = row.workshop_count ?? 0;
                  const totalCount = row.total_count ?? fieldCount + workshopCount;
                  const lastService = row.last_service_at || row.last_activity;
                  const drilldownUrl = buildDashboardLogsUrl(filters, {
                    client: row.client_id,
                  });

                  return (
                    <tr
                      key={row.client_id}
                      onClick={() => onToggleClient(row.client_id)}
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
                            onToggleClient(row.client_id);
                          }}
                          title={row.client_name}
                          className="block max-w-[200px] truncate text-left font-medium text-ink hover:underline"
                        >
                          {row.client_name}
                        </button>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          {!row.is_active && (
                            <span className="inline-block rounded-pill bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                              Inactivo
                            </span>
                          )}
                          {isActive && (
                            <span className="rounded-pill border border-accent/40 bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                              Filtrado
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 py-3 text-right">
                        <span
                          className={`measured inline-block min-w-[26px] rounded-pill px-1.5 py-0.5 text-center ${
                            fieldCount > 0
                              ? 'border border-cool/30 bg-cool-soft font-medium text-cool'
                              : 'text-muted'
                          }`}
                        >
                          {fieldCount}
                        </span>
                      </td>
                      <td className="px-2.5 py-3 text-right">
                        <span
                          className={`measured inline-block min-w-[26px] rounded-pill px-1.5 py-0.5 text-center ${
                            workshopCount > 0
                              ? 'border border-accent/35 bg-accent-soft font-medium text-accent'
                              : 'text-muted'
                          }`}
                        >
                          {workshopCount}
                        </span>
                      </td>
                      <td className="measured px-2.5 py-3 text-right font-medium text-ink">
                        {totalCount}
                      </td>
                      {showWorkshopAmount && (
                        <td className="measured whitespace-nowrap px-2.5 py-3 text-right text-ink-2">
                          {toAmount(row.workshop_amount) > 0
                            ? formatQuetzales(row.workshop_amount)
                            : '—'}
                        </td>
                      )}
                      <td className="measured whitespace-nowrap px-2.5 py-3 text-right text-xs text-muted">
                        {formatReportDateTime(lastService)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {fieldCount > 0 && channel !== 'WORKSHOP' && (
                            <Link
                              to={drilldownUrl}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-0.5 font-medium text-cool transition-colors duration-micro hover:underline"
                            >
                              <span>Sitio</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          )}
                          {workshopCount > 0 && channel !== 'FIELD' && (
                            <Link
                              to="/workshop"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-0.5 font-medium text-accent transition-colors duration-micro hover:underline"
                            >
                              <span>Taller</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          )}
                        </div>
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
