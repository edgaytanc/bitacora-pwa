import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'react-router-dom';
import {
  db,
  type LocalServiceAssignment,
  type LocalServiceLog,
} from '../../db/indexedDb';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import type { ServiceType } from '../../types';
import { compareAssignmentsPriority } from '../../utils/assignmentSchedule';
import { isOverdueLocal, isTodayLocal, toLocalDateKey } from '../../utils/dateLocal';
import { formatDateGroupHeader, formatShortDate, formatTimeOnly } from './formatters';
import {
  SERVICE_TYPE_OPTIONS,
  type AssignmentUrgency,
  type DashboardKpis,
  type FilterOption,
  type FilterTab,
  type NextAssignmentSummary,
  type TechnicianSummary,
  type TimelineGroup,
  type ViewMode,
} from './types';

const DASHBOARD_FILTER_TABS: FilterTab[] = [
  'ALL',
  'PENDING',
  'UNSIGNED',
  'SYNCED',
  'SIGNED',
  'ERROR',
];

const QUERY_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const DASHBOARD_QUERY_KEYS = [
  'client',
  'technician',
  'dateFrom',
  'date_from',
  'dateTo',
  'date_to',
  'serviceType',
  'service_type',
  'filter',
  'status',
] as const;

interface ParsedDashboardQueryFilters {
  hasAnyParam: boolean;
  filter: FilterTab;
  serviceTypeFilter: ServiceType | 'ALL';
  technicianFilter: string | null;
  clientFilter: string;
  dateFrom: string;
  dateTo: string;
}

function parseDashboardQueryFilters(params: URLSearchParams): ParsedDashboardQueryFilters {
  const hasAnyParam = DASHBOARD_QUERY_KEYS.some((key) => params.has(key));

  const rawFilter = (params.get('filter') || '').trim().toUpperCase();
  const rawStatus = (params.get('status') || '').trim().toUpperCase();
  let filter: FilterTab = 'ALL';
  if (DASHBOARD_FILTER_TABS.includes(rawFilter as FilterTab)) {
    filter = rawFilter as FilterTab;
  } else if (rawStatus === 'SIGNED' || rawStatus === 'CLOSED') {
    filter = 'SIGNED';
  } else if (rawStatus === 'DRAFT') {
    filter = 'UNSIGNED';
  } else if (rawStatus === 'SYNCED') {
    filter = 'SYNCED';
  }

  const rawServiceType = (
    params.get('serviceType') ||
    params.get('service_type') ||
    ''
  )
    .trim()
    .toUpperCase();
  const serviceTypeFilter: ServiceType | 'ALL' = SERVICE_TYPE_OPTIONS.includes(
    rawServiceType as ServiceType
  )
    ? (rawServiceType as ServiceType)
    : 'ALL';

  const rawTechnician = (params.get('technician') || '').trim();
  const technicianFilter = rawTechnician || null;

  const clientFilter = (params.get('client') || '').trim();

  const rawDateFrom = (params.get('dateFrom') || params.get('date_from') || '').trim();
  const dateFrom = QUERY_DATE_ONLY_REGEX.test(rawDateFrom) ? rawDateFrom : '';

  const rawDateTo = (params.get('dateTo') || params.get('date_to') || '').trim();
  const dateTo = QUERY_DATE_ONLY_REGEX.test(rawDateTo) ? rawDateTo : '';

  return {
    hasAnyParam,
    filter,
    serviceTypeFilter,
    technicianFilter,
    clientFilter,
    dateFrom,
    dateTo,
  };
}

function isLaterIso(candidate: string | null | undefined, current: string | null | undefined): boolean {
  if (!candidate) return false;
  if (!current) return true;
  const candidateMs = Date.parse(candidate);
  const currentMs = Date.parse(current);
  if (Number.isFinite(candidateMs) && Number.isFinite(currentMs)) {
    return candidateMs > currentMs;
  }
  return candidate > current;
}

function resolveAssignmentUrgency(
  assignment: LocalServiceAssignment,
  now: Date
): { urgency: AssignmentUrgency; urgencyLabel: string } {
  if (!assignment.scheduledFor) {
    return { urgency: 'UNSCHEDULED', urgencyLabel: 'Sin horario' };
  }
  if (isOverdueLocal(assignment.scheduledFor, now)) {
    return {
      urgency: 'OVERDUE',
      urgencyLabel: `Vencida · ${formatShortDate(assignment.scheduledFor)}`,
    };
  }
  if (isTodayLocal(assignment.scheduledFor, now)) {
    return {
      urgency: 'TODAY',
      urgencyLabel: `Hoy ${formatTimeOnly(assignment.scheduledFor)}`,
    };
  }
  return {
    urgency: 'UPCOMING',
    urgencyLabel: formatShortDate(assignment.scheduledFor),
  };
}

export function useDashboardData() {
  const { user, isAdmin } = useAuth();
  const {
    isOnline,
    isSyncing,
    pendingCount,
    errorCount,
    pendingLogsCount,
    pendingAssignmentsCount,
    errorLogsCount,
    errorAssignmentsCount,
    lastSyncedAt,
    lastSyncMessage,
    lastPullError,
    hasCompletedInitialSync,
    totalRemoteLogsCount,
    isLogsCacheTruncated,
    syncNow,
    syncSingleLog,
    openSyncDrawer,
  } = useSync();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = useMemo(() => parseDashboardQueryFilters(searchParams), []);
  const lastAppliedSearchRef = useRef<string>(searchParams.toString());

  const [filter, setFilter] = useState<FilterTab>(initialQuery.filter);
  const [serviceTypeFilter, setServiceTypeFilter] = useState<ServiceType | 'ALL'>(
    initialQuery.serviceTypeFilter
  );
  // Filtra estrictamente por technicianId (o 'unassigned' si falta ID)
  const [technicianFilter, setTechnicianFilter] = useState<string | null>(
    initialQuery.technicianFilter
  );
  const [clientFilter, setClientFilter] = useState<string>(initialQuery.clientFilter);
  const [dateFrom, setDateFrom] = useState<string>(initialQuery.dateFrom);
  const [dateTo, setDateTo] = useState<string>(initialQuery.dateTo);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [search, setSearch] = useState('');
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);
  // Reloj reactivo cada 60 s y al volver a foco para actualizar vencimientos y cortes de día (MED-14)
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const refreshTick = () => setNowTick(Date.now());
    const intervalId = window.setInterval(refreshTick, 60_000);
    const handleVisibility = () => {
      if (!document.hidden) refreshTick();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Sincronizar filtros cuando el usuario llega desde /reports con query params nuevos
  useEffect(() => {
    const serialized = searchParams.toString();
    if (serialized === lastAppliedSearchRef.current) return;
    lastAppliedSearchRef.current = serialized;
    const parsed = parseDashboardQueryFilters(searchParams);
    if (!parsed.hasAnyParam) return;
    setFilter(parsed.filter);
    setServiceTypeFilter(parsed.serviceTypeFilter);
    setTechnicianFilter(parsed.technicianFilter);
    setClientFilter(parsed.clientFilter);
    setDateFrom(parsed.dateFrom);
    setDateTo(parsed.dateTo);
  }, [searchParams]);

  const logs = useLiveQuery(
    () => db.serviceLogs.orderBy('startedAt').reverse().toArray(),
    [],
    undefined
  );
  const clients = useLiveQuery(() => db.clients.orderBy('name').toArray(), [], []);
  const drafts = useLiveQuery(
    () => db.serviceLogDrafts.orderBy('updatedAt').reverse().toArray(),
    [],
    []
  );
  const assignments = useLiveQuery(() => db.serviceAssignments.toArray(), [], []);

  const isLoading = logs === undefined;

  const allLogs = useMemo(() => {
    const raw = logs ?? [];
    if (isAdmin || !user) return raw;
    return raw.filter((l) => !l.technicianId || l.technicianId === user.id);
  }, [logs, isAdmin, user]);

  const isInitialLoading =
    logs === undefined ||
    (allLogs.length === 0 &&
      !lastSyncedAt &&
      !lastPullError &&
      (isSyncing || (isOnline && !hasCompletedInitialSync)));

  const localPendingLogsCount = useMemo(
    () => allLogs.filter((l) => l.syncStatus !== 'SYNCED').length,
    [allLogs]
  );

  const localErrorLogsCount = useMemo(
    () => allLogs.filter((l) => l.syncStatus === 'ERROR').length,
    [allLogs]
  );

  const currentUserName = user
    ? `${user.first_name} ${user.last_name}`.trim() || user.username
    : '';

  const assignmentTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of assignments) {
      map.set(item.id, item.title);
    }
    return map;
  }, [assignments]);

  const draftAssignmentIds = useMemo(() => {
    const ids = new Set<string>();
    for (const draft of drafts) {
      if (draft.assignmentId) {
        ids.add(draft.assignmentId);
      }
    }
    return ids;
  }, [drafts]);

  // Asignaciones activas relevantes para el rol actual, priorizando IN_PROGRESS igual que /assignments (LOW-05, MED-14)
  const {
    activeAssignmentsCount,
    overdueAssignmentsCount,
    todayAssignmentsCount,
    urgentAssignmentsCount,
    nextAssignment,
  } = useMemo(() => {
    const now = new Date(nowTick);
    const scoped = assignments.filter((a) => {
      if (a.status !== 'PENDING' && a.status !== 'IN_PROGRESS') return false;
      if (isAdmin || !user) return true;
      return a.technicianId === user.id;
    });

    const sorted = [...scoped].sort((a, b) => compareAssignmentsPriority(a, b, now));

    let overdue = 0;
    let today = 0;
    let urgent = 0;

    for (const item of sorted) {
      const isOverdue = Boolean(item.scheduledFor && isOverdueLocal(item.scheduledFor, now));
      const isToday = Boolean(item.scheduledFor && isTodayLocal(item.scheduledFor, now));
      if (isOverdue) overdue += 1;
      if (isToday) today += 1;
      if (isOverdue || isToday) urgent += 1;
    }

    let next: NextAssignmentSummary | null = null;
    if (sorted.length > 0) {
      const first = sorted[0];
      const { urgency, urgencyLabel } = resolveAssignmentUrgency(first, now);
      next = {
        assignment: first,
        urgency,
        urgencyLabel,
        hasDraft: draftAssignmentIds.has(first.id),
      };
    }

    return {
      activeAssignmentsCount: sorted.length,
      overdueAssignmentsCount: overdue,
      todayAssignmentsCount: today,
      urgentAssignmentsCount: urgent,
      nextAssignment: next,
    };
  }, [assignments, isAdmin, user, draftAssignmentIds, nowTick]);

  const todayKey = useMemo(() => toLocalDateKey(new Date(nowTick)), [nowTick]);

  // Métricas KPI calculadas en zona horaria local
  const kpis = useMemo<DashboardKpis>(() => {
    const total = allLogs.length;
    const synced = allLogs.filter((l) => l.syncStatus === 'SYNCED').length;
    const signedOrClosed = allLogs.filter(
      (l) => l.status === 'SIGNED' || l.status === 'CLOSED'
    ).length;
    const unsigned = total - signedOrClosed;
    const syncRate = total > 0 ? Math.round((synced / total) * 100) : null;

    const currentTodayKey = todayKey;
    const monthPrefix = currentTodayKey.slice(0, 7);

    let todayCount = 0;
    let monthCount = 0;
    let totalChecklistItems = 0;
    let checkedChecklistItems = 0;

    for (const log of allLogs) {
      const logKey = toLocalDateKey(log.startedAt);
      if (logKey === currentTodayKey) todayCount += 1;
      if (monthPrefix && logKey.startsWith(monthPrefix)) monthCount += 1;

      if (Array.isArray(log.checklist)) {
        totalChecklistItems += log.checklist.length;
        checkedChecklistItems += log.checklist.filter((i) => i.checked).length;
      }
    }

    const checklistCompletion =
      totalChecklistItems > 0
        ? Math.round((checkedChecklistItems / totalChecklistItems) * 100)
        : 0;

    return {
      total,
      synced,
      signedOrClosed,
      unsigned,
      todayCount,
      monthCount,
      signedRate: total > 0 ? Math.round((signedOrClosed / total) * 100) : 0,
      syncRate,
      checklistCompletion,
    };
  }, [allLogs, todayKey]);

  // Resumen de técnicos agrupado estrictamente por technicianId (sin imputar lastSyncedAt falso)
  const technicians = useMemo<TechnicianSummary[]>(() => {
    const map = new Map<string, TechnicianSummary>();

    if (user?.id && currentUserName) {
      map.set(user.id, {
        id: user.id,
        name: currentUserName,
        isCurrentUser: true,
        roleLabel: user.role === 'ADMIN' ? 'Administrador' : 'Técnico',
        totalLogs: 0,
        pendingLogs: 0,
        signedLogs: 0,
        lastActivityAt: null,
      });
    }

    for (const log of allLogs) {
      const techId = (log.technicianId || '').trim() || 'unassigned';
      const fallbackName =
        techId === user?.id
          ? currentUserName
          : techId === 'unassigned'
            ? 'Sin asignar'
            : 'Técnico';
      const resolvedName = (log.technicianName || '').trim() || fallbackName;
      const existing = map.get(techId);
      const activityTs = log.syncedAt || log.updatedAt || log.startedAt;

      if (existing) {
        existing.totalLogs += 1;
        if (log.syncStatus !== 'SYNCED') existing.pendingLogs += 1;
        if (log.status === 'SIGNED' || log.status === 'CLOSED') existing.signedLogs += 1;
        if (isLaterIso(activityTs, existing.lastActivityAt)) {
          existing.lastActivityAt = activityTs;
        }
      } else {
        map.set(techId, {
          id: techId,
          name: resolvedName,
          isCurrentUser: Boolean(user?.id && techId === user.id),
          totalLogs: 1,
          pendingLogs: log.syncStatus !== 'SYNCED' ? 1 : 0,
          signedLogs: log.status === 'SIGNED' || log.status === 'CLOSED' ? 1 : 0,
          lastActivityAt: activityTs,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.isCurrentUser !== b.isCurrentUser) return a.isCurrentUser ? -1 : 1;
      return b.totalLogs - a.totalLogs;
    });
  }, [allLogs, currentUserName, user?.id, user?.role]);

  const selectedTechnicianName = useMemo(() => {
    if (!technicianFilter) return null;
    const match = technicians.find((t) => t.id === technicianFilter);
    return match ? match.name : technicianFilter === 'unassigned' ? 'Sin asignar' : technicianFilter;
  }, [technicianFilter, technicians]);

  const isDateRangeInvalid = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  // Filtrado de bitácoras (fechas locales + technicianId)
  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allLogs.filter((log) => {
      if (filter === 'PENDING' && log.syncStatus === 'SYNCED') return false;
      if (filter === 'UNSIGNED' && (log.status === 'SIGNED' || log.status === 'CLOSED')) {
        return false;
      }
      if (filter === 'SYNCED' && log.syncStatus !== 'SYNCED') return false;
      if (filter === 'SIGNED' && log.status !== 'SIGNED' && log.status !== 'CLOSED') return false;
      if (filter === 'ERROR' && log.syncStatus !== 'ERROR') return false;

      if (serviceTypeFilter !== 'ALL' && log.serviceType !== serviceTypeFilter) return false;

      if (clientFilter && log.clientId !== clientFilter) return false;

      const logDateKey = toLocalDateKey(log.startedAt);
      if (dateFrom && (!logDateKey || logDateKey < dateFrom)) return false;
      if (dateTo && (!logDateKey || logDateKey > dateTo)) return false;

      if (technicianFilter) {
        const logTechId = (log.technicianId || '').trim() || 'unassigned';
        if (logTechId !== technicianFilter) return false;
      }

      if (!q) return true;
      const haystack = [
        log.clientName,
        log.findings,
        log.workDone,
        log.technicianName,
        log.signedByName,
        log.correlative ? `#${log.correlative}` : '',
        log.correlative ? String(log.correlative) : '',
        log.equipmentInfo?.brand,
        log.equipmentInfo?.model,
        log.equipmentInfo?.serial,
        log.equipmentInfo?.asset_tag,
        log.equipmentInfo?.location,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [
    allLogs,
    filter,
    serviceTypeFilter,
    clientFilter,
    dateFrom,
    dateTo,
    technicianFilter,
    search,
  ]);

  // Agrupación cronológica en zona horaria local para modo Agenda / Línea de tiempo
  const timelineGroups = useMemo<TimelineGroup[]>(() => {
    const groups = new Map<string, LocalServiceLog[]>();
    for (const log of filteredLogs) {
      const dateKey = toLocalDateKey(log.startedAt || log.updatedAt) || 'Sin fecha';
      const bucket = groups.get(dateKey);
      if (bucket) {
        bucket.push(log);
      } else {
        groups.set(dateKey, [log]);
      }
    }
    return Array.from(groups.entries()).map(([dateKey, items]) => ({
      dateKey,
      label: formatDateGroupHeader(dateKey),
      items,
    }));
  }, [filteredLogs]);

  const filterOptions = useMemo<FilterOption[]>(
    () => [
      { id: 'ALL', label: 'Todas', count: allLogs.length },
      { id: 'PENDING', label: 'Pendientes', count: localPendingLogsCount },
      { id: 'UNSIGNED', label: 'Sin firma', count: kpis.unsigned },
      { id: 'SYNCED', label: 'Sincronizadas', count: kpis.synced },
      { id: 'SIGNED', label: 'Firmadas', count: kpis.signedOrClosed },
      ...(localErrorLogsCount > 0 || filter === 'ERROR'
        ? [{ id: 'ERROR' as const, label: 'Con error', count: localErrorLogsCount }]
        : []),
    ],
    [
      allLogs.length,
      localPendingLogsCount,
      kpis.unsigned,
      kpis.synced,
      kpis.signedOrClosed,
      localErrorLogsCount,
      filter,
    ]
  );

  const activeSecondaryFiltersCount =
    (serviceTypeFilter !== 'ALL' ? 1 : 0) +
    (technicianFilter ? 1 : 0) +
    (clientFilter ? 1 : 0) +
    (dateFrom || dateTo ? 1 : 0);

  const hasActiveFilters =
    filter !== 'ALL' ||
    serviceTypeFilter !== 'ALL' ||
    Boolean(clientFilter) ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    Boolean(technicianFilter) ||
    Boolean(search.trim());

  const isTodayDateFilterActive = Boolean(
    todayKey && dateFrom === todayKey && dateTo === todayKey
  );

  const toggleTodayFilter = useCallback(() => {
    const key = toLocalDateKey(new Date());
    if (!key) return;
    if (dateFrom === key && dateTo === key) {
      setDateFrom('');
      setDateTo('');
    } else {
      setDateFrom(key);
      setDateTo(key);
    }
  }, [dateFrom, dateTo]);

  const toggleStatusFilter = useCallback((tab: FilterTab) => {
    setFilter((prev) => (prev === tab ? 'ALL' : tab));
  }, []);

  const clearAllFilters = useCallback(() => {
    setFilter('ALL');
    setServiceTypeFilter('ALL');
    setClientFilter('');
    setDateFrom('');
    setDateTo('');
    setTechnicianFilter(null);
    setSearch('');
    const nextParams = new URLSearchParams(searchParams);
    let mutated = false;
    for (const key of DASHBOARD_QUERY_KEYS) {
      if (nextParams.has(key)) {
        nextParams.delete(key);
        mutated = true;
      }
    }
    if (mutated) {
      lastAppliedSearchRef.current = nextParams.toString();
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleRetrySingleLog = useCallback(
    async (logId: string) => {
      setRetryingLogId(logId);
      try {
        await syncSingleLog(logId);
      } catch {
        // El error actualizado se refleja directamente en caché local (syncError)
      } finally {
        setRetryingLogId(null);
      }
    },
    [syncSingleLog]
  );

  return {
    isAdmin,
    isOnline,
    isSyncing,
    isLoading,
    isInitialLoading,
    pendingCount,
    errorCount,
    pendingLogsCount,
    pendingAssignmentsCount,
    errorLogsCount,
    errorAssignmentsCount,
    localPendingLogsCount,
    localErrorLogsCount,
    lastSyncedAt,
    lastSyncMessage,
    lastPullError,
    hasCompletedInitialSync,
    totalRemoteLogsCount,
    isLogsCacheTruncated,
    syncNow,
    openSyncDrawer,
    allLogs,
    filteredLogs,
    timelineGroups,
    clients,
    drafts,
    assignmentTitleById,
    activeAssignmentsCount,
    overdueAssignmentsCount,
    todayAssignmentsCount,
    urgentAssignmentsCount,
    nextAssignment,
    kpis,
    technicians,
    filter,
    setFilter,
    serviceTypeFilter,
    setServiceTypeFilter,
    technicianFilter,
    setTechnicianFilter,
    selectedTechnicianName,
    clientFilter,
    setClientFilter,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    isDateRangeInvalid,
    viewMode,
    setViewMode,
    search,
    setSearch,
    filterOptions,
    activeSecondaryFiltersCount,
    hasActiveFilters,
    isTodayDateFilterActive,
    toggleTodayFilter,
    toggleStatusFilter,
    clearAllFilters,
    retryingLogId,
    handleRetrySingleLog,
  };
}
