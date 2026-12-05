import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3,
  Building2,
  CloudOff,
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import { db } from '../db/indexedDb';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import {
  downloadExecutiveReport,
  extractApiError,
  fetchExecutiveReport,
  fetchOrganizationTechnicians,
} from '../services/api';
import {
  LOG_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  type ExecutiveReportFilters,
  type ExecutiveReportResponse,
  type LogStatus,
  type OrganizationUser,
  type ServiceType,
} from '../types';

const SERVICE_TYPES: ServiceType[] = ['PREVENTIVE', 'CORRECTIVE', 'INSTALLATION', 'SURVEY'];
const LOG_STATUSES: LogStatus[] = ['DRAFT', 'SYNCED', 'SIGNED', 'CLOSED'];

const SERVICE_BAR_COLORS: Record<ServiceType, string> = {
  PREVENTIVE: 'bg-ok',
  CORRECTIVE: 'bg-bad',
  INSTALLATION: 'bg-cool',
  SURVEY: 'bg-accent',
};

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ExecutiveReportsPage() {
  const { user } = useAuth();
  const { isOnline, pendingCount, errorCount } = useSync();

  const localClients = useLiveQuery(() => db.clients.orderBy('name').toArray(), [], []);
  const localLogs = useLiveQuery(() => db.serviceLogs.toArray(), [], []);

  const [technicians, setTechnicians] = useState<OrganizationUser[]>([]);
  const [filters, setFilters] = useState<ExecutiveReportFilters>({
    date_from: '',
    date_to: '',
    technician: '',
    client: '',
    status: '',
    service_type: '',
  });

  const [report, setReport] = useState<ExecutiveReportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'csv' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Cargar catálogo de técnicos para el filtro (online)
  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    fetchOrganizationTechnicians()
      .then((list) => {
        if (!cancelled) setTechnicians(list);
      })
      .catch(() => {
        // Opcional si falla red
      });
    return () => {
      cancelled = true;
    };
  }, [isOnline]);

  const loadReport = useCallback(async () => {
    if (!isOnline) return;
    setLoading(true);
    setFeedback(null);
    try {
      const data = await fetchExecutiveReport(filters);
      setReport(data);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudo cargar el reporte ejecutivo.'),
      });
    } finally {
      setLoading(false);
    }
  }, [isOnline, filters]);

  useEffect(() => {
    if (isOnline) {
      void loadReport();
    }
  }, [isOnline, loadReport]);

  // Fallback offline calculado desde IndexedDB si no hay conexión o aún no cargó remoto
  const offlineFallbackReport = useMemo<ExecutiveReportResponse>(() => {
    const filtered = localLogs.filter((log) => {
      const dateKey = (log.startedAt || '').slice(0, 10);
      if (filters.date_from && dateKey < filters.date_from) return false;
      if (filters.date_to && dateKey > filters.date_to) return false;
      if (filters.technician && log.technicianId !== filters.technician) return false;
      if (filters.client && log.clientId !== filters.client) return false;
      if (filters.status && log.status !== filters.status) return false;
      if (filters.service_type && log.serviceType !== filters.service_type) return false;
      return true;
    });

    const totalLogs = filtered.length;
    const closedOrSigned = filtered.filter(
      (l) => l.status === 'SIGNED' || l.status === 'CLOSED'
    ).length;
    const openOrPending = totalLogs - closedOrSigned;

    const techMap = new Map<
      string,
      {
        technician_id: string;
        username: string;
        technician_name: string;
        total_logs: number;
        closed_or_signed: number;
        open_or_pending: number;
        last_activity: string | null;
      }
    >();
    const clientMap = new Map<
      string,
      {
        client_id: string;
        client_name: string;
        is_active: boolean;
        total_logs: number;
        closed_or_signed: number;
        open_or_pending: number;
        last_activity: string | null;
      }
    >();
    const clientActiveLookup = new Map(localClients.map((c) => [c.id, c.isActive !== false]));

    for (const log of filtered) {
      const isClosed = log.status === 'SIGNED' || log.status === 'CLOSED';
      const techKey = log.technicianId || log.technicianName || 'unknown';
      const techEntry = techMap.get(techKey) ?? {
        technician_id: log.technicianId || techKey,
        username: log.technicianName || 'Sin asignar',
        technician_name: log.technicianName || 'Sin asignar',
        total_logs: 0,
        closed_or_signed: 0,
        open_or_pending: 0,
        last_activity: null,
      };
      techEntry.total_logs += 1;
      if (isClosed) techEntry.closed_or_signed += 1;
      else techEntry.open_or_pending += 1;
      if (!techEntry.last_activity || log.startedAt > techEntry.last_activity) {
        techEntry.last_activity = log.startedAt;
      }
      techMap.set(techKey, techEntry);

      const clientEntry = clientMap.get(log.clientId) ?? {
        client_id: log.clientId,
        client_name: log.clientName,
        is_active: clientActiveLookup.get(log.clientId) ?? true,
        total_logs: 0,
        closed_or_signed: 0,
        open_or_pending: 0,
        last_activity: null,
      };
      clientEntry.total_logs += 1;
      if (isClosed) clientEntry.closed_or_signed += 1;
      else clientEntry.open_or_pending += 1;
      if (!clientEntry.last_activity || log.startedAt > clientEntry.last_activity) {
        clientEntry.last_activity = log.startedAt;
      }
      clientMap.set(log.clientId, clientEntry);
    }

    return {
      organization: {
        id: user?.organization?.id || '',
        name: user?.organization?.name || 'Organización',
        tax_id: user?.organization?.tax_id || '',
      },
      generated_at: new Date().toISOString(),
      filters: {},
      summary: {
        total_logs: totalLogs,
        closed_or_signed: closedOrSigned,
        open_or_pending: openOrPending,
        signed_count: filtered.filter((l) => l.status === 'SIGNED').length,
        closed_count: filtered.filter((l) => l.status === 'CLOSED').length,
        draft_count: filtered.filter((l) => l.status === 'DRAFT').length,
        synced_count: filtered.filter((l) => l.status === 'SYNCED').length,
        completion_rate: totalLogs > 0 ? Math.round((closedOrSigned / totalLogs) * 1000) / 10 : 0,
        active_clients_count: localClients.filter((c) => c.isActive !== false).length,
        clients_served_count: clientMap.size,
        technicians_active_count: techMap.size,
      },
      by_technician: Array.from(techMap.values())
        .map((row) => ({
          ...row,
          completion_rate:
            row.total_logs > 0
              ? Math.round((row.closed_or_signed / row.total_logs) * 1000) / 10
              : 0,
        }))
        .sort((a, b) => b.total_logs - a.total_logs),
      by_client: Array.from(clientMap.values()).sort((a, b) => b.total_logs - a.total_logs),
      by_service_type: SERVICE_TYPES.map((st) => {
        const subset = filtered.filter((l) => l.serviceType === st);
        const closed = subset.filter((l) => l.status === 'SIGNED' || l.status === 'CLOSED').length;
        return {
          service_type: st,
          label: SERVICE_TYPE_LABELS[st],
          count: subset.length,
          closed_or_signed: closed,
          open_or_pending: subset.length - closed,
          percentage: totalLogs > 0 ? Math.round((subset.length / totalLogs) * 1000) / 10 : 0,
        };
      }),
      by_status: LOG_STATUSES.map((st) => {
        const count = filtered.filter((l) => l.status === st).length;
        return {
          status: st,
          label: LOG_STATUS_LABELS[st],
          count,
          percentage: totalLogs > 0 ? Math.round((count / totalLogs) * 1000) / 10 : 0,
        };
      }),
    };
  }, [localLogs, localClients, filters, user?.organization]);

  const activeData = isOnline && report ? report : offlineFallbackReport;

  const hasActiveFilters = Boolean(
    filters.date_from ||
      filters.date_to ||
      filters.technician ||
      filters.client ||
      filters.status ||
      filters.service_type
  );

  const clearFilters = () => {
    setFilters({
      date_from: '',
      date_to: '',
      technician: '',
      client: '',
      status: '',
      service_type: '',
    });
  };

  const handleExport = async (format: 'pdf' | 'csv') => {
    if (!isOnline) {
      setFeedback({
        type: 'err',
        text: 'Se requiere conexión a internet para descargar el reporte ejecutivo.',
      });
      return;
    }
    setExporting(format);
    setFeedback(null);
    try {
      const blob = await downloadExecutiveReport(format, filters);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      link.href = url;
      link.download = `reporte_ejecutivo_${stamp}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setFeedback({
        type: 'ok',
        text:
          format === 'pdf'
            ? 'Reporte ejecutivo PDF descargado correctamente.'
            : 'Reporte ejecutivo CSV descargado correctamente.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, `No se pudo exportar el reporte en formato ${format.toUpperCase()}.`),
      });
    } finally {
      setExporting(null);
    }
  };

  const completionWidth = Math.min(100, Math.max(0, activeData.summary.completion_rate));

  return (
    <div className="space-y-6">
      {/* Encabezado y botones de exportación */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-medium tracking-[-0.03em] text-ink">
              Reportes Ejecutivos
            </h1>
            <span className="inline-flex items-center rounded-pill border border-rule bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
              Admin
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            Indicadores de desempeño operativo de{' '}
            <span className="text-ink-2">{activeData.organization.name}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadReport()}
            disabled={!isOnline || loading}
            className="btn-secondary whitespace-nowrap"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExport('csv')}
            disabled={!isOnline || exporting !== null}
            className="btn-secondary whitespace-nowrap"
          >
            {exporting === 'csv' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4 text-ok" />
            )}
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExport('pdf')}
            disabled={!isOnline || exporting !== null}
            className="btn-primary whitespace-nowrap"
          >
            {exporting === 'pdf' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Descargar PDF</span>
          </button>
        </div>
      </header>

      {!isOnline && (
        <div className="flex items-start gap-2.5 rounded-card border border-accent bg-accent-soft px-4 py-3 text-xs text-ink">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <span>
            Modo offline: métricas calculadas desde la caché local de IndexedDB. Conéctate para
            consultar el universo completo del servidor o exportar en PDF/CSV.
          </span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-card border px-4 py-3 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-ok bg-ok-soft text-ok'
              : 'border-bad bg-bad-soft text-bad'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="rounded-pill p-1 transition-colors duration-micro hover:bg-paper-2/60"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Banda de telemetría principal */}
      <section
        aria-label="Resumen ejecutivo"
        className="panels grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]"
      >
        <div className="flex flex-col justify-between p-5">
          <span className="text-xs text-muted">Total bitácoras</span>
          <div className="mt-2 flex items-baseline justify-between gap-4">
            <p className="measured text-4xl font-medium leading-none tracking-[-0.03em] text-ink sm:text-[2.75rem]">
              {activeData.summary.total_logs}
            </p>
            <div className="text-right">
              <p className="measured text-xl font-medium leading-none text-ok">
                {activeData.summary.completion_rate}%
              </p>
              <span className="mt-1 block text-xs text-muted">Tasa de cierre</span>
            </div>
          </div>
          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-pill bg-paper-3">
            <div
              className="h-full bg-ok"
              style={{ width: `${completionWidth}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <span>
              <span className="measured text-ink-2">
                {activeData.summary.clients_served_count}
              </span>{' '}
              cliente(s)
            </span>
            <span>
              <span className="measured text-ink-2">
                {activeData.summary.technicians_active_count}
              </span>{' '}
              técnico(s)
            </span>
          </div>
        </div>

        <div className="flex flex-col justify-between p-5">
          <span className="text-xs text-muted">Cerradas / Firmadas</span>
          <p className="measured mt-3 text-2xl font-medium leading-none text-ok">
            {activeData.summary.closed_or_signed}
          </p>
          <p className="mt-4 text-xs text-muted">
            Tasa de cierre:{' '}
            <span className="measured text-ink-2">{activeData.summary.completion_rate}%</span>
          </p>
        </div>

        <div className="flex flex-col justify-between p-5">
          <span className="text-xs text-muted">Abiertas / En proceso</span>
          <p className="measured mt-3 text-2xl font-medium leading-none text-ink">
            {activeData.summary.open_or_pending}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span>
              <span className="measured text-ink-2">{activeData.summary.draft_count}</span> borrador
            </span>
            <span>
              <span className="measured text-ink-2">{activeData.summary.synced_count}</span> sinc.
            </span>
          </div>
        </div>

        <div className="flex flex-col justify-between p-5">
          <span className="text-xs text-muted">Pendientes de sync</span>
          <p
            className={`measured mt-3 text-2xl font-medium leading-none ${
              errorCount > 0 ? 'text-bad' : pendingCount > 0 ? 'text-accent' : 'text-ink'
            }`}
          >
            {pendingCount}
          </p>
          <p className="mt-4 text-xs text-muted">
            {errorCount > 0 ? (
              <>
                <span className="measured text-bad">{errorCount}</span> con error en este equipo
              </>
            ) : pendingCount > 0 ? (
              'En cola local IndexedDB'
            ) : (
              'Cola local sincronizada'
            )}
          </p>
        </div>
      </section>

      {/* Barra de filtros ejecutivos */}
      <section className="surface-card space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-medium text-ink">
            <Filter className="h-4 w-4 text-muted" />
            <span>Filtros del reporte</span>
          </h2>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="whitespace-nowrap text-xs font-medium text-accent transition-colors duration-micro hover:underline"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label htmlFor="rep-date-from" className="mb-1 block text-xs text-muted">
              Desde
            </label>
            <input
              id="rep-date-from"
              type="date"
              value={filters.date_from || ''}
              onChange={(e) => setFilters((f) => ({ ...f, date_from: e.target.value }))}
              className="field-input measured text-xs"
            />
          </div>

          <div>
            <label htmlFor="rep-date-to" className="mb-1 block text-xs text-muted">
              Hasta
            </label>
            <input
              id="rep-date-to"
              type="date"
              value={filters.date_to || ''}
              onChange={(e) => setFilters((f) => ({ ...f, date_to: e.target.value }))}
              className="field-input measured text-xs"
            />
          </div>

          <div>
            <label htmlFor="rep-technician" className="mb-1 block text-xs text-muted">
              Técnico
            </label>
            <select
              id="rep-technician"
              value={filters.technician || ''}
              onChange={(e) => setFilters((f) => ({ ...f, technician: e.target.value }))}
              className="field-input text-xs"
            >
              <option value="">Todos los técnicos</option>
              {technicians.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rep-client" className="mb-1 block text-xs text-muted">
              Cliente
            </label>
            <select
              id="rep-client"
              value={filters.client || ''}
              onChange={(e) => setFilters((f) => ({ ...f, client: e.target.value }))}
              className="field-input text-xs"
            >
              <option value="">Todos los clientes</option>
              {localClients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.isActive === false ? ' (Inactivo)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rep-status" className="mb-1 block text-xs text-muted">
              Estado
            </label>
            <select
              id="rep-status"
              value={filters.status || ''}
              onChange={(e) =>
                setFilters((f) => ({ ...f, status: (e.target.value as LogStatus | '') || '' }))
              }
              className="field-input text-xs"
            >
              <option value="">Todos los estados</option>
              {LOG_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {LOG_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rep-service-type" className="mb-1 block text-xs text-muted">
              Tipo de servicio
            </label>
            <select
              id="rep-service-type"
              value={filters.service_type || ''}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  service_type: (e.target.value as ServiceType | '') || '',
                }))
              }
              className="field-input text-xs"
            >
              <option value="">Todos los tipos</option>
              {SERVICE_TYPES.map((st) => (
                <option key={st} value={st}>
                  {SERVICE_TYPE_LABELS[st]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Desglose por Tipo de Servicio */}
      <section className="surface-card overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-rule px-5 py-3.5">
          <h2 className="flex items-center gap-2 text-sm font-medium text-ink">
            <BarChart3 className="h-4 w-4 text-muted" />
            <span>Desglose por Tipo de Servicio</span>
          </h2>
          <span className="text-xs text-muted">
            <span className="measured text-ink-2">{activeData.summary.total_logs}</span> visitas
            totales
          </span>
        </div>

        <div className="grid grid-cols-1 gap-px bg-rule sm:grid-cols-2">
          {activeData.by_service_type.map((row) => (
            <div key={row.service_type} className="bg-paper-2 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium text-ink">{row.label}</span>
                <span className="measured text-xs text-ink-2">
                  {row.count} ({row.percentage}%)
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-pill bg-paper-3">
                <div
                  className={`h-full ${
                    SERVICE_BAR_COLORS[row.service_type] || 'bg-accent'
                  }`}
                  style={{ width: `${row.percentage}%` }}
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs text-muted">
                <span>
                  Cerradas / firmadas:{' '}
                  <span className="measured text-ok">{row.closed_or_signed}</span>
                </span>
                <span>
                  Abiertas: <span className="measured text-accent">{row.open_or_pending}</span>
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Desglose por Técnico y Desglose por Cliente */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Por Técnico */}
        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-rule px-5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-medium text-ink">
              <Users className="h-4 w-4 text-muted" />
              <span>Desglose por Técnico</span>
            </h2>
            <span className="measured rounded-pill border border-rule bg-paper-3 px-2 py-0.5 text-xs text-ink-2">
              {activeData.by_technician.length}
            </span>
          </div>

          {activeData.by_technician.length === 0 ? (
            <p className="p-6 text-center text-xs text-muted">
              Sin visitas registradas para los filtros seleccionados.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-rule bg-paper-3 text-xs font-medium text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Técnico</th>
                    <th className="px-3 py-3 text-right font-medium">Visitas</th>
                    <th className="px-3 py-3 text-right font-medium">Cerradas</th>
                    <th className="px-3 py-3 text-right font-medium">Abiertas</th>
                    <th className="px-4 py-3 text-right font-medium">Última actividad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {activeData.by_technician.map((row) => (
                    <tr
                      key={row.technician_id}
                      className="transition-colors duration-micro hover:bg-paper-3/60"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{row.technician_name}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          Cierre:{' '}
                          <span className="measured text-ink-2">{row.completion_rate}%</span>
                        </p>
                      </td>
                      <td className="measured px-3 py-3 text-right font-medium text-ink">
                        {row.total_logs}
                      </td>
                      <td className="measured px-3 py-3 text-right text-ok">
                        {row.closed_or_signed}
                      </td>
                      <td className="measured px-3 py-3 text-right text-accent">
                        {row.open_or_pending}
                      </td>
                      <td className="measured whitespace-nowrap px-4 py-3 text-right text-xs text-muted">
                        {formatDateTime(row.last_activity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Por Cliente */}
        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-rule px-5 py-3.5">
            <h2 className="flex items-center gap-2 text-sm font-medium text-ink">
              <Building2 className="h-4 w-4 text-muted" />
              <span>Desglose por Cliente</span>
            </h2>
            <span className="measured rounded-pill border border-rule bg-paper-3 px-2 py-0.5 text-xs text-ink-2">
              {activeData.by_client.length}
            </span>
          </div>

          {activeData.by_client.length === 0 ? (
            <p className="p-6 text-center text-xs text-muted">
              Sin visitas registradas por cliente para los filtros seleccionados.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-rule bg-paper-3 text-xs font-medium text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Cliente</th>
                    <th className="px-3 py-3 text-right font-medium">Visitas</th>
                    <th className="px-3 py-3 text-right font-medium">Cerradas</th>
                    <th className="px-3 py-3 text-right font-medium">Abiertas</th>
                    <th className="px-4 py-3 text-right font-medium">Última visita</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule">
                  {activeData.by_client.map((row) => (
                    <tr
                      key={row.client_id}
                      className="transition-colors duration-micro hover:bg-paper-3/60"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{row.client_name}</p>
                        {!row.is_active && (
                          <span className="mt-0.5 inline-block rounded-pill bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent">
                            Inactivo
                          </span>
                        )}
                      </td>
                      <td className="measured px-3 py-3 text-right font-medium text-ink">
                        {row.total_logs}
                      </td>
                      <td className="measured px-3 py-3 text-right text-ok">
                        {row.closed_or_signed}
                      </td>
                      <td className="measured px-3 py-3 text-right text-accent">
                        {row.open_or_pending}
                      </td>
                      <td className="measured whitespace-nowrap px-4 py-3 text-right text-xs text-muted">
                        {formatDateTime(row.last_activity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
