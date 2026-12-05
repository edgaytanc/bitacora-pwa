import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Building2,
  CalendarClock,
  ClipboardCheck,
  Clock,
  CloudOff,
  Cpu,
  Edit3,
  FileText,
  Loader2,
  MapPin,
  Phone,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  User as UserIcon,
  X,
  XCircle,
} from 'lucide-react';
import {
  db,
  upsertLocalAssignment,
  type LocalServiceAssignment,
} from '../db/indexedDb';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import {
  createAssignment,
  extractApiError,
  fetchOrganizationUsers,
  updateAssignment,
} from '../services/api';
import {
  SERVICE_TYPE_LABELS,
  type AssignmentStatus,
  type EquipmentInfo,
  type OrganizationUser,
  type ServiceType,
} from '../types';
import { AssignmentStatusBadge, ServiceTypeBadge } from '../components/StatusBadges';

type FilterTab = 'ACTIVE' | 'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

function formatScheduled(iso: string | null | undefined): string {
  if (!iso) return 'Sin fecha programada';
  try {
    return new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function toDateTimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AssignmentsPage() {
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const { isOnline, refreshAssignments, refreshClients, syncNow } = useSync();

  const rawAssignments = useLiveQuery(
    () => db.serviceAssignments.orderBy('updatedAt').reverse().toArray(),
    [],
    undefined
  );
  const clients = useLiveQuery(() => db.clients.orderBy('name').toArray(), [], []);

  const isLoading = rawAssignments === undefined;
  const allAssignments = useMemo(() => {
    const list = rawAssignments ?? [];
    if (isAdmin || !user) return list;
    return list.filter((a) => a.technicianId === user.id);
  }, [rawAssignments, isAdmin, user]);

  const [orgUsers, setOrgUsers] = useState<OrganizationUser[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterTab>(isAdmin ? 'ALL' : 'ACTIVE');
  const [techFilter, setTechFilter] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modal crear / editar asignación (ADMIN)
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LocalServiceAssignment | null>(null);
  const [formClientId, setFormClientId] = useState('');
  const [formTechId, setFormTechId] = useState('');
  const [formServiceType, setFormServiceType] = useState<ServiceType>('CORRECTIVE');
  const [formTitle, setFormTitle] = useState('');
  const [formSummary, setFormSummary] = useState('');
  const [formLocationNotes, setFormLocationNotes] = useState('');
  const [formScheduledFor, setFormScheduledFor] = useState('');
  const [formEqBrand, setFormEqBrand] = useState('');
  const [formEqModel, setFormEqModel] = useState('');
  const [formEqSerial, setFormEqSerial] = useState('');
  const [formEqLocation, setFormEqLocation] = useState('');
  const [formStatus, setFormStatus] = useState<AssignmentStatus>('PENDING');
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOnline) return;
    setRefreshing(true);
    const tasks: Promise<unknown>[] = [refreshAssignments()];
    if (isAdmin) {
      tasks.push(
        refreshClients(),
        fetchOrganizationUsers()
          .then((list) => setOrgUsers(list))
          .catch(() => {
            // Ignorar si falla
          })
      );
    }
    Promise.allSettled(tasks).finally(() => setRefreshing(false));
  }, [isOnline, isAdmin, refreshAssignments, refreshClients]);

  const activeClients = useMemo(
    () => clients.filter((c) => c.isActive !== false),
    [clients]
  );

  const activeTechnicians = useMemo(() => {
    return orgUsers
      .filter((u) => u.is_active)
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'TECHNICIAN' ? -1 : 1;
        return a.full_name.localeCompare(b.full_name);
      });
  }, [orgUsers]);

  const counts = useMemo(() => {
    const pending = allAssignments.filter((a) => a.status === 'PENDING').length;
    const inProgress = allAssignments.filter((a) => a.status === 'IN_PROGRESS').length;
    const completed = allAssignments.filter((a) => a.status === 'COMPLETED').length;
    const cancelled = allAssignments.filter((a) => a.status === 'CANCELLED').length;
    return {
      total: allAssignments.length,
      active: pending + inProgress,
      pending,
      inProgress,
      completed,
      cancelled,
    };
  }, [allAssignments]);

  const filteredAssignments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allAssignments
      .filter((a) => {
        if (statusFilter === 'ACTIVE' && a.status !== 'PENDING' && a.status !== 'IN_PROGRESS') {
          return false;
        }
        if (
          statusFilter !== 'ALL' &&
          statusFilter !== 'ACTIVE' &&
          a.status !== statusFilter
        ) {
          return false;
        }
        if (isAdmin && techFilter && a.technicianId !== techFilter) return false;
        if (isAdmin && clientFilter && a.clientId !== clientFilter) return false;

        if (!q) return true;
        const haystack = [
          a.title,
          a.summary,
          a.locationNotes,
          a.clientName,
          a.clientAddress,
          a.technicianName,
          a.equipmentInfo?.brand,
          a.equipmentInfo?.model,
          a.equipmentInfo?.serial,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        // Priorizar activas (IN_PROGRESS -> PENDING -> COMPLETED -> CANCELLED) y luego fecha programada
        const order: Record<AssignmentStatus, number> = {
          IN_PROGRESS: 0,
          PENDING: 1,
          COMPLETED: 2,
          CANCELLED: 3,
        };
        if (order[a.status] !== order[b.status]) {
          return order[a.status] - order[b.status];
        }
        const aTime = a.scheduledFor || a.createdAt;
        const bTime = b.scheduledFor || b.createdAt;
        return aTime.localeCompare(bTime);
      });
  }, [allAssignments, statusFilter, isAdmin, techFilter, clientFilter, search]);

  const handleRefresh = async () => {
    if (!isOnline) return;
    setRefreshing(true);
    setFeedback(null);
    try {
      await refreshAssignments();
      if (isAdmin) {
        const list = await fetchOrganizationUsers();
        setOrgUsers(list);
      }
      setFeedback({ type: 'ok', text: 'Asignaciones actualizadas y cacheadas offline.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudieron actualizar las asignaciones.'),
      });
    } finally {
      setRefreshing(false);
    }
  };

  const openCreateModal = () => {
    setEditing(null);
    setFormClientId(activeClients[0]?.id || '');
    setFormTechId(activeTechnicians[0]?.id || '');
    setFormServiceType('CORRECTIVE');
    setFormTitle('');
    setFormSummary('');
    setFormLocationNotes('');
    setFormScheduledFor('');
    setFormEqBrand('');
    setFormEqModel('');
    setFormEqSerial('');
    setFormEqLocation('');
    setFormStatus('PENDING');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: LocalServiceAssignment) => {
    setEditing(item);
    setFormClientId(item.clientId);
    setFormTechId(item.technicianId);
    setFormServiceType(item.serviceType);
    setFormTitle(item.title);
    setFormSummary(item.summary || '');
    setFormLocationNotes(item.locationNotes || '');
    setFormScheduledFor(toDateTimeLocalValue(item.scheduledFor));
    setFormEqBrand(item.equipmentInfo?.brand || '');
    setFormEqModel(item.equipmentInfo?.model || '');
    setFormEqSerial(item.equipmentInfo?.serial || '');
    setFormEqLocation(item.equipmentInfo?.location || '');
    setFormStatus(item.status);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formClientId) {
      setFormError('Selecciona un cliente.');
      return;
    }
    if (!formTechId) {
      setFormError('Selecciona un técnico.');
      return;
    }
    if (!formTitle.trim()) {
      setFormError('Describe brevemente qué servicio debe atender el técnico.');
      return;
    }

    const equipmentInfo: EquipmentInfo = {};
    if (formEqBrand.trim()) equipmentInfo.brand = formEqBrand.trim();
    if (formEqModel.trim()) equipmentInfo.model = formEqModel.trim();
    if (formEqSerial.trim()) equipmentInfo.serial = formEqSerial.trim();
    if (formEqLocation.trim()) equipmentInfo.location = formEqLocation.trim();

    const scheduledIso = formScheduledFor ? new Date(formScheduledFor).toISOString() : null;

    setSavingForm(true);
    try {
      const payload = {
        client: formClientId,
        technician: formTechId,
        service_type: formServiceType,
        title: formTitle.trim(),
        summary: formSummary.trim(),
        location_notes: formLocationNotes.trim(),
        scheduled_for: scheduledIso,
        equipment_info: equipmentInfo,
        ...(editing ? { status: formStatus } : {}),
      };

      const saved = editing
        ? await updateAssignment(editing.id, payload)
        : await createAssignment(payload);

      await upsertLocalAssignment(saved);
      setFeedback({
        type: 'ok',
        text: editing
          ? `Asignación "${saved.title}" actualizada correctamente.`
          : `Servicio "${saved.title}" asignado a ${saved.technician_name}.`,
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(extractApiError(err, 'No se pudo guardar la asignación.'));
    } finally {
      setSavingForm(false);
    }
  };

  const handleUpdateStatusOfflineFirst = async (
    item: LocalServiceAssignment,
    nextStatus: AssignmentStatus
  ) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      const now = new Date().toISOString();
      await db.serviceAssignments.update(item.id, {
        status: nextStatus,
        pendingStatus: nextStatus,
        syncStatus: 'PENDING',
        syncError: null,
        updatedAt: now,
      });

      if (navigator.onLine) {
        await syncNow();
        setFeedback({ type: 'ok', text: 'Estado de asignación actualizado.' });
      } else {
        setFeedback({
          type: 'ok',
          text: 'Estado actualizado en local. Se sincronizará automáticamente al reconectar.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudo actualizar el estado.'),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleStartServiceLog = async (item: LocalServiceAssignment) => {
    // Si estaba PENDING, marcarla IN_PROGRESS offline-first antes de abrir el formulario de bitácora
    if (item.status === 'PENDING') {
      const now = new Date().toISOString();
      await db.serviceAssignments.update(item.id, {
        status: 'IN_PROGRESS',
        pendingStatus: 'IN_PROGRESS',
        syncStatus: 'PENDING',
        syncError: null,
        updatedAt: now,
      });
      if (navigator.onLine) {
        void syncNow();
      }
    }
    navigate(`/new?assignment=${item.id}`, { state: { assignment: item } });
  };

  const handleCancelAssignment = async (item: LocalServiceAssignment) => {
    if (!isOnline || !isAdmin) return;
    setBusyId(item.id);
    setFeedback(null);
    try {
      const updated = await updateAssignment(item.id, { status: 'CANCELLED' });
      await upsertLocalAssignment(updated);
      setFeedback({ type: 'ok', text: `Asignación "${updated.title}" cancelada.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: extractApiError(err, 'No se pudo cancelar la asignación.'),
      });
    } finally {
      setBusyId(null);
    }
  };

  const filterTabs: { id: FilterTab; label: string; count: number }[] = isAdmin
    ? [
        { id: 'ALL', label: 'Todas', count: counts.total },
        { id: 'PENDING', label: 'Pendientes', count: counts.pending },
        { id: 'IN_PROGRESS', label: 'En progreso', count: counts.inProgress },
        { id: 'COMPLETED', label: 'Completadas', count: counts.completed },
        { id: 'CANCELLED', label: 'Canceladas', count: counts.cancelled },
      ]
    : [
        { id: 'ACTIVE', label: 'Por atender', count: counts.active },
        { id: 'PENDING', label: 'Pendientes', count: counts.pending },
        { id: 'IN_PROGRESS', label: 'En progreso', count: counts.inProgress },
        { id: 'COMPLETED', label: 'Completadas', count: counts.completed },
        { id: 'ALL', label: 'Todas', count: counts.total },
      ];

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-medium tracking-[-0.03em] text-ink">
              {isAdmin ? 'Asignación de Servicios' : 'Mis Asignaciones'}
            </h1>
            {isAdmin && (
              <span className="inline-flex items-center rounded-pill border border-accent bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                Admin
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted">
            {isAdmin
              ? 'Asigna servicios de clientes a técnicos con ubicación y fecha programada.'
              : 'Agenda de servicios asignados a ti. Disponible offline en caché local.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={!isOnline || refreshing}
            className="btn-secondary"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
            />
            <span>Actualizar</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              disabled={!isOnline}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              <span>Asignar Servicio</span>
            </button>
          )}
        </div>
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2.5 rounded-card border border-accent bg-accent-soft px-4 py-3 text-xs font-medium text-ink">
          <CloudOff className="h-4 w-4 shrink-0 text-accent" />
          <span>
            {isAdmin
              ? 'Modo sin conexión: puedes consultar las asignaciones cacheadas. Conéctate para crear o reasignar servicios.'
              : 'Modo sin conexión: puedes consultar qué atender, dónde ir e iniciar tu bitácora sin señal.'}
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
            className="rounded-pill p-1 text-current transition-colors duration-micro hover:bg-paper-3"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPIs */}
      <section className="panels grid-cols-2 sm:grid-cols-4">
        <div className="p-4">
          <p className="text-xs font-medium text-muted">Pendientes</p>
          <p className="measured mt-1.5 text-2xl font-medium text-accent">
            {isLoading ? '—' : counts.pending}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-muted">En progreso</p>
          <p className="measured mt-1.5 text-2xl font-medium text-cool">
            {isLoading ? '—' : counts.inProgress}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-muted">Completadas</p>
          <p className="measured mt-1.5 text-2xl font-medium text-ok">
            {isLoading ? '—' : counts.completed}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs font-medium text-muted">Total</p>
          <p className="measured mt-1.5 text-2xl font-medium text-ink">
            {isLoading ? '—' : counts.total}
          </p>
        </div>
      </section>

      {/* Buscador y filtros */}
      <div className="surface-card space-y-3 p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por servicio, cliente, ubicación o técnico…"
            className="field-input pl-10 pr-9"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-pill p-1 text-muted transition-colors duration-micro hover:bg-paper-2 hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-pill border px-3 py-1.5 text-xs font-medium transition-colors duration-micro ${
                  active
                    ? 'border-accent bg-accent text-accent-ink'
                    : 'border-rule bg-paper-3 text-ink-2 hover:border-rule-2 hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`measured text-[11px] ${
                    active ? 'text-accent-ink opacity-85' : 'text-muted'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {isAdmin && (
          <div className="grid grid-cols-1 gap-3 border-t border-rule pt-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="assign-filter-tech"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Técnico
              </label>
              <select
                id="assign-filter-tech"
                value={techFilter}
                onChange={(e) => setTechFilter(e.target.value)}
                className="field-input text-xs"
              >
                <option value="">Todos los técnicos</option>
                {orgUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} (@{u.username})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="assign-filter-client"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Cliente
              </label>
              <select
                id="assign-filter-client"
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                className="field-input text-xs"
              >
                <option value="">Todos los clientes</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Cola / agenda de despacho */}
      {isLoading ? (
        <div className="panels grid-cols-1">
          {[1, 2, 3].map((n) => (
            <div key={n} className="animate-pulse space-y-3 p-5 motion-reduce:animate-none">
              <div className="h-4 w-32 rounded-pill bg-paper-3" />
              <div className="h-5 w-2/3 rounded-pill bg-paper-3" />
              <div className="h-3.5 w-1/2 rounded-pill bg-paper-3" />
            </div>
          ))}
        </div>
      ) : filteredAssignments.length === 0 ? (
        <div className="surface-card border-dashed px-6 py-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill bg-paper-3 text-muted">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-base font-medium text-ink">
            {allAssignments.length === 0
              ? isAdmin
                ? 'Aún no hay servicios asignados'
                : 'No tienes servicios asignados por el momento'
              : 'Sin asignaciones para los filtros actuales'}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {isAdmin
              ? 'Crea una asignación indicando cliente, técnico, qué atender y dónde.'
              : 'Cuando un administrador te asigne un servicio, aparecerá aquí incluso offline.'}
          </p>
          {isAdmin && isOnline && allAssignments.length === 0 && (
            <div className="mt-4">
              <button type="button" onClick={openCreateModal} className="btn-primary">
                <Plus className="h-4 w-4" />
                <span>Asignar primer servicio</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <section className="surface-card overflow-hidden">
          <div className="hidden items-center justify-between border-b border-rule bg-paper-3 px-5 py-2.5 text-xs font-medium text-muted lg:flex">
            <span>Agenda de servicio y detalles de despacho</span>
            <span>Acciones</span>
          </div>

          <div className="divide-y divide-rule">
            {filteredAssignments.map((item) => {
              const isBusy = busyId === item.id;
              const eqModelLabel = [item.equipmentInfo?.brand, item.equipmentInfo?.model]
                .filter(Boolean)
                .join(' ');
              const hasEquipment = Boolean(eqModelLabel || item.equipmentInfo?.serial);
              const canStartLog =
                item.status !== 'CANCELLED' &&
                (isAdmin || item.technicianId === user?.id);

              return (
                <article
                  key={item.id}
                  className={`bg-paper-2 p-4 transition-colors duration-micro hover:bg-paper sm:p-5 ${
                    item.status === 'CANCELLED' ? 'opacity-65' : ''
                  }`}
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-3">
                      {/* Badges y fecha programada */}
                      <div className="flex flex-wrap items-center gap-2">
                        <ServiceTypeBadge type={item.serviceType} />
                        <AssignmentStatusBadge status={item.status} />
                        {item.syncStatus !== 'SYNCED' && (
                          <span className="inline-flex items-center gap-1 rounded-pill border border-accent bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                            <Clock className="h-3 w-3 shrink-0" />
                            <span>Sync pendiente</span>
                          </span>
                        )}
                      </div>

                      {/* Qué atender */}
                      <div>
                        <h2 className="text-base font-medium text-ink">
                          {item.title}
                        </h2>
                        {item.summary && (
                          <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink-2">
                            {item.summary}
                          </p>
                        )}
                      </div>

                      {/* Cliente, Técnico, Dónde atender, Fecha */}
                      <div className="grid grid-cols-1 gap-x-5 gap-y-2.5 rounded-pill border border-rule bg-paper-3 px-3.5 py-3 text-xs sm:grid-cols-2">
                        <div className="flex items-start gap-2">
                          <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                          <div className="min-w-0">
                            <p className="font-medium text-ink">
                              {item.clientName}
                            </p>
                            {(item.clientContactName || item.clientPhone) && (
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted">
                                {item.clientContactName && <span>{item.clientContactName}</span>}
                                {item.clientPhone && (
                                  <span className="measured inline-flex items-center gap-1 text-ink-2">
                                    <Phone className="h-2.5 w-2.5 text-muted" />
                                    {item.clientPhone}
                                  </span>
                                )}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-start gap-2">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                          <div className="min-w-0">
                            <p className="font-medium text-ink">
                              {item.locationNotes || item.clientAddress || 'Sin dirección registrada'}
                            </p>
                            {item.locationNotes && item.clientAddress && (
                              <p className="mt-0.5 text-[11px] text-muted">
                                {item.clientAddress}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-ink-2">
                          <CalendarClock className="h-3.5 w-3.5 shrink-0 text-cool" />
                          <span className="measured">{formatScheduled(item.scheduledFor)}</span>
                        </div>

                        <div className="flex items-center gap-2 text-muted">
                          <UserIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
                          <span>
                            Técnico:{' '}
                            <span className="font-medium text-ink">{item.technicianName}</span>
                          </span>
                        </div>

                        {hasEquipment && (
                          <div className="flex flex-wrap items-center gap-2 border-t border-rule pt-2 text-ink-2 sm:col-span-2">
                            <Cpu className="h-3.5 w-3.5 shrink-0 text-muted" />
                            <span className="text-muted">Equipo:</span>
                            {eqModelLabel && <span className="font-medium text-ink">{eqModelLabel}</span>}
                            {item.equipmentInfo?.serial && (
                              <span className="measured rounded border border-rule bg-paper-2 px-1.5 py-0.5 text-[11px] text-ink-2">
                                {item.equipmentInfo.serial}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Acciones */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2 lg:w-44 lg:flex-col lg:items-stretch">
                      {canStartLog && item.status !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={() => void handleStartServiceLog(item)}
                          disabled={isBusy}
                          className="btn-primary text-xs"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Iniciar Bitácora</span>
                        </button>
                      )}

                      {!isAdmin && item.status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => void handleUpdateStatusOfflineFirst(item, 'IN_PROGRESS')}
                          disabled={isBusy}
                          className="btn-secondary text-xs"
                        >
                          <Clock className="h-3.5 w-3.5" />
                          <span>Marcar en progreso</span>
                        </button>
                      )}

                      {item.latestServiceLogId && (
                        <Link
                          to={`/logs/${item.latestServiceLogId}`}
                          className="btn-secondary text-xs"
                        >
                          <FileText className="h-3.5 w-3.5 text-ok" />
                          <span>Ver Bitácora</span>
                        </Link>
                      )}

                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            disabled={!isOnline || isBusy}
                            className="btn-secondary text-xs"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Editar / Reasignar</span>
                          </button>

                          {item.status !== 'CANCELLED' && item.status !== 'COMPLETED' && (
                            <button
                              type="button"
                              onClick={() => void handleCancelAssignment(item)}
                              disabled={!isOnline || isBusy}
                              className="btn-danger text-xs"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Cancelar</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Modal Crear / Editar Asignación (ADMIN) */}
      {modalOpen && isAdmin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="assign-modal-title"
          onClick={() => {
            if (!savingForm) setModalOpen(false);
          }}
          style={{ backgroundColor: 'color-mix(in oklch, var(--color-paper-3) 82%, transparent)' }}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="my-auto w-full max-w-xl overflow-hidden rounded-card border border-rule-2 bg-paper-2"
          >
            <div className="flex items-center justify-between border-b border-rule px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-accent bg-accent-soft text-accent">
                  <ClipboardCheck className="h-4 w-4" />
                </span>
                <div>
                  <h2
                    id="assign-modal-title"
                    className="text-base font-medium text-ink"
                  >
                    {editing ? 'Editar / Reasignar Servicio' : 'Asignar Servicio a Técnico'}
                  </h2>
                  <p className="text-xs text-muted">
                    El técnico verá qué atender y dónde incluso sin conexión
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={savingForm}
                aria-label="Cerrar"
                className="rounded-pill p-1.5 text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmitForm(e)}
              className="max-h-[78vh] space-y-4 overflow-y-auto p-5"
            >
              {formError && (
                <div
                  role="alert"
                  className="rounded-pill border border-bad bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="assign-client"
                    className="mb-1.5 block text-xs font-medium text-ink-2"
                  >
                    Cliente <span className="text-bad">*</span>
                  </label>
                  <select
                    id="assign-client"
                    value={formClientId}
                    onChange={(e) => setFormClientId(e.target.value)}
                    required
                    className="field-input"
                  >
                    <option value="">Seleccionar cliente…</option>
                    {activeClients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="assign-tech"
                    className="mb-1.5 block text-xs font-medium text-ink-2"
                  >
                    Técnico asignado <span className="text-bad">*</span>
                  </label>
                  <select
                    id="assign-tech"
                    value={formTechId}
                    onChange={(e) => setFormTechId(e.target.value)}
                    required
                    className="field-input"
                  >
                    <option value="">Seleccionar técnico…</option>
                    {activeTechnicians.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.role === 'ADMIN' ? 'Admin' : 'Técnico'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="assign-type"
                    className="mb-1.5 block text-xs font-medium text-ink-2"
                  >
                    Tipo de servicio
                  </label>
                  <select
                    id="assign-type"
                    value={formServiceType}
                    onChange={(e) => setFormServiceType(e.target.value as ServiceType)}
                    className="field-input"
                  >
                    {(['CORRECTIVE', 'PREVENTIVE', 'INSTALLATION', 'SURVEY'] as ServiceType[]).map(
                      (st) => (
                        <option key={st} value={st}>
                          {SERVICE_TYPE_LABELS[st]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="assign-scheduled"
                    className="mb-1.5 block text-xs font-medium text-ink-2"
                  >
                    Fecha y hora programada
                  </label>
                  <input
                    id="assign-scheduled"
                    type="datetime-local"
                    value={formScheduledFor}
                    onChange={(e) => setFormScheduledFor(e.target.value)}
                    className="field-input measured"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="assign-title"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Qué atender (Título del servicio) <span className="text-bad">*</span>
                </label>
                <input
                  id="assign-title"
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ej. Mantenimiento preventivo de servidor y UPS"
                  required
                  className="field-input"
                />
              </div>

              <div>
                <label
                  htmlFor="assign-summary"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Descripción / Instrucciones para el técnico
                </label>
                <textarea
                  id="assign-summary"
                  rows={2}
                  value={formSummary}
                  onChange={(e) => setFormSummary(e.target.value)}
                  placeholder="Detalles del reporte, checklist sugerido, contacto en sitio…"
                  className="field-input resize-y"
                />
              </div>

              <div>
                <label
                  htmlFor="assign-location"
                  className="mb-1.5 block text-xs font-medium text-ink-2"
                >
                  Dónde atender (Sede, edificio, piso o referencia)
                </label>
                <input
                  id="assign-location"
                  type="text"
                  value={formLocationNotes}
                  onChange={(e) => setFormLocationNotes(e.target.value)}
                  placeholder="Ej. Edificio B, Piso 3, Site de comunicaciones (complementa dirección del cliente)"
                  className="field-input"
                />
              </div>

              {/* Equipo opcional */}
              <div className="space-y-2.5 rounded-pill border border-rule bg-paper-3 p-3.5">
                <p className="text-xs font-medium text-ink-2">
                  Información del equipo (opcional, prellena la bitácora)
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={formEqBrand}
                    onChange={(e) => setFormEqBrand(e.target.value)}
                    placeholder="Marca (ej. Dell)"
                    className="field-input text-xs"
                  />
                  <input
                    type="text"
                    value={formEqModel}
                    onChange={(e) => setFormEqModel(e.target.value)}
                    placeholder="Modelo (ej. PowerEdge R740)"
                    className="field-input text-xs"
                  />
                  <input
                    type="text"
                    value={formEqSerial}
                    onChange={(e) => setFormEqSerial(e.target.value)}
                    placeholder="Número de serie"
                    className="field-input measured text-xs"
                  />
                  <input
                    type="text"
                    value={formEqLocation}
                    onChange={(e) => setFormEqLocation(e.target.value)}
                    placeholder="Ubicación específica del equipo"
                    className="field-input text-xs"
                  />
                </div>
              </div>

              {editing && (
                <div>
                  <label
                    htmlFor="assign-status"
                    className="mb-1.5 block text-xs font-medium text-ink-2"
                  >
                    Estado de la asignación
                  </label>
                  <select
                    id="assign-status"
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as AssignmentStatus)}
                    className="field-input"
                  >
                    <option value="PENDING">Pendiente</option>
                    <option value="IN_PROGRESS">En progreso</option>
                    <option value="COMPLETED">Completada</option>
                    <option value="CANCELLED">Cancelada</option>
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-rule pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={savingForm}
                  className="btn-secondary"
                >
                  Cancelar
                </button>
                <button type="submit" disabled={savingForm} className="btn-primary">
                  {savingForm ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                      <span>Guardando…</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      <span>{editing ? 'Guardar cambios' : 'Crear asignación'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
