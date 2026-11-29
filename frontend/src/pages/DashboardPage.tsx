import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  CloudOff,
  FileText,
  List,
  PenTool,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { db, type LocalServiceLog } from '../db/indexedDb';
import { useSync } from '../context/SyncContext';
import { useAuth } from '../context/AuthContext';
import { SERVICE_TYPE_LABELS, type ServiceType } from '../types';
import { LogStatusBadge, ServiceTypeBadge } from '../components/StatusBadges';

type FilterTab = 'ALL' | 'PENDING' | 'SYNCED' | 'SIGNED' | 'ERROR';
type ViewMode = 'list' | 'timeline';

const SERVICE_TYPE_OPTIONS: ServiceType[] = [
  'PREVENTIVE',
  'CORRECTIVE',
  'INSTALLATION',
  'SURVEY',
];

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatTimeOnly(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatDateGroupHeader(dateKey: string): string {
  try {
    const today = new Date();
    const todayKey = today.toISOString().slice(0, 10);
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const yesterdayKey = yesterday.toISOString().slice(0, 10);

    if (dateKey === todayKey) return 'Hoy';
    if (dateKey === yesterdayKey) return 'Ayer';

    const [y, m, d] = dateKey.split('-').map(Number);
    const date = new Date(y, (m || 1) - 1, d || 1);
    return new Intl.DateTimeFormat('es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(date);
  } catch {
    return dateKey;
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

interface TechnicianSummary {
  name: string;
  isCurrentUser: boolean;
  roleLabel?: string;
  totalLogs: number;
  pendingLogs: number;
  signedLogs: number;
  lastActivityAt: string | null;
}

export function DashboardPage() {
  const { user, isAdmin } = useAuth();
  const {
    isOnline,
    isSyncing,
    pendingCount,
    errorCount,
    lastSyncedAt,
    lastSyncMessage,
    syncNow,
  } = useSync();

  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [serviceTypeFilter, setServiceTypeFilter] = useState<ServiceType | 'ALL'>('ALL');
  const [technicianFilter, setTechnicianFilter] = useState<string | null>(null);
  const [clientFilter, setClientFilter] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [search, setSearch] = useState('');

  const logs = useLiveQuery(
    () => db.serviceLogs.orderBy('startedAt').reverse().toArray(),
    [],
    undefined
  );
  const clients = useLiveQuery(() => db.clients.orderBy('name').toArray(), [], []);

  const isLoading = logs === undefined;
  const allLogs = useMemo(() => {
    const raw = logs ?? [];
    if (isAdmin || !user) return raw;
    return raw.filter((l) => !l.technicianId || l.technicianId === user.id);
  }, [logs, isAdmin, user]);

  const currentUserName = user
    ? `${user.first_name} ${user.last_name}`.trim() || user.username
    : '';

  // Métricas KPI calculadas directamente de los registros locales/sincronizados
  const kpis = useMemo(() => {
    const total = allLogs.length;
    const synced = allLogs.filter((l) => l.syncStatus === 'SYNCED').length;
    const signedOrClosed = allLogs.filter(
      (l) => l.status === 'SIGNED' || l.status === 'CLOSED'
    ).length;
    const syncRate = total > 0 ? Math.round((synced / total) * 100) : 100;

    let totalChecklistItems = 0;
    let checkedChecklistItems = 0;
    for (const log of allLogs) {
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
      signedRate: total > 0 ? Math.round((signedOrClosed / total) * 100) : 0,
      syncRate,
      checklistCompletion,
    };
  }, [allLogs]);

  // Resumen de técnicos basado exclusivamente en sesión actual y registros de Dexie
  const technicians = useMemo<TechnicianSummary[]>(() => {
    const map = new Map<string, TechnicianSummary>();

    if (currentUserName) {
      map.set(currentUserName.toLowerCase(), {
        name: currentUserName,
        isCurrentUser: true,
        roleLabel: user?.role === 'ADMIN' ? 'Administrador' : 'Técnico',
        totalLogs: 0,
        pendingLogs: 0,
        signedLogs: 0,
        lastActivityAt: lastSyncedAt,
      });
    }

    for (const log of allLogs) {
      const rawName = (log.technicianName || '').trim() || currentUserName || 'Sin asignar';
      const key = rawName.toLowerCase();
      const existing = map.get(key);
      const activityTs = log.syncedAt || log.updatedAt || log.startedAt;

      if (existing) {
        existing.totalLogs += 1;
        if (log.syncStatus !== 'SYNCED') existing.pendingLogs += 1;
        if (log.status === 'SIGNED' || log.status === 'CLOSED') existing.signedLogs += 1;
        if (!existing.lastActivityAt || activityTs > existing.lastActivityAt) {
          existing.lastActivityAt = activityTs;
        }
      } else {
        map.set(key, {
          name: rawName,
          isCurrentUser: false,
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
  }, [allLogs, currentUserName, user?.role, lastSyncedAt]);

  // Filtrado de bitácoras
  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allLogs.filter((log) => {
      if (filter === 'PENDING' && log.syncStatus === 'SYNCED') return false;
      if (filter === 'SYNCED' && log.syncStatus !== 'SYNCED') return false;
      if (filter === 'SIGNED' && log.status !== 'SIGNED' && log.status !== 'CLOSED') return false;
      if (filter === 'ERROR' && log.syncStatus !== 'ERROR') return false;

      if (serviceTypeFilter !== 'ALL' && log.serviceType !== serviceTypeFilter) return false;

      if (clientFilter && log.clientId !== clientFilter) return false;

      const logDateKey = (log.startedAt || '').slice(0, 10);
      if (dateFrom && logDateKey < dateFrom) return false;
      if (dateTo && logDateKey > dateTo) return false;

      if (technicianFilter) {
        const logTech = ((log.technicianName || '').trim() || currentUserName || 'Sin asignar').toLowerCase();
        if (logTech !== technicianFilter.toLowerCase()) return false;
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
    currentUserName,
    search,
  ]);

  // Agrupación cronológica para modo Agenda / Línea de tiempo
  const timelineGroups = useMemo(() => {
    const groups = new Map<string, LocalServiceLog[]>();
    for (const log of filteredLogs) {
      const dateKey = (log.startedAt || log.updatedAt || '').slice(0, 10) || 'Sin fecha';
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

  const filterOptions: { id: FilterTab; label: string; count: number }[] = [
    { id: 'ALL', label: 'Todas', count: allLogs.length },
    { id: 'PENDING', label: 'Pendientes', count: pendingCount },
    { id: 'SYNCED', label: 'Sincronizadas', count: kpis.synced },
    { id: 'SIGNED', label: 'Firmadas', count: kpis.signedOrClosed },
    ...(errorCount > 0 ? [{ id: 'ERROR' as const, label: 'Con error', count: errorCount }] : []),
  ];

  const hasActiveFilters =
    filter !== 'ALL' ||
    serviceTypeFilter !== 'ALL' ||
    Boolean(clientFilter) ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    Boolean(technicianFilter) ||
    Boolean(search.trim());

  const clearAllFilters = () => {
    setFilter('ALL');
    setServiceTypeFilter('ALL');
    setClientFilter('');
    setDateFrom('');
    setDateTo('');
    setTechnicianFilter(null);
    setSearch('');
  };

  return (
    <div className="space-y-6">
      {/* Encabezado operativo */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {isAdmin ? 'Tablero de Supervisión' : 'Mi Operación en Campo'}
          </h1>
          <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            {lastSyncMessage
              ? lastSyncMessage
              : lastSyncedAt
                ? `Última sincronización: ${formatShortDate(lastSyncedAt)}`
                : isAdmin
                  ? 'Bitácoras de toda tu organización sincronizadas en tiempo real'
                  : 'Tus visitas técnicas registradas en local y sincronizadas'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <Link to="/clients" className="btn-secondary hidden sm:inline-flex">
                <Building2 className="h-4 w-4" />
                <span>Clientes</span>
              </Link>
              <Link to="/reports" className="btn-secondary hidden sm:inline-flex">
                <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Reportes</span>
              </Link>
            </>
          )}
          <Link to="/new" className="btn-primary hidden sm:inline-flex">
            <Plus className="h-4 w-4" />
            <span>Nueva Bitácora</span>
          </Link>
        </div>
      </div>

      {/* Aviso prioritario de cola local / errores */}
      {pendingCount > 0 && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-medium ring-1 ${
            errorCount > 0
              ? 'bg-rose-500/10 text-rose-800 ring-rose-500/30 dark:text-rose-200'
              : 'bg-amber-500/10 text-amber-900 ring-amber-500/30 dark:text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {errorCount > 0 ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            ) : !isOnline ? (
              <CloudOff className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            ) : (
              <Clock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            )}
            <span>
              {errorCount > 0
                ? `${errorCount} bitácora(s) presentaron error al sincronizar. Revisa o reintenta.`
                : isOnline
                  ? `${pendingCount} bitácora(s) en cola local listas para subir.`
                  : `${pendingCount} bitácora(s) resguardadas en local esperando conexión.`}
            </span>
          </div>
          {isOnline && (
            <button
              type="button"
              onClick={() => void syncNow()}
              disabled={isSyncing}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Sincronizando...' : 'Sincronizar ahora'}
            </button>
          )}
        </div>
      )}

      {/* Tarjetas KPI */}
      <section aria-label="Indicadores clave" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Total bitácoras
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <ClipboardCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {isLoading ? '—' : kpis.total}
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {kpis.synced} sincronizada{kpis.synced === 1 ? '' : 's'}
          </p>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Pendientes local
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
              {errorCount > 0 ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <Clock className="h-4 w-4" />
              )}
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {pendingCount}
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {errorCount > 0
              ? `${errorCount} con error de envío`
              : pendingCount > 0
                ? 'En cola IndexedDB'
                : 'Cola limpia'}
          </p>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Firmadas / Cerradas
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <PenTool className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {isLoading ? '—' : kpis.signedOrClosed}
          </p>
          <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {kpis.signedRate}% con conformidad
          </p>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Tasa de sincronización
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {isLoading ? '—' : `${kpis.syncRate}%`}
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500 transition-all duration-300"
                style={{ width: `${kpis.syncRate}%` }}
              />
            </div>
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              Chk {kpis.checklistCompletion}%
            </span>
          </div>
        </div>
      </section>

      {/* Layout principal en escritorio: Bitácoras (2/3 para ADMIN, 100% para TECHNICIAN) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Columna principal: Buscador, filtros y vista de bitácoras */}
        <section className={`space-y-4 ${isAdmin ? 'xl:col-span-8' : 'xl:col-span-12'}`}>
          {/* Barra de herramientas: búsqueda + selector Lista / Agenda */}
          <div className="surface-card space-y-3 p-3.5 sm:p-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar cliente, folio #, serie, activo o hallazgo..."
                  className="field-input py-2.5 pl-10 pr-9"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Alternador Lista vs Agenda/Línea de tiempo */}
              <div
                role="group"
                aria-label="Modo de visualización"
                className="inline-flex shrink-0 self-start rounded-xl border border-slate-200/90 bg-slate-100/90 p-0.5 sm:self-auto dark:border-slate-800 dark:bg-slate-950"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-pressed={viewMode === 'list'}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                    viewMode === 'list'
                      ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  Lista
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('timeline')}
                  aria-pressed={viewMode === 'timeline'}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                    viewMode === 'timeline'
                      ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  Agenda
                </button>
              </div>
            </div>

            {/* Filtros por estado de sincronización */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-1 gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {filterOptions.map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      aria-pressed={active}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                        active
                          ? 'bg-indigo-600 text-white shadow-sm dark:bg-indigo-500'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-400'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filtro por tipo de servicio + chip de técnico activo */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <SlidersHorizontal className="h-3 w-3" />
                  Servicio:
                </span>
                <button
                  type="button"
                  onClick={() => setServiceTypeFilter('ALL')}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                    serviceTypeFilter === 'ALL'
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  Todos
                </button>
                {SERVICE_TYPE_OPTIONS.map((type) => {
                  const active = serviceTypeFilter === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setServiceTypeFilter(active ? 'ALL' : type)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                      }`}
                    >
                      {SERVICE_TYPE_LABELS[type]}
                    </button>
                  );
                })}
              </div>

              {technicianFilter && (
                <button
                  type="button"
                  onClick={() => setTechnicianFilter(null)}
                  className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-500/30 hover:bg-indigo-500/20 dark:text-indigo-300"
                >
                  <span>Técnico: {technicianFilter}</span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Filtros avanzados de supervisión para ADMIN: Cliente y Rango de Fechas */}
            {isAdmin && (
              <div className="grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-2.5 sm:grid-cols-3 dark:border-slate-800/80">
                <div>
                  <label
                    htmlFor="dash-client-filter"
                    className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Cliente
                  </label>
                  <select
                    id="dash-client-filter"
                    value={clientFilter}
                    onChange={(e) => setClientFilter(e.target.value)}
                    className="field-input py-1.5 text-xs"
                  >
                    <option value="">Todos los clientes</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="dash-date-from"
                    className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Desde
                  </label>
                  <input
                    id="dash-date-from"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="field-input py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="dash-date-to"
                    className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Hasta
                  </label>
                  <input
                    id="dash-date-to"
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="field-input py-1.5 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Esqueleto de carga inicial */}
          {isLoading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Cargando bitácoras">
              {[1, 2, 3].map((n) => (
                <div key={n} className="surface-card animate-pulse p-4">
                  <div className="flex items-center gap-2">
                    <div className="h-4 w-20 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-4 w-24 rounded-full bg-slate-200 dark:bg-slate-800" />
                  </div>
                  <div className="mt-3 h-5 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="mt-2 h-3.5 w-1/2 rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
              ))}
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="surface-card border-dashed px-6 py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                <FileText className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                {allLogs.length === 0
                  ? 'Aún no hay bitácoras registradas'
                  : 'Sin coincidencias para los filtros actuales'}
              </h2>
              <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                {allLogs.length === 0
                  ? 'Registra tu primera visita técnica en campo. Funciona incluso sin conexión a internet.'
                  : 'Ajusta el término de búsqueda o limpia los filtros activos.'}
              </p>
              <div className="mt-5 flex justify-center gap-2">
                {allLogs.length === 0 ? (
                  <Link to="/new" className="btn-primary">
                    <Plus className="h-4 w-4" />
                    Crear primera bitácora
                  </Link>
                ) : (
                  hasActiveFilters && (
                    <button type="button" onClick={clearAllFilters} className="btn-secondary">
                      Limpiar filtros
                    </button>
                  )
                )}
              </div>
            </div>
          ) : viewMode === 'list' ? (
            /* MODO LISTA ESTRUCTURADA */
            <div className="space-y-2.5">
              {filteredLogs.map((log) => {
                const eqParts = [
                  log.equipmentInfo?.brand,
                  log.equipmentInfo?.model,
                  log.equipmentInfo?.serial,
                  log.equipmentInfo?.asset_tag ? `Activo: ${log.equipmentInfo.asset_tag}` : null,
                ].filter(Boolean);
                const checkedCount = (log.checklist || []).filter((c) => c.checked).length;
                const totalChecklist = (log.checklist || []).length;

                return (
                  <Link
                    key={log.id}
                    to={`/logs/${log.id}`}
                    className="surface-card group block p-4 transition-all hover:border-indigo-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 active:scale-[0.995] dark:hover:border-indigo-500/50"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                            {log.correlative ? `#${String(log.correlative).padStart(4, '0')}` : 'LOCAL'}
                          </span>
                          <ServiceTypeBadge type={log.serviceType} />
                          <LogStatusBadge syncStatus={log.syncStatus} logStatus={log.status} />
                        </div>

                        <h2 className="mt-2 truncate text-base font-bold text-slate-900 transition-colors group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                          {log.clientName}
                        </h2>

                        {eqParts.length > 0 && (
                          <p className="mt-0.5 truncate text-xs font-medium text-slate-600 dark:text-slate-300">
                            {eqParts.join(' · ')}
                          </p>
                        )}

                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                          {log.findings}
                        </p>

                        {log.syncStatus === 'ERROR' && log.syncError && (
                          <p className="mt-2 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                            {log.syncError}
                          </p>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                          <span>{formatShortDate(log.startedAt)}</span>
                          {log.technicianName && <span>· {log.technicianName}</span>}
                          {totalChecklist > 0 && (
                            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                              · <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                              {checkedCount}/{totalChecklist}
                            </span>
                          )}
                          {log.signedByName && (
                            <span className="truncate text-emerald-600 dark:text-emerald-400">
                              · Firmó: {log.signedByName}
                            </span>
                          )}
                        </div>
                      </div>

                      <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-500 dark:text-slate-600" />
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            /* MODO AGENDA / LÍNEA DE TIEMPO */
            <div className="space-y-5">
              {timelineGroups.map((group) => (
                <div key={group.dateKey} className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-slate-200/80 px-2.5 py-1 text-xs font-bold capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {group.label}
                    </span>
                    <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                      {group.items.length} visita{group.items.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="relative space-y-3 pl-5 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-slate-200 dark:before:bg-slate-800">
                    {group.items.map((log) => (
                      <div key={log.id} className="relative">
                        <span
                          aria-hidden="true"
                          className={`absolute -left-5 top-4 h-3.5 w-3.5 rounded-full border-2 border-slate-50 dark:border-slate-950 ${
                            log.syncStatus === 'ERROR'
                              ? 'bg-rose-500'
                              : log.syncStatus !== 'SYNCED'
                                ? 'bg-amber-500'
                                : log.status === 'SIGNED' || log.status === 'CLOSED'
                                  ? 'bg-emerald-500'
                                  : 'bg-indigo-500'
                          }`}
                        />

                        <Link
                          to={`/logs/${log.id}`}
                          className="surface-card group flex items-center justify-between gap-3 p-3.5 transition-all hover:border-indigo-300 dark:hover:border-indigo-500/50"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                                {formatTimeOnly(log.startedAt)}
                              </span>
                              <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                                {log.correlative
                                  ? `#${String(log.correlative).padStart(4, '0')}`
                                  : 'LOCAL'}
                              </span>
                              <ServiceTypeBadge type={log.serviceType} />
                              <LogStatusBadge syncStatus={log.syncStatus} logStatus={log.status} />
                            </div>

                            <p className="mt-1.5 truncate text-sm font-bold text-slate-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                              {log.clientName}
                            </p>
                            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                              {log.findings}
                            </p>
                          </div>

                          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-500" />
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Columna lateral: Estado y actividad de técnicos (solo visible para ADMIN) */}
        {isAdmin && (
        <aside className="space-y-3 xl:col-span-4">
          <div className="surface-card p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Actividad de Técnicos
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Fuente: sesión actual y registros locales/sincronizados
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {technicians.length}
              </span>
            </div>

            <div className="mt-3.5 space-y-2.5">
              {technicians.map((tech) => {
                const isSelected =
                  technicianFilter?.toLowerCase() === tech.name.toLowerCase();
                return (
                  <button
                    key={tech.name}
                    type="button"
                    onClick={() =>
                      setTechnicianFilter(isSelected ? null : tech.name)
                    }
                    className={`w-full rounded-xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-500/15'
                        : 'border-slate-200/80 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-600/10 text-xs font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                        {getInitials(tech.name)}
                        {tech.isCurrentUser && (
                          <span
                            title={isOnline ? 'Sesión activa en línea' : 'Sesión activa offline'}
                            className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-slate-950 ${
                              isOnline ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {tech.name}
                          </p>
                          {tech.isCurrentUser && (
                            <span className="shrink-0 rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white dark:bg-indigo-500">
                              Tú
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {tech.isCurrentUser
                            ? isOnline
                              ? 'Sesión activa · Online'
                              : 'Sesión activa · Offline'
                            : 'Con registros en bitácora'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-lg bg-white/80 p-2 text-center dark:bg-slate-900/80">
                      <div>
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {tech.totalLogs}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">Visitas</p>
                      </div>
                      <div>
                        <p className="text-xs font-extrabold text-amber-600 dark:text-amber-400">
                          {tech.pendingLogs}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">Locales</p>
                      </div>
                      <div>
                        <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                          {tech.signedLogs}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">Firmadas</p>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3 w-3" />
                        Última actividad:
                      </span>
                      <span>
                        {tech.lastActivityAt ? formatShortDate(tech.lastActivityAt) : 'Sin registros'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
        )}
      </div>
    </div>
  );
}
