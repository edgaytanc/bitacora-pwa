import type { LocalClient, LocalServiceLog } from '../../db/indexedDb';
import {
  LOG_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  type ExecutiveReportChannel,
  type ExecutiveReportFilters,
  type ExecutiveReportResponse,
  type LogStatus,
  type Organization,
  type ServiceType,
} from '../../types';
import { WORKSHOP_ALL_STATUSES, WORKSHOP_STATUS_LABELS } from '../../types/workshop';
import { toLocalDateKey } from '../../utils/dateLocal';

export const REPORT_SERVICE_TYPES: ServiceType[] = [
  'PREVENTIVE',
  'CORRECTIVE',
  'INSTALLATION',
  'SURVEY',
];

export const REPORT_LOG_STATUSES: LogStatus[] = ['DRAFT', 'SYNCED', 'SIGNED', 'CLOSED'];

export const REPORT_CHANNELS: ExecutiveReportChannel[] = ['ALL', 'FIELD', 'WORKSHOP'];

export interface BuildOfflineReportParams {
  localLogs: LocalServiceLog[];
  localClients: LocalClient[];
  filters: ExecutiveReportFilters;
  isDateRangeInvalid: boolean;
  organization: Pick<Organization, 'id' | 'name' | 'tax_id'> | null | undefined;
}

function isLaterIso(candidate: string | null | undefined, current: string | null | undefined): boolean {
  if (!candidate) return false;
  if (!current) return true;
  const cMs = Date.parse(candidate);
  const curMs = Date.parse(current);
  if (Number.isFinite(cMs) && Number.isFinite(curMs)) {
    return cMs > curMs;
  }
  return candidate > current;
}

/**
 * Calcula un reporte ejecutivo equivalente desde la caché local de IndexedDB
 * (solo Servicio en Sitio; los datos de Taller Interno requieren conexión a internet).
 */
export function buildOfflineExecutiveReport({
  localLogs,
  localClients,
  filters,
  isDateRangeInvalid,
  organization,
}: BuildOfflineReportParams): ExecutiveReportResponse {
  const channel: ExecutiveReportChannel = filters.channel || 'ALL';
  const hasDateFilter = Boolean(filters.date_from || filters.date_to);
  const filtered =
    isDateRangeInvalid || channel === 'WORKSHOP'
      ? []
      : localLogs.filter((log) => {
          if (hasDateFilter) {
            const dateKey = toLocalDateKey(log.startedAt);
            if (!dateKey) return false;
            if (filters.date_from && dateKey < filters.date_from) return false;
            if (filters.date_to && dateKey > filters.date_to) return false;
          }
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
      total_count: number;
      field_count: number;
      workshop_count: number;
      workshop_delivered_count: number;
      total_logs: number;
      closed_or_signed: number;
      open_or_pending: number;
      last_service_at: string | null;
      last_activity: string | null;
    }
  >();

  const clientMap = new Map<
    string,
    {
      client_id: string;
      client_name: string;
      is_active: boolean;
      total_count: number;
      field_count: number;
      workshop_count: number;
      workshop_delivered_count: number;
      workshop_amount: string;
      last_service_at: string | null;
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
      total_count: 0,
      field_count: 0,
      workshop_count: 0,
      workshop_delivered_count: 0,
      total_logs: 0,
      closed_or_signed: 0,
      open_or_pending: 0,
      last_service_at: null,
      last_activity: null,
    };
    techEntry.total_count += 1;
    techEntry.field_count += 1;
    techEntry.total_logs += 1;
    if (isClosed) techEntry.closed_or_signed += 1;
    else techEntry.open_or_pending += 1;
    if (isLaterIso(log.startedAt, techEntry.last_activity)) {
      techEntry.last_activity = log.startedAt;
      techEntry.last_service_at = log.startedAt;
    }
    techMap.set(techKey, techEntry);

    const clientEntry = clientMap.get(log.clientId) ?? {
      client_id: log.clientId,
      client_name: log.clientName,
      is_active: clientActiveLookup.get(log.clientId) ?? true,
      total_count: 0,
      field_count: 0,
      workshop_count: 0,
      workshop_delivered_count: 0,
      workshop_amount: '0.00',
      last_service_at: null,
      total_logs: 0,
      closed_or_signed: 0,
      open_or_pending: 0,
      last_activity: null,
    };
    clientEntry.total_count += 1;
    clientEntry.field_count += 1;
    clientEntry.total_logs += 1;
    if (isClosed) clientEntry.closed_or_signed += 1;
    else clientEntry.open_or_pending += 1;
    if (isLaterIso(log.startedAt, clientEntry.last_activity)) {
      clientEntry.last_activity = log.startedAt;
      clientEntry.last_service_at = log.startedAt;
    }
    clientMap.set(log.clientId, clientEntry);
  }

  return {
    organization: {
      id: organization?.id || '',
      name: organization?.name || 'Organización',
      tax_id: organization?.tax_id || '',
    },
    generated_at: new Date().toISOString(),
    filters: {
      channel,
      date_from: filters.date_from || null,
      date_to: filters.date_to || null,
      technician: filters.technician || null,
      client: filters.client || null,
      status: filters.status || null,
      service_type: filters.service_type || null,
    },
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
      total_services: totalLogs,
      field_logs_count: totalLogs,
      workshop_orders_count: 0,
      workshop_delivered_count: 0,
      workshop_open_count: 0,
      workshop_urgent_count: 0,
      workshop_total_amount: '0.00',
      workshop_delivered_amount: '0.00',
    },
    by_technician: Array.from(techMap.values())
      .map((row) => ({
        ...row,
        completion_rate:
          row.total_count > 0
            ? Math.round((row.closed_or_signed / row.total_count) * 1000) / 10
            : 0,
      }))
      .sort((a, b) => b.total_count - a.total_count),
    by_client: Array.from(clientMap.values()).sort((a, b) => b.total_count - a.total_count),
    by_service_type: REPORT_SERVICE_TYPES.map((st) => {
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
    by_status: REPORT_LOG_STATUSES.map((st) => {
      const count = filtered.filter((l) => l.status === st).length;
      return {
        status: st,
        label: LOG_STATUS_LABELS[st],
        count,
        percentage: totalLogs > 0 ? Math.round((count / totalLogs) * 1000) / 10 : 0,
      };
    }),
    by_workshop_status: WORKSHOP_ALL_STATUSES.map((st) => ({
      status: st,
      label: WORKSHOP_STATUS_LABELS[st],
      count: 0,
      amount: '0.00',
      percentage: 0,
    })),
  };
}
