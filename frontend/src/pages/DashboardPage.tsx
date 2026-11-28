import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  PenTool,
  Plus,
  RefreshCw,
  Search,
  Wrench,
} from 'lucide-react';
import { db, type LocalServiceLog } from '../db/indexedDb';
import { useSync } from '../context/SyncContext';
import { SERVICE_TYPE_LABELS } from '../types';

type FilterTab = 'ALL' | 'PENDING' | 'SYNCED' | 'SIGNED';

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

function SyncPill({ log }: { log: LocalServiceLog }) {
  if (log.syncStatus === 'SYNCING') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 ring-1 ring-blue-200">
        <RefreshCw className="h-3 w-3 animate-spin" />
        Subiendo
      </span>
    );
  }
  if (log.syncStatus === 'PENDING') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">
        <Clock className="h-3 w-3" />
        Pendiente
      </span>
    );
  }
  if (log.syncStatus === 'ERROR') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700 ring-1 ring-red-200">
        <AlertTriangle className="h-3 w-3" />
        Error sync
      </span>
    );
  }
  if (log.status === 'SIGNED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
        <PenTool className="h-3 w-3" />
        Firmada
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200">
      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
      Sincronizada
    </span>
  );
}

export function DashboardPage() {
  const { isOnline, isSyncing, pendingCount, errorCount, lastSyncMessage, syncNow } = useSync();
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [search, setSearch] = useState('');

  const logs = useLiveQuery(
    () => db.serviceLogs.orderBy('startedAt').reverse().toArray(),
    [],
    []
  );

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (filter === 'PENDING' && log.syncStatus === 'SYNCED') return false;
      if (filter === 'SYNCED' && log.syncStatus !== 'SYNCED') return false;
      if (filter === 'SIGNED' && log.status !== 'SIGNED') return false;

      if (!q) return true;
      const haystack = [
        log.clientName,
        log.findings,
        log.workDone,
        log.correlative ? `#${log.correlative}` : '',
        log.equipmentInfo?.brand,
        log.equipmentInfo?.model,
        log.equipmentInfo?.serial,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [logs, filter, search]);

  const filterOptions: { id: FilterTab; label: string; count?: number }[] = [
    { id: 'ALL', label: 'Todas', count: logs.length },
    { id: 'PENDING', label: 'Pendientes', count: pendingCount },
    {
      id: 'SYNCED',
      label: 'Sincronizadas',
      count: logs.filter((l) => l.syncStatus === 'SYNCED').length,
    },
    {
      id: 'SIGNED',
      label: 'Firmadas',
      count: logs.filter((l) => l.status === 'SIGNED').length,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Encabezado y resumen */}
      <div className="flex items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Bitácoras</h1>
          <p className="text-xs text-slate-500">
            {lastSyncMessage || 'Historial local y sincronizado'}
          </p>
        </div>
        <Link
          to="/new"
          className="hidden items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 sm:inline-flex"
        >
          <Plus className="h-4 w-4" />
          Nueva Bitácora
        </Link>
      </div>

      {/* Aviso de pendientes / errores */}
      {pendingCount > 0 && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs font-medium ring-1 ${
            errorCount > 0
              ? 'bg-red-50 text-red-800 ring-red-200'
              : 'bg-amber-50 text-amber-900 ring-amber-200'
          }`}
        >
          <span>
            {errorCount > 0
              ? `${errorCount} bitácora(s) con error de sincronización.`
              : `${pendingCount} bitácora(s) guardadas localmente esperando red.`}
          </span>
          {isOnline && (
            <button
              type="button"
              onClick={() => void syncNow()}
              disabled={isSyncing}
              className="shrink-0 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {isSyncing ? 'Subiendo...' : 'Subir ahora'}
            </button>
          )}
        </div>
      )}

      {/* Buscador */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar cliente, folio, equipo o hallazgo..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        />
      </div>

      {/* Filtros por estado */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {filterOptions.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                active
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.count ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Lista de bitácoras */}
      {filteredLogs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <FileText className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-800">
            {logs.length === 0 ? 'Aún no hay bitácoras registradas' : 'Sin resultados'}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {logs.length === 0
              ? 'Crea tu primera bitácora en campo, incluso sin conexión a internet.'
              : 'Prueba cambiando el filtro o el término de búsqueda.'}
          </p>
          {logs.length === 0 && (
            <Link
              to="/new"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Crear bitácora
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredLogs.map((log) => (
            <Link
              key={log.id}
              to={`/logs/${log.id}`}
              className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-300 hover:shadow active:scale-[0.995]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-blue-700">
                      {log.correlative ? `Folio #${log.correlative}` : 'Local (sin folio)'}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      <Wrench className="h-3 w-3 text-slate-500" />
                      {SERVICE_TYPE_LABELS[log.serviceType]}
                    </span>
                    <SyncPill log={log} />
                  </div>

                  <h2 className="mt-1.5 truncate text-base font-bold text-slate-900">
                    {log.clientName}
                  </h2>

                  {(log.equipmentInfo?.brand || log.equipmentInfo?.model) && (
                    <p className="mt-0.5 truncate text-xs font-medium text-slate-600">
                      {[log.equipmentInfo.brand, log.equipmentInfo.model, log.equipmentInfo.serial]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}

                  <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">{log.findings}</p>

                  {log.syncStatus === 'ERROR' && log.syncError && (
                    <p className="mt-1.5 text-xs font-semibold text-red-600">{log.syncError}</p>
                  )}

                  <p className="mt-2 text-[11px] font-medium text-slate-400">
                    {formatShortDate(log.startedAt)}
                    {log.signedByName ? ` · Firmó: ${log.signedByName}` : ''}
                  </p>
                </div>

                <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-slate-400" />
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Botón flotante para uso con una sola mano en móvil */}
      <Link
        to="/new"
        className="fixed bottom-5 right-4 z-20 inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/40 transition hover:bg-blue-700 active:scale-95 sm:hidden"
      >
        <Plus className="h-5 w-5" />
        <span>Nueva Bitácora</span>
      </Link>
    </div>
  );
}
