import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db,
  upsertLocalAssignment,
  type LocalServiceAssignment,
  type LocalServiceLogDraft,
} from '../db/indexedDb';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../context/SyncContext';
import {
  extractApiError,
  fetchOrganizationTechnicians,
  isAbortError,
  updateAssignment,
} from '../services/api';
import { markAssignmentInProgressOfflineFirst } from '../utils/assignmentStatus';
import type {
  AssignmentStatus,
  OrganizationUser,
  RemoteServiceAssignment,
  ServiceType,
} from '../types';
import {
  compareAssignmentsPriority,
  isActiveAssignmentStatus,
  isOverdueAssignment,
  isScheduledTodayLocal,
  matchesDateWindow,
  type DateWindowFilter,
} from '../utils/assignmentSchedule';

export type FilterTab = 'ACTIVE' | 'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type AssignmentsKpiKey = 'OVERDUE' | 'TODAY' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

export interface AssignmentFeedback {
  type: 'ok' | 'info' | 'err';
  text: string;
}

export interface TechFilterOption {
  id: string;
  label: string;
}

export interface FilterTabOption {
  id: FilterTab;
  label: string;
  count: number;
}

const ADMIN_VALID_TABS: FilterTab[] = ['ALL', 'PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
const TECH_VALID_TABS: FilterTab[] = ['ACTIVE', 'PENDING', 'IN_PROGRESS', 'COMPLETED', 'ALL'];

export function useAssignments() {
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const { isOnline, refreshAssignments, refreshClients, syncSingleAssignment } = useSync();

  const rawAssignments = useLiveQuery(
    () => db.serviceAssignments.orderBy('updatedAt').reverse().toArray(),
    [],
    undefined
  );
  const clients = useLiveQuery(() => db.clients.orderBy('name').toArray(), [], []);
  const rawDrafts = useLiveQuery(() => db.serviceLogDrafts.toArray(), [], []);

  const isLoading = rawAssignments === undefined;

  const allAssignments = useMemo(() => {
    const list = rawAssignments ?? [];
    if (isAdmin || !user) return list;
    return list.filter((a) => a.technicianId === user.id);
  }, [rawAssignments, isAdmin, user]);

  // Mapa de borradores locales indexados por assignmentId (A-03)
  const draftsByAssignmentId = useMemo(() => {
    const map = new Map<string, LocalServiceLogDraft>();
    for (const draft of rawDrafts) {
      if (draft.assignmentId) {
        map.set(draft.assignmentId, draft);
      } else if (draft.key.startsWith('assignment:')) {
        const extractedId = draft.key.slice('assignment:'.length);
        if (extractedId) {
          map.set(extractedId, draft);
        }
      }
    }
    return map;
  }, [rawDrafts]);

  // Reloj reactivo cada 60 s para mantener al día indicadores "Vencida" / "Hoy"
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowTick(Date.now());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);
  const now = useMemo(() => new Date(nowTick), [nowTick]);

  const [orgUsers, setOrgUsers] = useState<OrganizationUser[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const defaultStatusTab: FilterTab = isAdmin ? 'ALL' : 'ACTIVE';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterTab>(defaultStatusTab);
  const [dateWindowFilter, setDateWindowFilter] = useState<DateWindowFilter>('ALL');
  const [serviceTypeFilter, setServiceTypeFilter] = useState<ServiceType | ''>('');
  const [techFilter, setTechFilter] = useState('');
  const [clientFilter, setClientFilter] = useState('');

  const [feedback, setFeedback] = useState<AssignmentFeedback | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const busyIdRef = useRef<string | null>(null);

  // Modal crear / editar asignación (ADMIN)
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<LocalServiceAssignment | null>(null);

  // Modal confirmación de cancelación (ADMIN)
  const [cancelTarget, setCancelTarget] = useState<LocalServiceAssignment | null>(null);
  const [cancellingTarget, setCancellingTarget] = useState(false);
  const cancellingTargetRef = useRef(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const refreshControllerRef = useRef<AbortController | null>(null);
  const usersControllerRef = useRef<AbortController | null>(null);
  const cancelControllerRef = useRef<AbortController | null>(null);

  // Sincronizar statusFilter si cambia el rol y el tab actual no pertenece al rol activo (M-05)
  useEffect(() => {
    const validTabs = isAdmin ? ADMIN_VALID_TABS : TECH_VALID_TABS;
    if (!validTabs.includes(statusFilter)) {
      setStatusFilter(isAdmin ? 'ALL' : 'ACTIVE');
    }
  }, [isAdmin, statusFilter]);

  // Abortar cualquier petición en vuelo al desmontar
  useEffect(() => {
    return () => {
      refreshControllerRef.current?.abort();
      usersControllerRef.current?.abort();
      cancelControllerRef.current?.abort();
    };
  }, []);

  // Carga inicial con AbortController y captura explícita de errores (C-04)
  useEffect(() => {
    if (!isOnline) return;

    const controller = new AbortController();
    let active = true;
    setRefreshing(true);
    setLoadError(null);
    if (isAdmin) {
      setLoadingUsers(true);
      setUsersError(null);
    }

    const tasks: Promise<void>[] = [
      refreshAssignments(controller.signal)
        .then(() => {
          if (active && !controller.signal.aborted) {
            setLoadError(null);
          }
        })
        .catch((err) => {
          if (active && !controller.signal.aborted && !isAbortError(err)) {
            setLoadError(extractApiError(err, 'No se pudieron cargar las asignaciones.'));
          }
        }),
    ];

    if (isAdmin) {
      tasks.push(
        refreshClients({ signal: controller.signal }).catch(() => {
          // Mantener catálogo local si falla refresco secundario
        }),
        fetchOrganizationTechnicians(controller.signal)
          .then((list) => {
            if (active && !controller.signal.aborted) {
              setOrgUsers(list.filter((u) => u.role !== 'RECEPTION'));
              setUsersError(null);
            }
          })
          .catch((err) => {
            if (active && !controller.signal.aborted && !isAbortError(err)) {
              setUsersError(
                extractApiError(err, 'No se pudo cargar la lista de técnicos de la organización.')
              );
            }
          })
          .finally(() => {
            if (active && !controller.signal.aborted) {
              setLoadingUsers(false);
            }
          })
      );
    }

    void Promise.all(tasks).finally(() => {
      if (active && !controller.signal.aborted) {
        setRefreshing(false);
      }
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isOnline, isAdmin, refreshAssignments, refreshClients]);

  const activeClients = useMemo(
    () => clients.filter((c) => c.isActive !== false),
    [clients]
  );

  const activeTechnicians = useMemo(() => {
    return orgUsers
      .filter((u) => u.is_active && u.role !== 'RECEPTION')
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'TECHNICIAN' ? -1 : 1;
        return a.full_name.localeCompare(b.full_name);
      });
  }, [orgUsers]);

  // Opciones de respaldo para filtro de técnicos cuando orgUsers está vacío (offline o error, A-02)
  const techFilterOptions = useMemo<TechFilterOption[]>(() => {
    const assignableUsers = orgUsers.filter((u) => u.role !== 'RECEPTION');
    if (assignableUsers.length > 0) {
      return assignableUsers.map((u) => ({
        id: u.id,
        label: `${u.full_name} (@${u.username})`,
      }));
    }
    const fallbackMap = new Map<string, string>();
    for (const item of allAssignments) {
      if (item.technicianId && !fallbackMap.has(item.technicianId)) {
        fallbackMap.set(item.technicianId, item.technicianName || 'Técnico');
      }
    }
    return Array.from(fallbackMap.entries())
      .map(([id, name]) => ({ id, label: name }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [orgUsers, allAssignments]);

  const counts = useMemo(() => {
    let pending = 0;
    let inProgress = 0;
    let completed = 0;
    let cancelled = 0;
    let overdue = 0;
    let today = 0;

    const matchesStatusTab = (item: LocalServiceAssignment) => {
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'ACTIVE') return isActiveAssignmentStatus(item.status);
      return item.status === statusFilter;
    };

    for (const item of allAssignments) {
      if (item.status === 'PENDING') pending += 1;
      else if (item.status === 'IN_PROGRESS') inProgress += 1;
      else if (item.status === 'COMPLETED') completed += 1;
      else if (item.status === 'CANCELLED') cancelled += 1;

      if (matchesStatusTab(item)) {
        if (isOverdueAssignment(item, now)) {
          overdue += 1;
        }
        if (isScheduledTodayLocal(item, now)) {
          today += 1;
        }
      }
    }

    return {
      total: allAssignments.length,
      active: pending + inProgress,
      pending,
      inProgress,
      completed,
      cancelled,
      overdue,
      today,
    };
  }, [allAssignments, now, statusFilter]);

  const filterTabs = useMemo<FilterTabOption[]>(() => {
    if (isAdmin) {
      return [
        { id: 'ALL', label: 'Todas', count: counts.total },
        { id: 'PENDING', label: 'Pendientes', count: counts.pending },
        { id: 'IN_PROGRESS', label: 'En progreso', count: counts.inProgress },
        { id: 'COMPLETED', label: 'Completadas', count: counts.completed },
        { id: 'CANCELLED', label: 'Canceladas', count: counts.cancelled },
      ];
    }
    return [
      { id: 'ACTIVE', label: 'Por atender', count: counts.active },
      { id: 'PENDING', label: 'Pendientes', count: counts.pending },
      { id: 'IN_PROGRESS', label: 'En progreso', count: counts.inProgress },
      { id: 'COMPLETED', label: 'Completadas', count: counts.completed },
      { id: 'ALL', label: 'Todas', count: counts.total },
    ];
  }, [isAdmin, counts]);

  const filteredAssignments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allAssignments
      .filter((a) => {
        if (statusFilter === 'ACTIVE' && !isActiveAssignmentStatus(a.status)) {
          return false;
        }
        if (
          statusFilter !== 'ALL' &&
          statusFilter !== 'ACTIVE' &&
          a.status !== statusFilter
        ) {
          return false;
        }
        if (!matchesDateWindow(a, dateWindowFilter, now)) {
          return false;
        }
        if (serviceTypeFilter && a.serviceType !== serviceTypeFilter) {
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
          isAdmin ? a.technicianName : '',
          a.equipmentInfo?.brand,
          a.equipmentInfo?.model,
          a.equipmentInfo?.serial,
          a.equipmentInfo?.asset_tag,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => compareAssignmentsPriority(a, b, now));
  }, [
    allAssignments,
    statusFilter,
    dateWindowFilter,
    serviceTypeFilter,
    isAdmin,
    techFilter,
    clientFilter,
    search,
    now,
  ]);

  const hasActiveFilters = useMemo(() => {
    return (
      search.trim().length > 0 ||
      statusFilter !== defaultStatusTab ||
      dateWindowFilter !== 'ALL' ||
      serviceTypeFilter !== '' ||
      (isAdmin && techFilter !== '') ||
      (isAdmin && clientFilter !== '')
    );
  }, [
    search,
    statusFilter,
    defaultStatusTab,
    dateWindowFilter,
    serviceTypeFilter,
    isAdmin,
    techFilter,
    clientFilter,
  ]);

  const clearFilters = useCallback(() => {
    setSearch('');
    setStatusFilter(isAdmin ? 'ALL' : 'ACTIVE');
    setDateWindowFilter('ALL');
    setServiceTypeFilter('');
    setTechFilter('');
    setClientFilter('');
  }, [isAdmin]);

  const activeKpi = useMemo<AssignmentsKpiKey | null>(() => {
    if (dateWindowFilter === 'OVERDUE') return 'OVERDUE';
    if (dateWindowFilter === 'TODAY') return 'TODAY';
    if (dateWindowFilter === 'ALL') {
      if (statusFilter === 'PENDING') return 'PENDING';
      if (statusFilter === 'IN_PROGRESS') return 'IN_PROGRESS';
      if (statusFilter === 'COMPLETED') return 'COMPLETED';
    }
    return null;
  }, [dateWindowFilter, statusFilter]);

  const handleKpiClick = useCallback(
    (key: AssignmentsKpiKey) => {
      if (activeKpi === key) {
        setStatusFilter(isAdmin ? 'ALL' : 'ACTIVE');
        setDateWindowFilter('ALL');
        return;
      }

      if (key === 'OVERDUE') {
        setStatusFilter(isAdmin ? 'ALL' : 'ACTIVE');
        setDateWindowFilter('OVERDUE');
        return;
      }

      if (key === 'TODAY') {
        setStatusFilter(isAdmin ? 'ALL' : 'ACTIVE');
        setDateWindowFilter('TODAY');
        return;
      }

      setDateWindowFilter('ALL');
      setStatusFilter(key);
    },
    [activeKpi, isAdmin]
  );

  const handleRetryUsers = useCallback(async () => {
    if (!isOnline || !isAdmin) return;
    usersControllerRef.current?.abort();
    const controller = new AbortController();
    usersControllerRef.current = controller;

    setLoadingUsers(true);
    setUsersError(null);
    try {
      const list = await fetchOrganizationTechnicians(controller.signal);
      if (controller.signal.aborted) return;
      setOrgUsers(list.filter((u) => u.role !== 'RECEPTION'));
      setUsersError(null);
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return;
      setUsersError(
        extractApiError(err, 'No se pudo cargar la lista de técnicos de la organización.')
      );
    } finally {
      if (usersControllerRef.current === controller) {
        setLoadingUsers(false);
        usersControllerRef.current = null;
      }
    }
  }, [isOnline, isAdmin]);

  const handleRefresh = useCallback(async () => {
    if (!isOnline) return;
    refreshControllerRef.current?.abort();
    const controller = new AbortController();
    refreshControllerRef.current = controller;

    setRefreshing(true);
    setFeedback(null);
    setLoadError(null);
    if (isAdmin) {
      setLoadingUsers(true);
      setUsersError(null);
    }

    let assignFailed: string | null = null;
    let usersFailed: string | null = null;

    try {
      await refreshAssignments(controller.signal);
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return;
      assignFailed = extractApiError(err, 'No se pudieron actualizar las asignaciones.');
      setLoadError(assignFailed);
    }

    if (isAdmin && !controller.signal.aborted) {
      await Promise.all([
        refreshClients({ force: true, signal: controller.signal }).catch(() => {
          // Mantener caché de clientes si falla actualización secundaria
        }),
        fetchOrganizationTechnicians(controller.signal)
          .then((list) => {
            if (!controller.signal.aborted) {
              setOrgUsers(list.filter((u) => u.role !== 'RECEPTION'));
              setUsersError(null);
            }
          })
          .catch((err) => {
            if (!controller.signal.aborted && !isAbortError(err)) {
              usersFailed = extractApiError(
                err,
                'No se pudo actualizar la lista de técnicos.'
              );
              setUsersError(usersFailed);
            }
          })
          .finally(() => {
            if (!controller.signal.aborted) {
              setLoadingUsers(false);
            }
          }),
      ]);
    }

    if (controller.signal.aborted) return;

    if (assignFailed) {
      setFeedback({ type: 'err', text: assignFailed });
    } else if (usersFailed) {
      setFeedback({
        type: 'info',
        text: `Asignaciones actualizadas, pero falló la carga de técnicos: ${usersFailed}`,
      });
    } else {
      setFeedback({ type: 'ok', text: 'Asignaciones actualizadas y cacheadas offline.' });
    }

    if (refreshControllerRef.current === controller) {
      setRefreshing(false);
      refreshControllerRef.current = null;
    }
  }, [isOnline, isAdmin, refreshAssignments, refreshClients]);

  const openCreateModal = useCallback(() => {
    setEditingAssignment(null);
    setFormModalOpen(true);
  }, []);

  const openEditModal = useCallback((item: LocalServiceAssignment) => {
    setEditingAssignment(item);
    setFormModalOpen(true);
  }, []);

  const closeFormModal = useCallback(() => {
    setFormModalOpen(false);
  }, []);

  const handleAssignmentSaved = useCallback(
    (saved: RemoteServiceAssignment, wasEditing: boolean) => {
      setFeedback({
        type: 'ok',
        text: wasEditing
          ? `Asignación "${saved.title}" actualizada correctamente.`
          : `Servicio "${saved.title}" asignado a ${saved.technician_name}.`,
      });
      setFormModalOpen(false);
    },
    []
  );

  const handleUpdateStatusOfflineFirst = useCallback(
    async (item: LocalServiceAssignment, nextStatus: AssignmentStatus) => {
      if (busyIdRef.current === item.id) return;
      busyIdRef.current = item.id;
      setBusyId(item.id);
      setFeedback(null);

      const nowIso = new Date().toISOString();
      try {
        await db.serviceAssignments.update(item.id, {
          status: nextStatus,
          pendingStatus: nextStatus,
          syncStatus: 'PENDING',
          syncError: null,
          updatedAt: nowIso,
        });
      } catch (localErr) {
        setFeedback({
          type: 'err',
          text: extractApiError(localErr, 'No se pudo guardar el estado en este dispositivo.'),
        });
        busyIdRef.current = null;
        setBusyId(null);
        return;
      }

      if (!isOnline) {
        setFeedback({
          type: 'info',
          text: 'Estado actualizado en este dispositivo. Se sincronizará automáticamente al reconectar.',
        });
        busyIdRef.current = null;
        setBusyId(null);
        return;
      }

      try {
        const result = await syncSingleAssignment(item.id);
        if (result === 'synced') {
          setFeedback({
            type: 'ok',
            text: 'Estado de asignación actualizado y sincronizado con el servidor.',
          });
        } else if (result === 'queued') {
          setFeedback({
            type: 'info',
            text: 'Estado guardado en este dispositivo. En cola tras la sincronización en curso…',
          });
        } else if (result === 'offline') {
          setFeedback({
            type: 'info',
            text: 'Estado guardado en este dispositivo. Se sincronizará automáticamente al reconectar.',
          });
        } else {
          setFeedback({
            type: 'err',
            text: 'No se encontró la asignación en caché local para sincronizar.',
          });
        }
      } catch (syncErr) {
        setFeedback({
          type: 'err',
          text: `Estado guardado en este dispositivo, pero no se pudo sincronizar: ${extractApiError(syncErr, 'Error de red.')}`,
        });
      } finally {
        busyIdRef.current = null;
        setBusyId(null);
      }
    },
    [isOnline, syncSingleAssignment]
  );

  const handleRetrySyncAssignment = useCallback(
    async (item: LocalServiceAssignment) => {
      if (busyIdRef.current === item.id) return;
      if (!isOnline) {
        setFeedback({
          type: 'info',
          text: 'Sin conexión a internet. El cambio se reintentará automáticamente al reconectar.',
        });
        return;
      }

      busyIdRef.current = item.id;
      setBusyId(item.id);
      setFeedback(null);
      try {
        const result = await syncSingleAssignment(item.id);
        if (result === 'synced') {
          setFeedback({
            type: 'ok',
            text: `Asignación "${item.title}" sincronizada correctamente.`,
          });
        } else if (result === 'queued') {
          setFeedback({
            type: 'info',
            text: 'Reintento en cola tras la sincronización actual…',
          });
        } else if (result === 'offline') {
          setFeedback({
            type: 'info',
            text: 'Sin conexión a internet para completar el reintento.',
          });
        } else {
          setFeedback({
            type: 'err',
            text: 'No se encontró la asignación en el almacenamiento local.',
          });
        }
      } catch (err) {
        setFeedback({
          type: 'err',
          text: `No se pudo sincronizar "${item.title}": ${extractApiError(err, 'Error de servidor.')}`,
        });
      } finally {
        busyIdRef.current = null;
        setBusyId(null);
      }
    },
    [isOnline, syncSingleAssignment]
  );

  const handleStartServiceLog = useCallback(
    async (item: LocalServiceAssignment) => {
      if (busyIdRef.current === item.id) return;
      busyIdRef.current = item.id;
      setBusyId(item.id);
      setFeedback(null);
      try {
        const assignmentForWizard = await markAssignmentInProgressOfflineFirst(item, {
          isOnline,
          syncSingleAssignment,
        });

        navigate(`/new?assignment=${encodeURIComponent(item.id)}`, {
          state: { assignment: assignmentForWizard },
        });
      } catch (err) {
        setFeedback({
          type: 'err',
          text: extractApiError(err, 'No se pudo iniciar la bitácora para esta asignación.'),
        });
      } finally {
        busyIdRef.current = null;
        setBusyId(null);
      }
    },
    [isOnline, navigate, syncSingleAssignment]
  );

  const handleRequestCancelAssignment = useCallback(
    (item: LocalServiceAssignment) => {
      if (!isAdmin) return;
      setCancelError(null);
      setCancelTarget(item);
    },
    [isAdmin]
  );

  const handleCloseCancelModal = useCallback(() => {
    if (cancellingTargetRef.current || cancellingTarget) return;
    cancelControllerRef.current?.abort();
    cancelControllerRef.current = null;
    setCancelTarget(null);
    setCancelError(null);
  }, [cancellingTarget]);

  const handleConfirmCancelAssignment = useCallback(async () => {
    if (!cancelTarget || !isAdmin || cancellingTargetRef.current || cancellingTarget) return;
    if (!isOnline) {
      setCancelError('Sin conexión a internet. Reconéctate para cancelar esta asignación.');
      return;
    }

    cancelControllerRef.current?.abort();
    const controller = new AbortController();
    cancelControllerRef.current = controller;

    cancellingTargetRef.current = true;
    busyIdRef.current = cancelTarget.id;
    setCancellingTarget(true);
    setBusyId(cancelTarget.id);
    setCancelError(null);
    setFeedback(null);
    try {
      const updated = await updateAssignment(
        cancelTarget.id,
        { status: 'CANCELLED' },
        controller.signal
      );
      if (controller.signal.aborted) return;

      await upsertLocalAssignment(updated);
      setFeedback({ type: 'ok', text: `Asignación "${updated.title}" cancelada.` });
      setCancelTarget(null);
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return;
      setCancelError(extractApiError(err, 'No se pudo cancelar la asignación.'));
    } finally {
      if (cancelControllerRef.current === controller) {
        cancellingTargetRef.current = false;
        busyIdRef.current = null;
        setCancellingTarget(false);
        setBusyId(null);
        cancelControllerRef.current = null;
      }
    }
  }, [cancelTarget, isAdmin, cancellingTarget, isOnline]);

  return {
    user,
    isAdmin,
    isOnline,
    isLoading,
    refreshing,
    loadError,
    usersError,
    loadingUsers,
    now,
    clients,
    activeClients,
    orgUsers,
    activeTechnicians,
    techFilterOptions,
    allAssignments,
    filteredAssignments,
    draftsByAssignmentId,
    counts,
    filterTabs,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    dateWindowFilter,
    setDateWindowFilter,
    serviceTypeFilter,
    setServiceTypeFilter,
    techFilter,
    setTechFilter,
    clientFilter,
    setClientFilter,
    hasActiveFilters,
    clearFilters,
    activeKpi,
    handleKpiClick,
    feedback,
    setFeedback,
    busyId,
    handleRefresh,
    handleRetryUsers,
    handleUpdateStatusOfflineFirst,
    handleRetrySyncAssignment,
    handleStartServiceLog,
    formModalOpen,
    editingAssignment,
    openCreateModal,
    openEditModal,
    closeFormModal,
    handleAssignmentSaved,
    cancelTarget,
    cancellingTarget,
    cancelError,
    handleRequestCancelAssignment,
    handleCloseCancelModal,
    handleConfirmCancelAssignment,
  };
}
