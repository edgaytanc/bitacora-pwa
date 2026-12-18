import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { db, mapRemoteClientToLocal, type LocalClient } from '../../db/indexedDb';
import {
  extractApiError,
  fetchAllClients,
  fetchOrganizationTechnicians,
  isAbortError,
} from '../../services/api';
import {
  fetchAllWorkshopOrders,
  updateWorkshopOrderStatus,
} from '../../services/workshopApi';
import type { OrganizationUser } from '../../types';
import {
  WORKSHOP_ALL_STATUSES,
  WORKSHOP_STATUS_LABELS,
  type WorkshopOrder,
  type WorkshopOrderDetail,
  type WorkshopStatus,
  type WorkshopViewMode,
} from '../../types/workshop';
import { canModifyWorkshopOrder, formatOrderCode } from './utils';

export interface WorkshopFeedback {
  type: 'ok' | 'info' | 'err';
  text: string;
}

export interface WorkshopTechnicianOption {
  id: string;
  name: string;
}

export interface WorkshopKpiCounts {
  newCount: number;
  newUrgentCount: number;
  inProgressCount: number;
  pendingApprovalCount: number;
  readyForDeliveryCount: number;
  deliveredCount: number;
  cancelledCount: number;
  urgentCount: number;
  totalCount: number;
}

function getInitialViewMode(): WorkshopViewMode {
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    return 'list';
  }
  return 'kanban';
}

function normalizeText(value: string | null | undefined): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function parseStatusParam(raw: string | null): WorkshopStatus | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase() as WorkshopStatus;
  return WORKSHOP_ALL_STATUSES.includes(upper) ? upper : null;
}

function parseUrgentParam(raw: string | null): boolean {
  if (!raw) return false;
  const normalized = raw.trim().toLowerCase();
  return normalized === '1' || normalized === 'true';
}

export function useWorkshopBoard() {
  const { user, isAdmin, isReception } = useAuth();
  const { isOnline } = useSync();
  const [searchParams, setSearchParams] = useSearchParams();

  const [orders, setOrders] = useState<WorkshopOrder[]>([]);
  const [clients, setClients] = useState<LocalClient[]>([]);
  const [orgTechnicians, setOrgTechnicians] = useState<OrganizationUser[]>([]);

  const [isLoading, setIsLoading] = useState(() => isOnline);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<WorkshopFeedback | null>(null);
  const [ordersTruncated, setOrdersTruncated] = useState(false);
  const [totalServerCount, setTotalServerCount] = useState(0);

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [technicianFilter, setTechnicianFilter] = useState(
    () => searchParams.get('technician') || ''
  );
  const [urgentOnly, setUrgentOnly] = useState(() =>
    parseUrgentParam(searchParams.get('urgent'))
  );
  const [statusFilter, setStatusFilter] = useState<WorkshopStatus | null>(() =>
    parseStatusParam(searchParams.get('status'))
  );
  const [viewMode, setViewMode] = useState<WorkshopViewMode>(() => {
    const initialStatus = parseStatusParam(searchParams.get('status'));
    if (initialStatus === 'CANCELLED') return 'list';
    return getInitialViewMode();
  });

  const [updatingOrderIds, setUpdatingOrderIds] = useState<Set<string>>(() => new Set());
  const [recentlyUpdatedOrderId, setRecentlyUpdatedOrderId] = useState<string | null>(null);
  const [pendingDeliveryOrder, setPendingDeliveryOrder] = useState<WorkshopOrder | null>(null);
  const [newOrderModalOpen, setNewOrderModalOpen] = useState(false);

  const ordersRef = useRef<WorkshopOrder[]>(orders);
  ordersRef.current = orders;

  const updatingIdsRef = useRef<Set<string>>(new Set());
  const fetchAbortRef = useRef<AbortController | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const prevOnlineRef = useRef<boolean>(isOnline);

  // Sincronizar cambios en filtros hacia los query params de la URL (HIGH-15)
  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    const trimmedSearch = search.trim();

    if (trimmedSearch) next.set('search', trimmedSearch);
    else next.delete('search');

    if (technicianFilter) next.set('technician', technicianFilter);
    else next.delete('technician');

    if (urgentOnly) next.set('urgent', '1');
    else next.delete('urgent');

    if (statusFilter) next.set('status', statusFilter);
    else next.delete('status');

    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [search, technicianFilter, urgentOnly, statusFilter, searchParams, setSearchParams]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const flashUpdatedOrder = useCallback((orderId: string) => {
    setRecentlyUpdatedOrderId(orderId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setRecentlyUpdatedOrderId((prev) => (prev === orderId ? null : prev));
      highlightTimerRef.current = null;
    }, 1800);
  }, []);

  // Cargar clientes desde Dexie al instante y refrescar desde API cuando hay red
  const loadClients = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const cached = await db.clients.orderBy('name').toArray();
        if (!signal?.aborted && cached.length > 0) {
          setClients(cached);
        }
      } catch {
        // Ignorar fallo de caché local
      }

      if (!isOnline) return;

      try {
        const remote = await fetchAllClients(signal);
        if (signal?.aborted) return;
        const mapped = remote
          .map((c) => mapRemoteClientToLocal(c))
          .sort((a, b) => a.name.localeCompare(b.name, 'es'));
        setClients(mapped);
        await db.clients.bulkPut(mapped).catch(() => {});
      } catch (err) {
        if (isAbortError(err) || signal?.aborted) return;
      }
    },
    [isOnline]
  );

  // Cargar técnicos (ADMIN y RECEPTION tienen acceso a /api/v1/technicians/, que excluye RECEPTION)
  const loadTechnicians = useCallback(
    async (signal?: AbortSignal) => {
      if ((!isAdmin && !isReception) || !isOnline) return;
      try {
        const list = await fetchOrganizationTechnicians(signal);
        if (signal?.aborted) return;
        setOrgTechnicians(list);
      } catch (err) {
        if (isAbortError(err) || signal?.aborted) return;
      }
    },
    [isAdmin, isReception, isOnline]
  );

  const loadOrders = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);
      fetchAbortRef.current?.abort();

      if (!isOnline) {
        setIsLoading(false);
        setRefreshing(false);
        setLoadError(null);
        return;
      }

      const controller = new AbortController();
      fetchAbortRef.current = controller;

      if (!silent) {
        if (ordersRef.current.length === 0) {
          setIsLoading(true);
        } else {
          setRefreshing(true);
        }
      }

      try {
        const result = await fetchAllWorkshopOrders(undefined, controller.signal);
        if (controller.signal.aborted) return;
        setOrders(result.items);
        setOrdersTruncated(!result.complete);
        setTotalServerCount(result.totalCount);
        setLoadError(null);
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setLoadError(extractApiError(err, 'No se pudieron cargar las órdenes de taller.'));
      } finally {
        if (fetchAbortRef.current === controller) {
          fetchAbortRef.current = null;
        }
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isOnline]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadOrders();
    void loadClients(controller.signal);
    void loadTechnicians(controller.signal);

    return () => {
      controller.abort();
      fetchAbortRef.current?.abort();
    };
  }, [loadOrders, loadClients, loadTechnicians]);

  // Auto-recarga limpia al recuperar conexión offline -> online (HIGH-09)
  useEffect(() => {
    const wasOnline = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;
    if (!wasOnline && isOnline) {
      const controller = new AbortController();
      void loadOrders({ silent: ordersRef.current.length > 0 });
      void loadClients(controller.signal);
      void loadTechnicians(controller.signal);
      return () => controller.abort();
    }
  }, [isOnline, loadOrders, loadClients, loadTechnicians]);

  const handleRefresh = useCallback(async () => {
    const controller = new AbortController();
    setRefreshing(true);
    await Promise.all([
      loadOrders({ silent: false }),
      loadClients(controller.signal),
      loadTechnicians(controller.signal),
    ]);
  }, [loadOrders, loadClients, loadTechnicians]);

  const activeClients = useMemo(
    () => clients.filter((c) => c.isActive !== false),
    [clients]
  );

  // Opciones unificadas para filtro y asignación de técnico
  const technicianOptions = useMemo<WorkshopTechnicianOption[]>(() => {
    const byId = new Map<string, string>();

    for (const tech of orgTechnicians) {
      const label = tech.full_name?.trim() || `${tech.first_name} ${tech.last_name}`.trim() || tech.username;
      byId.set(tech.id, label);
    }

    if (user && !isReception && !byId.has(user.id)) {
      const selfLabel =
        `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username;
      byId.set(user.id, selfLabel);
    }

    for (const order of orders) {
      if (order.assigned_technician && !byId.has(order.assigned_technician)) {
        byId.set(
          order.assigned_technician,
          order.assigned_technician_name || 'Técnico asignado'
        );
      }
    }

    return Array.from(byId.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [isReception, orgTechnicians, orders, user]);

  // Técnicos activos asignables al crear una nueva orden
  const assignableTechnicians = useMemo<WorkshopTechnicianOption[]>(() => {
    if (isAdmin || isReception) {
      return orgTechnicians
        .filter((t) => t.is_active)
        .map((t) => ({
          id: t.id,
          name: t.full_name?.trim() || `${t.first_name} ${t.last_name}`.trim() || t.username,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }
    if (!user) return [];
    const selfLabel =
      `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username;
    return [{ id: user.id, name: `${selfLabel} (Yo)` }];
  }, [isAdmin, isReception, orgTechnicians, user]);

  // Órdenes filtradas por búsqueda, técnico y urgentes (antes del filtro KPI de estado)
  const baseFilteredOrders = useMemo(() => {
    const q = normalizeText(search.trim());
    const cleanQueryNoHash = q.startsWith('#') ? q.slice(1) : q;

    return orders.filter((order) => {
      if (urgentOnly && !order.is_urgent) {
        return false;
      }

      if (technicianFilter) {
        if (technicianFilter === 'unassigned') {
          if (order.assigned_technician !== null) return false;
        } else if (order.assigned_technician !== technicianFilter) {
          return false;
        }
      }

      if (q) {
        const orderCode = normalizeText(order.order_number);
        const clientName = normalizeText(order.client_name);
        const serial = normalizeText(order.serial_number);
        const model = normalizeText(order.device_model);
        const fault = normalizeText(order.reported_fault);

        const matches =
          orderCode.includes(cleanQueryNoHash) ||
          clientName.includes(q) ||
          serial.includes(q) ||
          model.includes(q) ||
          fault.includes(q);

        if (!matches) return false;
      }

      return true;
    });
  }, [orders, search, technicianFilter, urgentOnly]);

  // Contadores KPI sobre todas las órdenes cargadas (visión global del taller)
  const kpiCounts = useMemo<WorkshopKpiCounts>(() => {
    let newCount = 0;
    let newUrgentCount = 0;
    let inProgressCount = 0;
    let pendingApprovalCount = 0;
    let readyForDeliveryCount = 0;
    let deliveredCount = 0;
    let cancelledCount = 0;
    let urgentCount = 0;

    for (const order of orders) {
      if (order.is_urgent && order.status !== 'DELIVERED' && order.status !== 'CANCELLED') {
        urgentCount += 1;
      }
      switch (order.status) {
        case 'NEW':
          newCount += 1;
          if (order.is_urgent) newUrgentCount += 1;
          break;
        case 'IN_PROGRESS':
          inProgressCount += 1;
          break;
        case 'PENDING_APPROVAL':
          pendingApprovalCount += 1;
          break;
        case 'READY_FOR_DELIVERY':
          readyForDeliveryCount += 1;
          break;
        case 'DELIVERED':
          deliveredCount += 1;
          break;
        case 'CANCELLED':
          cancelledCount += 1;
          break;
        default:
          break;
      }
    }

    return {
      newCount,
      newUrgentCount,
      inProgressCount,
      pendingApprovalCount,
      readyForDeliveryCount,
      deliveredCount,
      cancelledCount,
      urgentCount,
      totalCount: orders.length,
    };
  }, [orders]);

  // Órdenes finales incluyendo filtro KPI/select de estado (si está activo)
  const filteredOrders = useMemo(() => {
    if (!statusFilter) return baseFilteredOrders;
    return baseFilteredOrders.filter((order) => order.status === statusFilter);
  }, [baseFilteredOrders, statusFilter]);

  const hiddenCancelledInKanbanCount = useMemo(() => {
    if (viewMode !== 'kanban') return 0;
    return filteredOrders.reduce(
      (acc, order) => (order.status === 'CANCELLED' ? acc + 1 : acc),
      0
    );
  }, [filteredOrders, viewMode]);

  const hasActiveFilters = Boolean(
    search.trim() || technicianFilter || urgentOnly || statusFilter
  );

  const clearFilters = useCallback(() => {
    setSearch('');
    setTechnicianFilter('');
    setUrgentOnly(false);
    setStatusFilter(null);
  }, []);

  const handleStatusFilterChange = useCallback((next: WorkshopStatus | null) => {
    setStatusFilter(next);
    if (next === 'CANCELLED') {
      setViewMode('list');
    }
  }, []);

  const handleToggleKpiStatus = useCallback((status: WorkshopStatus) => {
    setStatusFilter((prev) => (prev === status ? null : status));
  }, []);

  // Cambio de estado optimista (usado por Drag & Drop y dropdown rápido) con rollback en fallo
  const executeStatusChange = useCallback(
    async (orderId: string, targetStatus: WorkshopStatus) => {
      const targetOrder = ordersRef.current.find((o) => o.id === orderId);
      if (!targetOrder || targetOrder.status === targetStatus) return;

      if (!isOnline) {
        setFeedback({
          type: 'err',
          text: 'Sin conexión a internet. Conéctate para cambiar el estado de una orden de taller.',
        });
        return;
      }

      if (!canModifyWorkshopOrder(targetOrder, user?.id, isAdmin, isReception)) {
        setFeedback({
          type: 'err',
          text: `No tienes permiso para mover la orden ${formatOrderCode(targetOrder.order_number)} porque está asignada a otro técnico.`,
        });
        return;
      }

      if (updatingIdsRef.current.has(orderId)) return;

      const previousSnapshot: WorkshopOrder = { ...targetOrder };
      updatingIdsRef.current.add(orderId);
      setUpdatingOrderIds(new Set(updatingIdsRef.current));
      setFeedback(null);

      // Actualización optimista inmediata
      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId
            ? {
                ...order,
                status: targetStatus,
                status_display: WORKSHOP_STATUS_LABELS[targetStatus],
              }
            : order
        )
      );

      try {
        const updated = await updateWorkshopOrderStatus(orderId, { status: targetStatus });
        setOrders((prev) =>
          prev.map((order) =>
            order.id === orderId
              ? {
                  ...order,
                  ...updated,
                }
              : order
          )
        );
        flashUpdatedOrder(orderId);
        setFeedback({
          type: 'ok',
          text: `Orden ${formatOrderCode(updated.order_number)} movida a «${WORKSHOP_STATUS_LABELS[updated.status]}».`,
        });
      } catch (err) {
        // Rollback al estado previo exacto si falla PATCH /status/
        setOrders((prev) =>
          prev.map((order) => (order.id === orderId ? previousSnapshot : order))
        );
        setFeedback({
          type: 'err',
          text: `No se pudo actualizar ${formatOrderCode(previousSnapshot.order_number)}: ${extractApiError(err, 'Error al cambiar estado.')}`,
        });
      } finally {
        updatingIdsRef.current.delete(orderId);
        setUpdatingOrderIds(new Set(updatingIdsRef.current));
      }
    },
    [flashUpdatedOrder, isAdmin, isReception, isOnline, user?.id]
  );

  // Intercepta transición a DELIVERED desde el tablero para exigir confirmación o firma en detalle (C-01)
  const handleChangeOrderStatus = useCallback(
    async (orderId: string, targetStatus: WorkshopStatus) => {
      const targetOrder = ordersRef.current.find((o) => o.id === orderId);
      if (!targetOrder || targetOrder.status === targetStatus) return;

      if (!isOnline) {
        setFeedback({
          type: 'err',
          text: 'Sin conexión a internet. Conéctate para cambiar el estado de una orden de taller.',
        });
        return;
      }

      if (!canModifyWorkshopOrder(targetOrder, user?.id, isAdmin, isReception)) {
        setFeedback({
          type: 'err',
          text: `No tienes permiso para mover la orden ${formatOrderCode(targetOrder.order_number)} porque está asignada a otro técnico.`,
        });
        return;
      }

      if (targetStatus === 'DELIVERED') {
        setPendingDeliveryOrder(targetOrder);
        return;
      }

      await executeStatusChange(orderId, targetStatus);
    },
    [executeStatusChange, isAdmin, isReception, isOnline, user?.id]
  );

  const confirmDeliveryWithoutSignature = useCallback(
    async (orderId: string) => {
      try {
        await executeStatusChange(orderId, 'DELIVERED');
      } finally {
        setPendingDeliveryOrder(null);
      }
    },
    [executeStatusChange]
  );

  const cancelDeliveryPrompt = useCallback(() => {
    setPendingDeliveryOrder(null);
  }, []);

  const handleClientCreated = useCallback((client: LocalClient) => {
    setClients((prev) => {
      const exists = prev.some((c) => c.id === client.id);
      const next = exists
        ? prev.map((c) => (c.id === client.id ? client : c))
        : [...prev, client];
      return next.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    });
  }, []);

  const handleOrderCreated = useCallback(
    (created: WorkshopOrderDetail, photoUploadFailures: number) => {
      setOrders((prev) => {
        const withoutDup = prev.filter((o) => o.id !== created.id);
        return [created, ...withoutDup];
      });

      if (photoUploadFailures > 0) {
        setFeedback({
          type: 'info',
          text: `Orden ${formatOrderCode(created.order_number)} creada, pero ${photoUploadFailures} fotografía${photoUploadFailures === 1 ? '' : 's'} de ingreso no pudo subirse. Puedes adjuntarla desde el detalle.`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: `Orden ${formatOrderCode(created.order_number)} recibida correctamente para ${created.client_name}.`,
        });
      }

      // Refrescar en segundo plano para asegurar cover_photo y conteos del servidor
      void loadOrders({ silent: true });
    },
    [loadOrders]
  );

  return {
    user,
    isAdmin,
    isReception,
    isOnline,
    orders,
    filteredOrders,
    clients,
    activeClients,
    technicianOptions,
    assignableTechnicians,
    kpiCounts,
    isLoading,
    refreshing,
    loadError,
    ordersTruncated,
    totalServerCount,
    feedback,
    setFeedback,
    search,
    setSearch,
    technicianFilter,
    setTechnicianFilter,
    urgentOnly,
    setUrgentOnly,
    statusFilter,
    setStatusFilter,
    handleStatusFilterChange,
    hiddenCancelledInKanbanCount,
    viewMode,
    setViewMode,
    hasActiveFilters,
    clearFilters,
    handleToggleKpiStatus,
    updatingOrderIds,
    recentlyUpdatedOrderId,
    pendingDeliveryOrder,
    confirmDeliveryWithoutSignature,
    cancelDeliveryPrompt,
    handleChangeOrderStatus,
    handleRefresh,
    newOrderModalOpen,
    setNewOrderModalOpen,
    handleClientCreated,
    handleOrderCreated,
  };
}
