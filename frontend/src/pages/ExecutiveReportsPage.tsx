import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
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
  PREVENTIVE: 'bg-emerald-500',
  CORRECTIVE: 'bg-rose-500',
  INSTALLATION: 'bg-indigo-500',
  SURVEY: 'bg-cyan-500',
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

  return (
    <div className="space-y-6">
      {/* Encabezado y botones de exportación */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Reportes Ejecutivos
            </h1>
            <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 ring-1 ring-indigo-500/20 dark:text-indigo-300">
              ADMIN
            </span>
          </div>
          <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Indicadores de desempeño operativo de {activeData.organization.name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadReport()}
            disabled={!isOnline || loading}
            className="btn-secondary"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExport('csv')}
            disabled={!isOnline || exporting !== null}
            className="btn-secondary"
          >
            {exporting === 'csv' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            )}
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExport('pdf')}
            disabled={!isOnline || exporting !== null}
            className="btn-primary"
          >
            {exporting === 'pdf' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>Descargar PDF</span>
          </button>
        </div>
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2.5 rounded-2xl bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-900 ring-1 ring-amber-500/30 dark:text-amber-200">
          <CloudOff className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            Modo offline: métricas calculadas desde la caché local de IndexedDB. Conéctate para
            consultar el universo completo del servidor o exportar en PDF/CSV.
          </span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs font-semibold ring-1 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 text-emerald-800 ring-emerald-500/30 dark:text-emerald-300'
              : 'bg-rose-500/10 text-rose-700 ring-rose-500/30 dark:text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Barra de filtros ejecutivos */}
      <section className="surface-card space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            <Filter className="h-3.5 w-3.5 text-indigo-500" />
            Filtros del reporte
          </h2>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label
              htmlFor="rep-date-from"
              className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
            >
              Desde
            </label>
            <input
              id="rep-date-from"
              type="date"
              value={filters.date_from || ''}
              onChange={(e) => setFilters((f) => ({ ...f, date_from: e.target.value }))}
              className="field-input py-2 text-xs"
            />
          </div>

          <div>
            <label
              htmlFor="rep-date-to"
              className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
            >
              Hasta
            </label>
            <input
              id="rep-date-to"
              type="date"
              value={filters.date_to || ''}
              onChange={(e) => setFilters((f) => ({ ...f, date_to: e.target.value }))}
              className="field-input py-2 text-xs"
            />
          </div>

          <div>
            <label
              htmlFor="rep-technician"
              className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
            >
              Técnico
            </label>
            <select
              id="rep-technician"
              value={filters.technician || ''}
              onChange={(e) => setFilters((f) => ({ ...f, technician: e.target.value }))}
              className="field-input py-2 text-xs"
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
            <label
              htmlFor="rep-client"
              className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
            >
              Cliente
            </label>
            <select
              id="rep-client"
              value={filters.client || ''}
              onChange={(e) => setFilters((f) => ({ ...f, client: e.target.value }))}
              className="field-input py-2 text-xs"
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
            <label
              htmlFor="rep-status"
              className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
            >
              Estado
            </label>
            <select
              id="rep-status"
              value={filters.status || ''}
              onChange={(e) =>
                setFilters((f) => ({ ...f, status: (e.target.value as LogStatus | '') || '' }))
              }
              className="field-input py-2 text-xs"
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
            <label
              htmlFor="rep-service-type"
              className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400"
            >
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
              className="field-input py-2 text-xs"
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

      {/* Tarjetas KPI Ejecutivas */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Total bitácoras
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <ClipboardCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {activeData.summary.total_logs}
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {activeData.summary.clients_served_count} cliente(s) ·{' '}
            {activeData.summary.technicians_active_count} técnico(s)
          </p>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Cerradas / Firmadas
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {activeData.summary.closed_or_signed}
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Tasa de cierre: {activeData.summary.completion_rate}%
          </p>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Abiertas / En proceso
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
              <BarChart3 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {activeData.summary.open_or_pending}
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {activeData.summary.draft_count} borrador · {activeData.summary.synced_count} sinc.
          </p>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Pendientes de sync
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                errorCount > 0
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : pendingCount > 0
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {pendingCount}
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {errorCount > 0
              ? `${errorCount} con error en este equipo`
              : pendingCount > 0
                ? 'En cola local IndexedDB'
                : 'Cola local sincronizada'}
          </p>
        </div>
      </section>

      {/* Desglose por Tipo de Servicio */}
      <section className="surface-card space-y-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Desglose por Tipo de Servicio
          </h2>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {activeData.summary.total_logs} visitas totales
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {activeData.by_service_type.map((row) => (
            <div
              key={row.service_type}
              className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
            >
              <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
                <span>{row.label}</span>
                <span className="font-mono">
                  {row.count} ({row.percentage}%)
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    SERVICE_BAR_COLORS[row.service_type] || 'bg-indigo-500'
                  }`}
                  style={{ width: `${row.percentage}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Cerradas / firmadas: {row.closed_or_signed}</span>
                <span>Abiertas: {row.open_or_pending}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Desglose por Técnico y Desglose por Cliente */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Por Técnico */}
        <section className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Desglose por Técnico
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {activeData.by_technician.length}
            </span>
          </div>

          {activeData.by_technician.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Sin visitas registradas para los filtros seleccionados.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:bg-slate-950/70 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Técnico</th>
                    <th className="px-3 py-3 text-right">Visitas</th>
                    <th className="px-3 py-3 text-right">Cerradas</th>
                    <th className="px-3 py-3 text-right">Abiertas</th>
                    <th className="px-4 py-3 text-right">Última actividad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeData.by_technician.map((row) => (
                    <tr
                      key={row.technician_id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {row.technician_name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Cierre: {row.completion_rate}%
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                        {row.total_logs}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        {row.closed_or_signed}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-amber-600 dark:text-amber-400">
                        {row.open_or_pending}
                      </td>
                      <td className="px-4 py-3 text-right text-[11px] text-slate-500 dark:text-slate-400">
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
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Building2 className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              Desglose por Cliente
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {activeData.by_client.length}
            </span>
          </div>

          {activeData.by_client.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Sin visitas registradas por cliente para los filtros seleccionados.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:bg-slate-950/70 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-3 py-3 text-right">Visitas</th>
                    <th className="px-3 py-3 text-right">Cerradas</th>
                    <th className="px-3 py-3 text-right">Abiertas</th>
                    <th className="px-4 py-3 text-right">Última visita</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {activeData.by_client.map((row) => (
                    <tr
                      key={row.client_id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {row.client_name}
                        </p>
                        {!row.is_active && (
                          <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                            Inactivo
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                        {row.total_logs}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        {row.closed_or_signed}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-amber-600 dark:text-amber-400">
                        {row.open_or_pending}
                      </td>
                      <td className="px-4 py-3 text-right text-[11px] text-slate-500 dark:text-slate-400">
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
