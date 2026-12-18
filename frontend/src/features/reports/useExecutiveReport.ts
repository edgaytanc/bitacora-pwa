import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'react-router-dom';
import { db } from '../../db/indexedDb';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import {
  extractApiError,
  fetchExecutiveReport,
  fetchOrganizationTechnicians,
  isAbortError,
} from '../../services/api';
import {
  EXECUTIVE_CHANNEL_LABELS,
  LOG_STATUS_LABELS,
  SERVICE_TYPE_LABELS,
  type ExecutiveReportChannel,
  type ExecutiveReportFilters,
  type ExecutiveReportResponse,
  type LogStatus,
  type OrganizationUser,
  type ServiceType,
} from '../../types';
import {
  buildOfflineExecutiveReport,
  REPORT_CHANNELS,
  REPORT_LOG_STATUSES,
  REPORT_SERVICE_TYPES,
} from './offlineReportAggregator';
import type {
  ClientOption,
  DatePresetId,
  ReportDataSource,
  ScopeChip,
  ScopeFilterKey,
  TechnicianOption,
} from './types';
import { toLocalDateKey } from '../../utils/dateLocal';
import {
  buildDatePresets,
  formatPeriodSummary,
  isValidDateKey,
  resolveActiveDatePreset,
} from './utils';

const EMPTY_FILTERS: ExecutiveReportFilters = {
  channel: 'ALL',
  date_from: '',
  date_to: '',
  technician: '',
  client: '',
  status: '',
  service_type: '',
};

function parseChannel(raw: string | null): ExecutiveReportChannel {
  const normalized = (raw || '').trim().toUpperCase();
  if (REPORT_CHANNELS.includes(normalized as ExecutiveReportChannel)) {
    return normalized as ExecutiveReportChannel;
  }
  return 'ALL';
}

function parseFiltersFromSearchParams(params: URLSearchParams): ExecutiveReportFilters {
  const rawDateFrom = params.get('date_from') || '';
  const rawDateTo = params.get('date_to') || '';
  const rawStatus = (params.get('status') || '').toUpperCase();
  const rawServiceType = (params.get('service_type') || '').toUpperCase();

  return {
    channel: parseChannel(params.get('channel')),
    date_from: isValidDateKey(rawDateFrom) ? rawDateFrom : '',
    date_to: isValidDateKey(rawDateTo) ? rawDateTo : '',
    technician: (params.get('technician') || '').trim(),
    client: (params.get('client') || '').trim(),
    status: REPORT_LOG_STATUSES.includes(rawStatus as LogStatus) ? (rawStatus as LogStatus) : '',
    service_type: REPORT_SERVICE_TYPES.includes(rawServiceType as ServiceType)
      ? (rawServiceType as ServiceType)
      : '',
  };
}

function buildSearchParamsFromFilters(filters: ExecutiveReportFilters): URLSearchParams {
  const next = new URLSearchParams();
  if (filters.channel && filters.channel !== 'ALL') {
    next.set('channel', filters.channel);
  }
  if (filters.date_from) next.set('date_from', filters.date_from);
  if (filters.date_to) next.set('date_to', filters.date_to);
  if (filters.technician) next.set('technician', filters.technician);
  if (filters.client) next.set('client', filters.client);
  if (filters.status) next.set('status', filters.status);
  if (filters.service_type) next.set('service_type', filters.service_type);
  return next;
}

export function useExecutiveReport() {
  const { user } = useAuth();
  const {
    isOnline,
    pendingCount,
    errorCount,
    isLogsCacheTruncated,
    totalRemoteLogsCount,
    openSyncDrawer,
  } = useSync();

  const [searchParams, setSearchParams] = useSearchParams();

  const localClients = useLiveQuery(() => db.clients.orderBy('name').toArray(), [], []);
  const localLogs = useLiveQuery(() => db.serviceLogs.toArray(), [], []);

  const [technicians, setTechnicians] = useState<OrganizationUser[]>([]);
  const [techniciansError, setTechniciansError] = useState<string | null>(null);
  const [report, setReport] = useState<ExecutiveReportResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [useLocalFallbackOnError, setUseLocalFallbackOnError] = useState(false);
  const [todayKey, setTodayKey] = useState(() => toLocalDateKey(new Date()));

  useEffect(() => {
    const syncTodayKey = () => {
      const current = toLocalDateKey(new Date());
      setTodayKey((prev) => (prev === current ? prev : current));
    };
    const intervalId = window.setInterval(syncTodayKey, 60_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncTodayKey();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const reportAbortRef = useRef<AbortController | null>(null);
  const techniciansAbortRef = useRef<AbortController | null>(null);

  // Fuente única de verdad de filtros sincronizada con query params de URL
  const filters = useMemo<ExecutiveReportFilters>(
    () => parseFiltersFromSearchParams(searchParams),
    [searchParams]
  );

  const activeChannel: ExecutiveReportChannel = filters.channel || 'ALL';

  const isDateRangeInvalid = Boolean(
    filters.date_from && filters.date_to && filters.date_from > filters.date_to
  );

  // Inicializar `loading` en true cuando montamos online con rango válido para evitar destello previo al primer fetch
  const [loading, setLoading] = useState(() => isOnline && !isDateRangeInvalid);

  const updateFilters = useCallback(
    (updater: (prev: ExecutiveReportFilters) => ExecutiveReportFilters) => {
      setSearchParams(
        (currentParams) => {
          const currentFilters = parseFiltersFromSearchParams(currentParams);
          const nextFilters = updater(currentFilters);
          return buildSearchParamsFromFilters(nextFilters);
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // Limpieza global al desmontar
  useEffect(() => {
    return () => {
      reportAbortRef.current?.abort();
      reportAbortRef.current = null;
      techniciansAbortRef.current?.abort();
      techniciansAbortRef.current = null;
    };
  }, []);

  // Carga resiliente del catálogo de técnicos con AbortController
  const loadTechnicians = useCallback(async () => {
    if (!isOnline) {
      techniciansAbortRef.current?.abort();
      techniciansAbortRef.current = null;
      setTechniciansError(null);
      return;
    }

    techniciansAbortRef.current?.abort();
    const controller = new AbortController();
    techniciansAbortRef.current = controller;

    try {
      const list = await fetchOrganizationTechnicians(controller.signal);
      if (controller.signal.aborted) return;
      setTechnicians(list);
      setTechniciansError(null);
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return;
      setTechniciansError(
        extractApiError(err, 'No se pudo cargar el catálogo completo de técnicos.')
      );
    } finally {
      if (techniciansAbortRef.current === controller) {
        techniciansAbortRef.current = null;
      }
    }
  }, [isOnline]);

  useEffect(() => {
    void loadTechnicians();
    return () => {
      techniciansAbortRef.current?.abort();
      techniciansAbortRef.current = null;
    };
  }, [loadTechnicians]);

  // Carga del reporte ejecutivo con AbortController y guardia anti-race-condition
  const loadReport = useCallback(async () => {
    if (!isOnline || isDateRangeInvalid) {
      reportAbortRef.current?.abort();
      reportAbortRef.current = null;
      setLoading(false);
      return;
    }

    reportAbortRef.current?.abort();
    const controller = new AbortController();
    reportAbortRef.current = controller;

    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchExecutiveReport(filters, controller.signal);
      if (controller.signal.aborted) return;
      setReport(data);
      setUseLocalFallbackOnError(false);
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return;
      setLoadError(extractApiError(err, 'No se pudo cargar el reporte ejecutivo.'));
    } finally {
      if (reportAbortRef.current === controller) {
        reportAbortRef.current = null;
        setLoading(false);
      }
    }
  }, [isOnline, filters, isDateRangeInvalid]);

  useEffect(() => {
    if (isOnline && !isDateRangeInvalid) {
      void loadReport();
    } else {
      reportAbortRef.current?.abort();
      reportAbortRef.current = null;
      setLoading(false);
    }
    return () => {
      reportAbortRef.current?.abort();
      reportAbortRef.current = null;
    };
  }, [isOnline, isDateRangeInvalid, loadReport]);

  const handleRefresh = useCallback(() => {
    if (!isOnline || isDateRangeInvalid) return;
    setUseLocalFallbackOnError(false);
    void loadReport();
    if (techniciansError || technicians.length === 0) {
      void loadTechnicians();
    }
  }, [
    isOnline,
    isDateRangeInvalid,
    loadReport,
    techniciansError,
    technicians.length,
    loadTechnicians,
  ]);

  const enableLocalFallback = useCallback(() => {
    setUseLocalFallbackOnError(true);
  }, []);

  // Catálogo resiliente de técnicos: remoto + reporte + IndexedDB + valor activo sin huérfanos
  const technicianOptions = useMemo<TechnicianOption[]>(() => {
    const map = new Map<string, string>();

    for (const tech of technicians) {
      if (tech.id) {
        const baseName = tech.full_name || tech.username;
        map.set(tech.id, tech.is_active === false ? `${baseName} (Inactivo)` : baseName);
      }
    }

    if (report?.by_technician) {
      for (const row of report.by_technician) {
        if (row.technician_id && !map.has(row.technician_id)) {
          map.set(row.technician_id, row.technician_name || row.username);
        }
      }
    }

    for (const log of localLogs) {
      if (log.technicianId && !map.has(log.technicianId)) {
        map.set(log.technicianId, log.technicianName || 'Técnico sin nombre');
      }
    }

    if (filters.technician && !map.has(filters.technician)) {
      map.set(filters.technician, 'Técnico seleccionado');
    }

    return Array.from(map.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es', { sensitivity: 'base' }));
  }, [technicians, report?.by_technician, localLogs, filters.technician]);

  // Catálogo resiliente de clientes: Dexie + reporte + bitácoras locales + fallback activo (MED-19)
  const clientOptions = useMemo<ClientOption[]>(() => {
    const map = new Map<string, string>();

    for (const client of localClients) {
      if (client.id) {
        map.set(
          client.id,
          client.isActive === false ? `${client.name} (Inactivo)` : client.name
        );
      }
    }

    if (report?.by_client) {
      for (const row of report.by_client) {
        if (row.client_id && !map.has(row.client_id)) {
          map.set(row.client_id, row.client_name || 'Cliente sin nombre');
        }
      }
    }

    for (const log of localLogs) {
      if (log.clientId && !map.has(log.clientId)) {
        map.set(log.clientId, log.clientName || 'Cliente sin nombre');
      }
    }

    if (filters.client && !map.has(filters.client)) {
      map.set(filters.client, 'Cliente seleccionado');
    }

    return Array.from(map.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es', { sensitivity: 'base' }));
  }, [localClients, report?.by_client, localLogs, filters.client]);

  // Estados explícitos de vista (sin mezclar silenciosamente offlineFallbackReport)
  const isOfflineMode = !isOnline;
  const isInitialLoading = isOnline && !report && loading && !loadError && !useLocalFallbackOnError;
  const isRefreshing = isOnline && Boolean(report) && loading;
  const hasBlockingError =
    isOnline && !report && Boolean(loadError) && !useLocalFallbackOnError && !loading;
  const hasNonBlockingError = isOnline && Boolean(report) && Boolean(loadError);

  // Cálculo offline perezoso: solo corre offline o cuando el usuario opta explícitamente por caché local tras error
  const needsOfflineCalculation = isOfflineMode || (useLocalFallbackOnError && !report);
  const offlineFallbackReport = useMemo<ExecutiveReportResponse | null>(() => {
    if (!needsOfflineCalculation) return null;
    return buildOfflineExecutiveReport({
      localLogs,
      localClients,
      filters,
      isDateRangeInvalid,
      organization: user?.organization,
    });
  }, [
    needsOfflineCalculation,
    localLogs,
    localClients,
    filters,
    isDateRangeInvalid,
    user?.organization,
  ]);

  const dataSource: ReportDataSource = isOnline && report ? 'server' : 'offline_cache';
  const activeData: ExecutiveReportResponse | null =
    isOnline && report ? report : offlineFallbackReport;

  const organizationName =
    activeData?.organization.name || user?.organization?.name || 'Organización';

  const hasActiveFilters = Boolean(
    activeChannel !== 'ALL' ||
      filters.date_from ||
      filters.date_to ||
      filters.technician ||
      filters.client ||
      filters.status ||
      filters.service_type
  );

  // Presets de fecha reactivos al cruce de medianoche (LOW-07)
  const datePresets = useMemo(() => buildDatePresets(), [todayKey]);
  const activePreset = useMemo<DatePresetId | null>(
    () => resolveActiveDatePreset(filters.date_from, filters.date_to, datePresets),
    [filters.date_from, filters.date_to, datePresets]
  );

  const periodLabel = useMemo(
    () => formatPeriodSummary(filters.date_from, filters.date_to, isDateRangeInvalid),
    [filters.date_from, filters.date_to, isDateRangeInvalid]
  );

  const scopeChips = useMemo<ScopeChip[]>(() => {
    const chips: ScopeChip[] = [];

    if (activeChannel !== 'ALL') {
      chips.push({
        key: 'channel',
        label: 'Canal',
        value: EXECUTIVE_CHANNEL_LABELS[activeChannel],
      });
    }

    if (filters.date_from || filters.date_to) {
      chips.push({
        key: 'date_range',
        label: 'Periodo',
        value: periodLabel,
      });
    }

    if (filters.technician) {
      const techLabel =
        technicianOptions.find((t) => t.id === filters.technician)?.label || 'Técnico';
      chips.push({
        key: 'technician',
        label: 'Técnico',
        value: techLabel,
      });
    }

    if (filters.client) {
      const clientLabel =
        clientOptions.find((c) => c.id === filters.client)?.label || 'Cliente';
      chips.push({
        key: 'client',
        label: 'Cliente',
        value: clientLabel,
      });
    }

    if (filters.status) {
      chips.push({
        key: 'status',
        label: 'Estado',
        value: LOG_STATUS_LABELS[filters.status],
      });
    }

    if (filters.service_type) {
      chips.push({
        key: 'service_type',
        label: 'Servicio',
        value: SERVICE_TYPE_LABELS[filters.service_type],
      });
    }

    return chips;
  }, [activeChannel, filters, periodLabel, technicianOptions, clientOptions]);

  // Acciones de filtros
  const setFilterField = useCallback(
    <K extends keyof ExecutiveReportFilters>(key: K, value: ExecutiveReportFilters[K]) => {
      updateFilters((prev) => {
        if (key === 'channel' && value === 'WORKSHOP') {
          return {
            ...prev,
            channel: 'WORKSHOP',
            status: '',
            service_type: '',
          };
        }
        return { ...prev, [key]: value };
      });
    },
    [updateFilters]
  );

  const toggleFilterField = useCallback(
    <K extends keyof ExecutiveReportFilters>(
      key: K,
      value: NonNullable<ExecutiveReportFilters[K]>
    ) => {
      updateFilters((prev) => ({
        ...prev,
        [key]: prev[key] === value ? (key === 'channel' ? 'ALL' : '') : value,
      }));
    },
    [updateFilters]
  );

  const applyDatePreset = useCallback(
    (presetId: DatePresetId) => {
      const preset = datePresets.find((p) => p.id === presetId);
      if (!preset) return;
      updateFilters((prev) => ({
        ...prev,
        date_from: preset.dateFrom,
        date_to: preset.dateTo,
      }));
    },
    [datePresets, updateFilters]
  );

  const swapDateRange = useCallback(() => {
    updateFilters((prev) => ({
      ...prev,
      date_from: prev.date_to || '',
      date_to: prev.date_from || '',
    }));
  }, [updateFilters]);

  const clearDateRange = useCallback(() => {
    updateFilters((prev) => ({
      ...prev,
      date_from: '',
      date_to: '',
    }));
  }, [updateFilters]);

  const removeScopeFilter = useCallback(
    (key: ScopeFilterKey) => {
      if (key === 'date_range') {
        clearDateRange();
        return;
      }
      if (key === 'channel') {
        updateFilters((prev) => ({ ...prev, channel: 'ALL' }));
        return;
      }
      updateFilters((prev) => ({ ...prev, [key]: '' }));
    },
    [clearDateRange, updateFilters]
  );

  const clearFilters = useCallback(() => {
    updateFilters(() => ({ ...EMPTY_FILTERS }));
  }, [updateFilters]);

  const clearLoadError = useCallback(() => {
    setLoadError(null);
  }, []);

  return {
    isOnline,
    isOfflineMode,
    pendingCount,
    errorCount,
    isLogsCacheTruncated,
    totalRemoteLogsCount,
    localLogsCount: localLogs.length,
    openSyncDrawer,
    localClients,
    clientOptions,
    technicianOptions,
    techniciansError,
    loadTechnicians,
    filters,
    activeChannel,
    isDateRangeInvalid,
    hasActiveFilters,
    datePresets,
    activePreset,
    periodLabel,
    scopeChips,
    organizationName,
    activeData,
    dataSource,
    loading,
    isInitialLoading,
    isRefreshing,
    hasBlockingError,
    hasNonBlockingError,
    useLocalFallbackOnError,
    enableLocalFallback,
    loadError,
    clearLoadError,
    handleRefresh,
    setFilterField,
    toggleFilterField,
    applyDatePreset,
    swapDateRange,
    clearDateRange,
    removeScopeFilter,
    clearFilters,
  };
}
