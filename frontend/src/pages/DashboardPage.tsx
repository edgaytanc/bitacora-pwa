import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  CloudOff,
  FileText,
  List,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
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
  const activeAssignmentsCount =
    useLiveQuery(async () => {
      const items = await db.serviceAssignments
        .where('status')
        .anyOf(['PENDING', 'IN_PROGRESS'])
        .toArray();
      if (isAdmin || !user) return items.length;
      return items.filter((a) => a.technicianId === user.id).length;
    }, [isAdmin, user?.id], 0) ?? 0;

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
        const logTech = (
          (log.technicianName || '').trim() ||
          currentUserName ||
          'Sin asignar'
        ).toLowerCase();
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
    <div className="space-y-5">
      {/* Encabezado operativo */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="max-w-none text-2xl font-medium text-ink">
            {isAdmin ? 'Tablero de Supervisión' : 'Mi Operación en Campo'}
          </h1>
          <p className="mt-1 text-xs text-muted">
            {lastSyncMessage ? (
              lastSyncMessage
            ) : lastSyncedAt ? (
              <>
                Última sincronización:{' '}
                <span className="measured text-ink-2">{formatShortDate(lastSyncedAt)}</span>
              </>
            ) : isAdmin ? (
              'Bitácoras de toda tu organización sincronizadas en tiempo real'
            ) : (
              'Tus visitas técnicas registradas en local y sincronizadas'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/assignments" className="btn-secondary hidden sm:inline-flex">
            <CalendarCheck2 className="h-4 w-4 text-cool" />
            <span>{isAdmin ? 'Asignaciones' : 'Mis Asignaciones'}</span>
            {activeAssignmentsCount > 0 && (
              <span className="measured rounded border border-cool/30 bg-cool-soft px-1.5 py-0.5 text-xs font-medium text-cool">
                {activeAssignmentsCount}
              </span>
            )}
          </Link>
          {isAdmin && (
            <>
              <Link to="/users" className="btn-secondary hidden sm:inline-flex">
                <Users className="h-4 w-4 text-muted" />
                <span>Usuarios</span>
              </Link>
              <Link to="/clients" className="btn-secondary hidden sm:inline-flex">
                <Building2 className="h-4 w-4 text-muted" />
                <span>Clientes</span>
              </Link>
              <Link to="/reports" className="btn-secondary hidden sm:inline-flex">
                <BarChart3 className="h-4 w-4 text-cool" />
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

      {/* Acceso rápido a asignaciones activas del técnico (disponible offline) */}
      {!isAdmin && activeAssignmentsCount > 0 && (
        <Link
          to="/assignments"
          className="flex items-center justify-between gap-3 rounded-card border border-cool/30 bg-cool-soft px-4 py-3 text-xs text-ink transition-colors duration-micro hover:border-cool"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <CalendarCheck2 className="h-4 w-4 shrink-0 text-cool" />
            <span>
              Tienes{' '}
              <span className="measured font-medium text-cool">{activeAssignmentsCount}</span>{' '}
              servicio{activeAssignmentsCount === 1 ? '' : 's'} asignado
              {activeAssignmentsCount === 1 ? '' : 's'} por atender. Consulta qué atender y dónde.
            </span>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 font-medium text-cool">
            Ver agenda
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </Link>
      )}

      {/* Aviso prioritario de cola local / errores */}
      {pendingCount > 0 && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-3 text-xs ${
            errorCount > 0
              ? 'border-bad/30 bg-bad-soft text-bad'
              : 'border-accent/30 bg-accent-soft text-accent'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            {errorCount > 0 ? (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            ) : !isOnline ? (
              <CloudOff className="h-4 w-4 shrink-0" />
            ) : (
              <Clock className="h-4 w-4 shrink-0" />
            )}
            <span className="font-medium">
              {errorCount > 0 ? (
                <>
                  <span className="measured">{errorCount}</span> bitácora(s) presentaron error al
                  sincronizar. Revisa o reintenta.
                </>
              ) : isOnline ? (
                <>
                  <span className="measured">{pendingCount}</span> bitácora(s) en cola local listas
                  para subir.
                </>
              ) : (
                <>
                  <span className="measured">{pendingCount}</span> bitácora(s) resguardadas en local
                  esperando conexión.
                </>
              )}
            </span>
          </div>
          {isOnline && (
            <button
              type="button"
              onClick={() => void syncNow()}
              disabled={isSyncing}
              className="btn-secondary min-h-[34px] px-3 py-1.5 text-xs"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-cool ${isSyncing ? 'animate-spin motion-reduce:animate-none' : ''}`}
              />
              <span>{isSyncing ? 'Sincronizando…' : 'Sincronizar ahora'}</span>
            </button>
          )}
        </div>
      )}

      {/* Banda tabular de KPIs */}
      <section aria-label="Indicadores clave" className="panels grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0 p-4">
          <p className="text-xs text-muted">Total bitácoras</p>
          <p className="measured mt-1.5 text-2xl font-medium text-ink">
            {isLoading ? '—' : kpis.total}
          </p>
          <p className="mt-1 text-xs text-muted">
            <span className="measured text-ink-2">{kpis.synced}</span> sincronizada
            {kpis.synced === 1 ? '' : 's'}
          </p>
        </div>

        <div className="min-w-0 p-4">
          <p className="text-xs text-muted">Pendientes local</p>
          <p
            className={`measured mt-1.5 text-2xl font-medium ${
              errorCount > 0 ? 'text-bad' : pendingCount > 0 ? 'text-accent' : 'text-ok'
            }`}
          >
            {pendingCount}
          </p>
          <p className="mt-1 text-xs text-muted">
            {errorCount > 0 ? (
              <>
                <span className="measured text-bad">{errorCount}</span> con error de envío
              </>
            ) : pendingCount > 0 ? (
              'En cola IndexedDB'
            ) : (
              'Cola limpia'
            )}
          </p>
        </div>

        <div className="min-w-0 p-4">
          <p className="text-xs text-muted">Firmadas / Cerradas</p>
          <p className="measured mt-1.5 text-2xl font-medium text-ink">
            {isLoading ? '—' : kpis.signedOrClosed}
          </p>
          <p className="mt-1 text-xs text-muted">
            <span className="measured text-ok">{kpis.signedRate}%</span> con conformidad
          </p>
        </div>

        <div className="min-w-0 p-4">
          <p className="text-xs text-muted">Tasa de sincronización</p>
          <p className="measured mt-1.5 text-2xl font-medium text-cool">
            {isLoading ? '—' : `${kpis.syncRate}%`}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-3">
              <div
                className="h-full rounded-full bg-cool"
                style={{ width: `${kpis.syncRate}%` }}
              />
            </div>
            <span className="shrink-0 text-xs text-muted">
              Chk <span className="measured text-ink-2">{kpis.checklistCompletion}%</span>
            </span>
          </div>
        </div>
      </section>

      {/* Layout principal en escritorio: Registro de bitácoras (2/3 para ADMIN, 100% para TECHNICIAN) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Columna principal: Buscador, filtros y registro de bitácoras */}
        <section className={`min-w-0 space-y-4 ${isAdmin ? 'xl:col-span-8' : 'xl:col-span-12'}`}>
          {/* Barra de herramientas: búsqueda + selector Lista / Agenda */}
          <div className="surface-card space-y-3 p-3.5 sm:p-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar cliente, folio #, serie, activo o hallazgo…"
                  className="field-input py-2 pl-9 pr-9"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted transition-colors duration-micro hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Alternador Lista vs Agenda/Línea de tiempo */}
              <div
                role="group"
                aria-label="Modo de visualización"
                className="inline-flex shrink-0 self-start rounded-pill border border-rule bg-paper-3 p-0.5 sm:self-auto"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-pressed={viewMode === 'list'}
                  className={`inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-xs font-medium transition-colors duration-micro ${
                    viewMode === 'list'
                      ? 'border-rule-2 bg-paper-2 text-ink'
                      : 'border-transparent text-muted hover:text-ink'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  <span>Lista</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('timeline')}
                  aria-pressed={viewMode === 'timeline'}
                  className={`inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-xs font-medium transition-colors duration-micro ${
                    viewMode === 'timeline'
                      ? 'border-rule-2 bg-paper-2 text-ink'
                      : 'border-transparent text-muted hover:text-ink'
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  <span>Agenda</span>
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
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro ${
                        active
                          ? 'border-accent bg-accent text-accent-ink'
                          : 'border-rule bg-paper-3 text-ink-2 hover:border-rule-2 hover:text-ink'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`measured rounded px-1.5 py-0.5 text-xs ${
                          active
                            ? 'bg-paper/15 text-accent-ink'
                            : 'bg-paper-2 text-muted'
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
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs text-muted">
                  <SlidersHorizontal className="h-3 w-3" />
                  Servicio:
                </span>
                <button
                  type="button"
                  onClick={() => setServiceTypeFilter('ALL')}
                  aria-pressed={serviceTypeFilter === 'ALL'}
                  className={`rounded-pill border px-2.5 py-1 text-xs font-medium transition-colors duration-micro ${
                    serviceTypeFilter === 'ALL'
                      ? 'border-rule-2 bg-paper-3 text-ink'
                      : 'border-transparent text-muted hover:bg-paper-3 hover:text-ink'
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
                      aria-pressed={active}
                      className={`rounded-pill border px-2.5 py-1 text-xs font-medium transition-colors duration-micro ${
                        active
                          ? 'border-rule-2 bg-paper-3 text-ink'
                          : 'border-transparent text-muted hover:bg-paper-3 hover:text-ink'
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
                  className="inline-flex items-center gap-1.5 rounded-pill border border-accent/30 bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent transition-colors duration-micro hover:border-accent"
                >
                  <span>Técnico: {technicianFilter}</span>
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Filtros avanzados de supervisión para ADMIN: Cliente y Rango de Fechas */}
            {isAdmin && (
              <div className="grid grid-cols-1 gap-2.5 border-t border-rule pt-2.5 sm:grid-cols-3">
                <div className="min-w-0">
                  <label
                    htmlFor="dash-client-filter"
                    className="mb-1 block text-xs font-medium text-muted"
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

                <div className="min-w-0">
                  <label
                    htmlFor="dash-date-from"
                    className="mb-1 block text-xs font-medium text-muted"
                  >
                    Desde
                  </label>
                  <input
                    id="dash-date-from"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="field-input measured py-1.5 text-xs"
                  />
                </div>

                <div className="min-w-0">
                  <label
                    htmlFor="dash-date-to"
                    className="mb-1 block text-xs font-medium text-muted"
                  >
                    Hasta
                  </label>
                  <input
                    id="dash-date-to"
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="field-input measured py-1.5 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Esqueleto de carga inicial */}
          {isLoading ? (
            <div
              className="surface-card divide-y divide-rule overflow-hidden"
              aria-busy="true"
              aria-label="Cargando bitácoras"
            >
              {[1, 2, 3].map((n) => (
                <div key={n} className="animate-pulse p-4 motion-reduce:animate-none">
                  <div className="flex items-center gap-2">
                    <div className="h-4 w-16 rounded bg-paper-3" />
                    <div className="h-4 w-24 rounded bg-paper-3" />
                  </div>
                  <div className="mt-2.5 h-4 w-2/3 rounded bg-paper-3" />
                  <div className="mt-2 h-3.5 w-1/2 rounded bg-paper-3" />
                </div>
              ))}
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="surface-card border-dashed px-6 py-12 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill bg-paper-3 text-muted">
                <FileText className="h-5 w-5" />
              </div>
              <h2 className="mx-auto mt-3 max-w-none text-base font-medium tracking-normal text-ink">
                {allLogs.length === 0
                  ? 'Aún no hay bitácoras registradas'
                  : 'Sin coincidencias para los filtros actuales'}
              </h2>
              <p className="mx-auto mt-1 max-w-sm text-xs text-muted">
                {allLogs.length === 0
                  ? 'Registra tu primera visita técnica en campo. Funciona incluso sin conexión a internet.'
                  : 'Ajusta el término de búsqueda o limpia los filtros activos.'}
              </p>
              <div className="mt-5 flex justify-center gap-2">
                {allLogs.length === 0 ? (
                  <Link to="/new" className="btn-primary">
                    <Plus className="h-4 w-4" />
                    <span>Crear primera bitácora</span>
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
            /* MODO LISTA ESTRUCTURADA (REGISTRO LEDGER) */
            <div className="surface-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-rule bg-paper-3/60 px-4 py-2 text-xs text-muted">
                <span className="font-medium text-ink-2">Registro de bitácoras</span>
                <span>
                  <span className="measured text-ink-2">{filteredLogs.length}</span> resultado
                  {filteredLogs.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="divide-y divide-rule">
                {filteredLogs.map((log) => {
                  const eqParts = [
                    log.equipmentInfo?.brand,
                    log.equipmentInfo?.model,
                    log.equipmentInfo?.serial,
                    log.equipmentInfo?.asset_tag ? `Activo: ${log.equipmentInfo.asset_tag}` : null,
                  ].filter((part): part is string => Boolean(part));
                  const checkedCount = (log.checklist || []).filter((c) => c.checked).length;
                  const totalChecklist = (log.checklist || []).length;

                  return (
                    <Link
                      key={log.id}
                      to={`/logs/${log.id}`}
                      className="group block px-4 py-3.5 transition-colors duration-micro hover:bg-paper-3/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="measured text-xs font-medium text-accent">
                              {log.correlative
                                ? `#${String(log.correlative).padStart(4, '0')}`
                                : 'LOCAL'}
                            </span>
                            <ServiceTypeBadge type={log.serviceType} />
                            <LogStatusBadge syncStatus={log.syncStatus} logStatus={log.status} />
                          </div>

                          <h2 className="mt-1.5 max-w-none truncate text-sm font-medium tracking-normal text-ink transition-colors duration-micro group-hover:text-accent">
                            {log.clientName}
                          </h2>

                          {eqParts.length > 0 && (
                            <div className="mt-1 flex flex-wrap items-center gap-y-0.5 text-xs text-ink-2">
                              {eqParts.map((part, idx) => (
                                <span
                                  key={`${part}-${idx}`}
                                  className={idx > 0 ? 'ml-2 border-l border-rule pl-2' : ''}
                                >
                                  {part}
                                </span>
                              ))}
                            </div>
                          )}

                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">
                            {log.findings}
                          </p>

                          {log.syncStatus === 'ERROR' && log.syncError && (
                            <p className="mt-2 rounded-pill border border-bad/30 bg-bad-soft px-2.5 py-1.5 text-xs font-medium text-bad">
                              {log.syncError}
                            </p>
                          )}

                          <div className="mt-2.5 flex flex-wrap items-center gap-y-1 text-xs text-muted">
                            <span className="measured">{formatShortDate(log.startedAt)}</span>
                            {log.technicianName && (
                              <span className="ml-2.5 border-l border-rule pl-2.5 text-ink-2">
                                {log.technicianName}
                              </span>
                            )}
                            {totalChecklist > 0 && (
                              <span className="ml-2.5 inline-flex items-center gap-1 border-l border-rule pl-2.5 text-ink-2">
                                <CheckCircle2 className="h-3 w-3 text-ok" />
                                <span className="measured">
                                  {checkedCount}/{totalChecklist}
                                </span>
                              </span>
                            )}
                            {log.signedByName && (
                              <span className="ml-2.5 truncate border-l border-rule pl-2.5 text-ok">
                                Firmó: {log.signedByName}
                              </span>
                            )}
                          </div>
                        </div>

                        <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted transition-colors duration-micro group-hover:text-accent" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : (
            /* MODO AGENDA / LÍNEA DE TIEMPO */
            <div className="space-y-5">
              {timelineGroups.map((group) => (
                <div key={group.dateKey} className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-pill border border-rule bg-paper-3 px-2.5 py-1 text-xs font-medium capitalize text-ink">
                      {group.label}
                    </span>
                    <span className="text-xs text-muted">
                      <span className="measured text-ink-2">{group.items.length}</span> visita
                      {group.items.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="relative space-y-2.5 pl-5 before:absolute before:bottom-2 before:left-[6px] before:top-2 before:w-px before:bg-rule-2">
                    {group.items.map((log) => (
                      <div key={log.id} className="relative">
                        <span
                          aria-hidden="true"
                          className={`absolute -left-5 top-4 h-3 w-3 rounded-full border-2 border-paper ${
                            log.syncStatus === 'ERROR'
                              ? 'bg-bad'
                              : log.syncStatus !== 'SYNCED'
                                ? 'bg-accent'
                                : log.status === 'SIGNED' || log.status === 'CLOSED'
                                  ? 'bg-ok'
                                  : 'bg-cool'
                          }`}
                        />

                        <Link
                          to={`/logs/${log.id}`}
                          className="surface-card group flex items-center justify-between gap-3 px-3.5 py-3 transition-colors duration-micro hover:border-rule-2 hover:bg-paper-3/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="measured text-xs text-muted">
                                {formatTimeOnly(log.startedAt)}
                              </span>
                              <span className="measured text-xs font-medium text-accent">
                                {log.correlative
                                  ? `#${String(log.correlative).padStart(4, '0')}`
                                  : 'LOCAL'}
                              </span>
                              <ServiceTypeBadge type={log.serviceType} />
                              <LogStatusBadge syncStatus={log.syncStatus} logStatus={log.status} />
                            </div>

                            <p className="mt-1.5 truncate text-sm font-medium text-ink transition-colors duration-micro group-hover:text-accent">
                              {log.clientName}
                            </p>
                            <p className="mt-0.5 line-clamp-1 text-xs text-muted">{log.findings}</p>
                          </div>

                          <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-colors duration-micro group-hover:text-accent" />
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
          <aside className="min-w-0 xl:col-span-4">
            <div className="surface-card overflow-hidden">
              <div className="flex items-start justify-between gap-2 border-b border-rule bg-paper-3/60 px-4 py-3">
                <div className="min-w-0">
                  <h2 className="flex max-w-none items-center gap-2 text-sm font-medium tracking-normal text-ink">
                    <Users className="h-4 w-4 shrink-0 text-accent" />
                    <span>Actividad de Técnicos</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Fuente: sesión actual y registros locales/sincronizados
                  </p>
                </div>
                <span className="measured shrink-0 rounded-pill border border-rule bg-paper-2 px-2 py-0.5 text-xs font-medium text-ink-2">
                  {technicians.length}
                </span>
              </div>

              <div className="divide-y divide-rule">
                {technicians.map((tech) => {
                  const isSelected =
                    technicianFilter?.toLowerCase() === tech.name.toLowerCase();
                  return (
                    <div
                      key={tech.name}
                      className={`px-4 py-3.5 transition-colors duration-micro ${
                        isSelected ? 'bg-accent-soft/50' : 'bg-paper-2'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-pill border border-accent/30 bg-accent-soft text-xs font-medium text-accent">
                            {getInitials(tech.name)}
                            {tech.isCurrentUser && (
                              <span
                                title={
                                  isOnline ? 'Sesión activa en línea' : 'Sesión activa offline'
                                }
                                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-paper-2 ${
                                  isOnline ? 'bg-ok' : 'bg-accent'
                                }`}
                              />
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-xs font-medium text-ink">{tech.name}</p>
                              {tech.isCurrentUser && (
                                <span className="shrink-0 rounded border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent">
                                  Tú
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-muted">
                              {tech.isCurrentUser
                                ? isOnline
                                  ? 'Sesión activa (en línea)'
                                  : 'Sesión activa (sin conexión)'
                                : 'Con registros en bitácora'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setTechnicianFilter(isSelected ? null : tech.name) }
                          aria-pressed={isSelected}
                          aria-label={
                            isSelected
                              ? `Quitar filtro de ${tech.name}`
                              : `Filtrar por ${tech.name}`
                          }
                          className={`shrink-0 whitespace-nowrap rounded-pill border px-2.5 py-1 text-xs font-medium transition-colors duration-micro ${
                            isSelected
                              ? 'border-accent bg-accent text-accent-ink'
                              : 'border-rule-2 bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
                          }`}
                        >
                          {isSelected ? 'Activo' : 'Filtrar'}
                        </button>
                      </div>

                      <div className="panels mt-2.5 grid-cols-3 text-center">
                        <div className="py-1.5">
                          <p className="measured text-xs font-medium text-ink">{tech.totalLogs}</p>
                          <p className="text-xs text-muted">Visitas</p>
                        </div>
                        <div className="py-1.5">
                          <p className="measured text-xs font-medium text-accent">
                            {tech.pendingLogs}
                          </p>
                          <p className="text-xs text-muted">Locales</p>
                        </div>
                        <div className="py-1.5">
                          <p className="measured text-xs font-medium text-ok">{tech.signedLogs}</p>
                          <p className="text-xs text-muted">Firmadas</p>
                        </div>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
                        <span>Última actividad</span>
                        <span className="measured text-ink-2">
                          {tech.lastActivityAt
                            ? formatShortDate(tech.lastActivityAt)
                            : 'Sin registros'}
                        </span>
                      </div>
                    </div>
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
