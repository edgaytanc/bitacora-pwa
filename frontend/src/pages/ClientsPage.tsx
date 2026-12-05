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
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-medium tracking-[-0.03em] text-ink">
              Gestión de Clientes
            </h1>
            <span className="inline-flex items-center rounded-pill border border-rule bg-paper-2 px-2 py-0.5 text-xs font-medium text-muted">
              Admin
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            Administra el directorio de clientes de tu organización. Los cambios se sincronizan en
            IndexedDB para uso offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={!isOnline || refreshing}
            className="btn-secondary whitespace-nowrap"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            disabled={!isOnline}
            title={!isOnline ? 'Requiere conexión a internet para crear clientes' : 'Crear cliente'}
            className="btn-primary whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo Cliente</span>
          </button>
        </div>
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2.5 rounded-card border border-accent bg-accent-soft px-4 py-3 text-xs font-medium text-ink">
          <CloudOff className="h-4 w-4 shrink-0 text-accent" />
          <span>
            Modo sin conexión: puedes consultar y buscar clientes desde caché local. Conéctate para
            crear, editar o cambiar el estado de clientes.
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
            className="rounded-pill p-1 transition-colors duration-micro hover:bg-paper-3"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Resumen compacto */}
      <section className="panels grid-cols-3">
        <div className="p-4">
          <p className="text-xs text-muted">Total clientes</p>
          <p className="measured mt-1 text-2xl font-medium text-ink">
            {isLoading ? '—' : counts.total}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted">Activos</p>
          <p className="measured mt-1 text-2xl font-medium text-ok">
            {isLoading ? '—' : counts.active}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted">Inactivos</p>
          <p className="measured mt-1 text-2xl font-medium text-muted">
            {isLoading ? '—' : counts.inactive}
          </p>
        </div>
      </section>

      {/* Buscador y filtros */}
      <div className="surface-card flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, contacto, correo, teléfono o dirección…"
            className="field-input pl-9 pr-9"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-pill p-1 text-muted transition-colors duration-micro hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro ${
                  active
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-rule bg-paper-3 text-ink-2 hover:border-rule-2 hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span className="measured text-xs opacity-80">{tab.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Directorio de clientes */}
      {isLoading ? (
        <div className="surface-card divide-y divide-rule overflow-hidden">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="animate-pulse space-y-2.5 px-4 py-3.5">
              <div className="h-4 w-1/3 rounded-pill bg-paper-3" />
              <div className="h-3 w-1/2 rounded-pill bg-paper-3" />
            </div>
          ))}
        </div>
      ) : filteredClients.length === 0 ? (
        <div className="surface-card border-dashed px-6 py-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill bg-paper-3 text-muted">
            <Building2 className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-base font-medium text-ink">
            {allClients.length === 0
              ? 'No hay clientes registrados'
              : 'Sin resultados para los filtros actuales'}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {allClients.length === 0
              ? 'Crea tu primer cliente para que los técnicos puedan registrar bitácoras en campo.'
              : 'Prueba con otro término de búsqueda o cambia el filtro de estado.'}
          </p>
          {allClients.length === 0 && isOnline && (
            <div className="mt-4">
              <button
                type="button"
                onClick={openCreateModal}
                className="btn-primary whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                <span>Crear primer cliente</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="surface-card overflow-hidden">
          {/* Tabla de escritorio */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-rule bg-paper-3 text-xs font-medium text-muted">
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Cliente
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Contacto
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Teléfono
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Dirección
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Estado
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {filteredClients.map((client) => {
                  const isAct = client.isActive !== false;
                  const isBusy = togglingId === client.id;
                  return (
                    <tr
                      key={client.id}
                      className={`transition-colors duration-micro hover:bg-paper-3 ${
                        !isAct ? 'opacity-70' : ''
                      }`}
                    >
                      <td className="px-4 py-3 align-middle">
                        <span className="font-medium text-ink">{client.name}</span>
                      </td>

                      <td className="px-4 py-3 align-middle">
                        {client.contactName || client.contactEmail ? (
                          <div className="space-y-0.5">
                            {client.contactName && (
                              <p className="text-xs font-medium text-ink-2">{client.contactName}</p>
                            )}
                            {client.contactEmail && (
                              <p className="text-xs text-muted">{client.contactEmail}</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted">Sin dato</span>
                        )}
                      </td>

                      <td className="px-4 py-3 align-middle">
                        {client.phone ? (
                          <span className="measured text-xs text-ink-2">{client.phone}</span>
                        ) : (
                          <span className="text-xs text-muted">Sin dato</span>
                        )}
                      </td>

                      <td className="max-w-xs px-4 py-3 align-middle">
                        {client.address ? (
                          <span className="line-clamp-2 text-xs text-ink-2">{client.address}</span>
                        ) : (
                          <span className="text-xs text-muted">Sin dato</span>
                        )}
                      </td>

                      <td className="px-4 py-3 align-middle">
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border px-2 py-0.5 text-xs font-medium ${
                            isAct
                              ? 'border-ok bg-ok-soft text-ok'
                              : 'border-rule bg-paper-3 text-muted'
                          }`}
                        >
                          {isAct && <CheckCircle2 className="h-3 w-3" />}
                          {isAct ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>

                      <td className="px-4 py-3 text-right align-middle">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(client)}
                            disabled={!isOnline || isBusy}
                            className="btn-secondary min-h-[32px] whitespace-nowrap px-2.5 py-1 text-xs"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Editar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleToggleActive(client)}
                            disabled={!isOnline || isBusy}
                            className={`inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-2.5 py-1 text-xs font-medium transition-colors duration-micro disabled:cursor-not-allowed disabled:opacity-50 ${
                              isAct
                                ? 'border-accent bg-accent-soft text-accent hover:bg-paper-3'
                                : 'border-ok bg-ok-soft text-ok hover:bg-paper-3'
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>
                              {isBusy ? 'Actualizando…' : isAct ? 'Desactivar' : 'Activar'}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Filas apiladas en móvil */}
          <div className="divide-y divide-rule md:hidden">
            {filteredClients.map((client) => {
              const isAct = client.isActive !== false;
              const isBusy = togglingId === client.id;
              return (
                <article
                  key={client.id}
                  className={`space-y-3 p-4 ${!isAct ? 'opacity-70' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-medium text-ink">{client.name}</h2>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border px-2 py-0.5 text-xs font-medium ${
                        isAct
                          ? 'border-ok bg-ok-soft text-ok'
                          : 'border-rule bg-paper-3 text-muted'
                      }`}
                    >
                      {isAct && <CheckCircle2 className="h-3 w-3" />}
                      {isAct ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>

                  {(client.contactName ||
                    client.contactEmail ||
                    client.phone ||
                    client.address) && (
                    <dl className="space-y-1.5 text-xs text-ink-2">
                      {client.contactName && (
                        <div className="flex items-center gap-2">
                          <User className="h-3.5 w-3.5 shrink-0 text-muted" />
                          <span className="truncate">{client.contactName}</span>
                        </div>
                      )}
                      {client.contactEmail && (
                        <div className="flex items-center gap-2">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-muted" />
                          <span className="truncate">{client.contactEmail}</span>
                        </div>
                      )}
                      {client.phone && (
                        <div className="flex items-center gap-2">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-muted" />
                          <span className="measured truncate">{client.phone}</span>
                        </div>
                      )}
                      {client.address && (
                        <div className="flex items-start gap-2">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                          <span className="line-clamp-2">{client.address}</span>
                        </div>
                      )}
                    </dl>
                  )}

                  <div className="flex items-center justify-end gap-2 border-t border-rule pt-3">
                    <button
                      type="button"
                      onClick={() => openEditModal(client)}
                      disabled={!isOnline || isBusy}
                      className="btn-secondary min-h-[36px] whitespace-nowrap px-3 py-1.5 text-xs"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleActive(client)}
                      disabled={!isOnline || isBusy}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro disabled:cursor-not-allowed disabled:opacity-50 ${
                        isAct
                          ? 'border-accent bg-accent-soft text-accent hover:bg-paper-3'
                          : 'border-ok bg-ok-soft text-ok hover:bg-paper-3'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{isBusy ? 'Actualizando…' : isAct ? 'Desactivar' : 'Activar'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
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
