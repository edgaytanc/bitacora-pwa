import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Building2,
  CheckCircle2,
  CloudOff,
  Edit3,
  Mail,
  MapPin,
  Phone,
  Plus,
  Power,
  RefreshCw,
  Search,
  User,
  X,
} from 'lucide-react';
import { db, upsertLocalClient, type LocalClient } from '../db/indexedDb';
import { useSync } from '../context/SyncContext';
import { extractApiError, updateClient } from '../services/api';
import { ClientFormModal } from '../components/ClientFormModal';

type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

export function ClientsPage() {
  const { isOnline, refreshClients } = useSync();

  const clients = useLiveQuery(() => db.clients.orderBy('name').toArray(), [], undefined);
  const isLoading = clients === undefined;
  const allClients = clients ?? [];

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<LocalClient | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!isOnline) return;
    setRefreshing(true);
    refreshClients()
      .catch(() => {
        // Conservar caché local de IndexedDB si falla red
      })
      .finally(() => setRefreshing(false));
  }, [isOnline, refreshClients]);

  const counts = useMemo(() => {
    const active = allClients.filter((c) => c.isActive !== false).length;
    const inactive = allClients.length - active;
    return { total: allClients.length, active, inactive };
  }, [allClients]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allClients.filter((c) => {
      const isAct = c.isActive !== false;
      if (statusFilter === 'ACTIVE' && !isAct) return false;
      if (statusFilter === 'INACTIVE' && isAct) return false;

      if (!q) return true;
      const haystack = [c.name, c.contactName, c.contactEmail, c.phone, c.address]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allClients, search, statusFilter]);

  const handleRefresh = async () => {
    if (!isOnline) return;
    setRefreshing(true);
    setFeedback(null);
    try {
      await refreshClients();
      setFeedback({ type: 'ok', text: 'Catálogo de clientes actualizado y cacheado offline.' });
    } catch (err) {
      setFeedback({ type: 'err', text: extractApiError(err, 'No se pudo actualizar clientes.') });
    } finally {
      setRefreshing(false);
    }
  };

  const handleToggleActive = async (client: LocalClient) => {
    if (!isOnline) {
      setFeedback({
        type: 'err',
        text: 'Se requiere conexión a internet para activar o desactivar clientes.',
      });
      return;
    }
    setTogglingId(client.id);
    setFeedback(null);
    const nextActive = !(client.isActive !== false);
    try {
      const updated = await updateClient(client.id, { is_active: nextActive });
      await upsertLocalClient(updated);
      setFeedback({
        type: 'ok',
        text: nextActive
          ? `Cliente "${updated.name}" activado correctamente.`
          : `Cliente "${updated.name}" desactivado. Ya no aparecerá para nuevas bitácoras.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudo actualizar el estado del cliente.'),
      });
    } finally {
      setTogglingId(null);
    }
  };

  const openCreateModal = () => {
    setEditingClient(null);
    setModalOpen(true);
  };

  const openEditModal = (client: LocalClient) => {
    setEditingClient(client);
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Gestión de Clientes
            </h1>
            <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 ring-1 ring-indigo-500/20 dark:text-indigo-300">
              ADMIN
            </span>
          </div>
          <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Administra el directorio de clientes de tu organización. Los cambios se sincronizan en
            IndexedDB para uso offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={!isOnline || refreshing}
            className="btn-secondary"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            disabled={!isOnline}
            title={!isOnline ? 'Requiere conexión a internet para crear clientes' : 'Crear cliente'}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo Cliente</span>
          </button>
        </div>
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2.5 rounded-2xl bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-900 ring-1 ring-amber-500/30 dark:text-amber-200">
          <CloudOff className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            Modo sin conexión: puedes consultar y buscar clientes desde caché local. Conéctate para
            crear, editar o cambiar el estado de clientes.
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

      {/* KPIs rápidos */}
      <section className="grid grid-cols-3 gap-3">
        <div className="surface-card p-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total clientes</p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-white">
            {isLoading ? '—' : counts.total}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Activos</p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
            {isLoading ? '—' : counts.active}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Inactivos</p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-500 dark:text-slate-400">
            {isLoading ? '—' : counts.inactive}
          </p>
        </div>
      </section>

      {/* Buscador y filtros */}
      <div className="surface-card space-y-3 p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, contacto, correo, teléfono o dirección..."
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

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'ALL', label: 'Todos', count: counts.total },
              { id: 'ACTIVE', label: 'Activos', count: counts.active },
              { id: 'INACTIVE', label: 'Inactivos', count: counts.inactive },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm dark:bg-indigo-500'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 text-[10px] font-bold ${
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

      {/* Lista de clientes */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="surface-card animate-pulse space-y-3 p-4">
              <div className="h-5 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 w-2/3 rounded bg-slate-100 dark:bg-slate-800/70" />
              <div className="h-3.5 w-3/4 rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
          ))}
        </div>
      ) : filteredClients.length === 0 ? (
        <div className="surface-card border-dashed px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
            <Building2 className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
            {allClients.length === 0
              ? 'No hay clientes registrados'
              : 'Sin resultados para los filtros actuales'}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {allClients.length === 0
              ? 'Crea tu primer cliente para que los técnicos puedan registrar bitácoras en campo.'
              : 'Prueba con otro término de búsqueda o cambia el filtro de estado.'}
          </p>
          {allClients.length === 0 && isOnline && (
            <div className="mt-4">
              <button type="button" onClick={openCreateModal} className="btn-primary">
                <Plus className="h-4 w-4" />
                Crear primer cliente
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filteredClients.map((client) => {
            const isAct = client.isActive !== false;
            const isBusy = togglingId === client.id;
            return (
              <article
                key={client.id}
                className={`surface-card flex flex-col justify-between gap-4 p-4 transition-all ${
                  !isAct ? 'opacity-75' : ''
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {client.name}
                    </h2>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        isAct
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {isAct && <CheckCircle2 className="h-3 w-3" />}
                      {isAct ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>

                  <dl className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {client.contactName && (
                      <div className="flex items-center gap-2">
                        <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{client.contactName}</span>
                      </div>
                    )}
                    {client.contactEmail && (
                      <div className="flex items-center gap-2">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{client.contactEmail}</span>
                      </div>
                    )}
                    {client.phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{client.phone}</span>
                      </div>
                    )}
                    {client.address && (
                      <div className="flex items-start gap-2">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="line-clamp-2">{client.address}</span>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => openEditModal(client)}
                    disabled={!isOnline || isBusy}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Editar
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleActive(client)}
                    disabled={!isOnline || isBusy}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                      isAct
                        ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                        : 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {isBusy ? 'Actualizando...' : isAct ? 'Desactivar' : 'Activar'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ClientFormModal
        open={modalOpen}
        initialClient={editingClient}
        onClose={() => setModalOpen(false)}
        onSaved={(saved, wasEdit) => {
          setFeedback({
            type: 'ok',
            text: wasEdit
              ? `Cliente "${saved.name}" actualizado correctamente.`
              : `Cliente "${saved.name}" creado y sincronizado en caché offline.`,
          });
        }}
      />
    </div>
  );
}
