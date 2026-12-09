import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSync } from '../../context/SyncContext';
import { db, upsertLocalClient, type LocalClient } from '../../db/indexedDb';
import { extractApiError, isAbortError, updateClient } from '../../services/api';

export type ClientStatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

export interface ClientsFeedback {
  type: 'ok' | 'err';
  text: string;
}

export interface ClientsCounts {
  total: number;
  active: number;
  inactive: number;
}

export function formatCacheTimestamp(iso?: string | null): string | null {
  if (!iso) return null;
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return null;
  }
}

export function toTelHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : `tel:${phone.trim()}`;
}

export function useClientsManagement() {
  const { isOnline, lastSyncedAt, refreshClients } = useSync();

  const clients = useLiveQuery(() => db.clients.orderBy('name').toArray(), [], undefined);
  const allClients = clients ?? [];

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ClientStatusFilter>('ALL');
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<LocalClient | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<LocalClient | null>(null);
  const [feedback, setFeedback] = useState<ClientsFeedback | null>(null);

  const refreshAbortRef = useRef<AbortController | null>(null);
  const refreshLockRef = useRef(false);
  const toggleAbortRef = useRef<AbortController | null>(null);
  const toggleLockRef = useRef(false);

  useEffect(() => {
    if (!isOnline) {
      refreshAbortRef.current?.abort();
      refreshAbortRef.current = null;
      refreshLockRef.current = false;
      setRefreshing(false);
      return;
    }

    refreshAbortRef.current?.abort();
    const controller = new AbortController();
    refreshAbortRef.current = controller;
    refreshLockRef.current = true;
    setRefreshing(true);
    setLoadError(null);

    refreshClients({ force: false, signal: controller.signal })
      .then(() => {
        if (!controller.signal.aborted) {
          setLoadError(null);
        }
      })
      .catch((err) => {
        if (isAbortError(err) || controller.signal.aborted) return;
        setLoadError(extractApiError(err, 'No se pudo cargar el catálogo de clientes.'));
      })
      .finally(() => {
        if (refreshAbortRef.current === controller) {
          refreshAbortRef.current = null;
          refreshLockRef.current = false;
          setRefreshing(false);
        }
      });

    return () => {
      controller.abort();
      if (refreshAbortRef.current === controller) {
        refreshAbortRef.current = null;
        refreshLockRef.current = false;
      }
    };
  }, [isOnline, refreshClients]);

  useEffect(() => {
    return () => {
      refreshAbortRef.current?.abort();
      refreshAbortRef.current = null;
      refreshLockRef.current = false;
      toggleAbortRef.current?.abort();
      toggleAbortRef.current = null;
      toggleLockRef.current = false;
    };
  }, []);

  const counts = useMemo<ClientsCounts>(() => {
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

  const lastCacheUpdatedAt = useMemo(() => {
    let latestIso: string | null = null;
    for (const c of allClients) {
      if (c.updatedAt && (!latestIso || c.updatedAt > latestIso)) {
        latestIso = c.updatedAt;
      }
    }
    return formatCacheTimestamp(latestIso || lastSyncedAt);
  }, [allClients, lastSyncedAt]);

  const isInitialLoading =
    clients === undefined || (allClients.length === 0 && refreshing && !loadError);
  const hasBlockingError = allClients.length === 0 && Boolean(loadError);
  const isOfflineWithoutCache = !isOnline && allClients.length === 0;
  const hasActiveFilters = Boolean(search.trim() || statusFilter !== 'ALL');

  const clearFilters = useCallback(() => {
    setSearch('');
    setStatusFilter('ALL');
  }, []);

  const handleSelectStatusKpi = useCallback((next: ClientStatusFilter) => {
    setStatusFilter((prev) => {
      if (next === 'ALL') return 'ALL';
      return prev === next ? 'ALL' : next;
    });
  }, []);

  const handleRefresh = useCallback(async () => {
    if (!isOnline || refreshLockRef.current) return;

    refreshAbortRef.current?.abort();
    const controller = new AbortController();
    refreshAbortRef.current = controller;
    refreshLockRef.current = true;
    setRefreshing(true);
    setLoadError(null);
    setFeedback(null);

    try {
      await refreshClients({ force: true, signal: controller.signal });
      if (controller.signal.aborted) return;
      setLoadError(null);
      setFeedback({ type: 'ok', text: 'Catálogo de clientes actualizado y cacheado offline.' });
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setLoadError(extractApiError(err, 'No se pudo actualizar clientes.'));
    } finally {
      if (refreshAbortRef.current === controller) {
        refreshAbortRef.current = null;
      }
      refreshLockRef.current = false;
      setRefreshing(false);
    }
  }, [isOnline, refreshClients]);

  const openToggleModal = useCallback((client: LocalClient) => {
    if (toggleLockRef.current) return;
    setToggleError(null);
    setToggleTarget(client);
  }, []);

  const closeToggleModal = useCallback(() => {
    if (toggleLockRef.current) return;
    setToggleError(null);
    setToggleTarget(null);
  }, []);

  const handleConfirmToggleActive = useCallback(async () => {
    const target = toggleTarget;
    if (!target || toggleLockRef.current) return;

    if (!isOnline) {
      setToggleError('Se requiere conexión a internet para activar o desactivar clientes.');
      return;
    }

    toggleAbortRef.current?.abort();
    const controller = new AbortController();
    toggleAbortRef.current = controller;

    toggleLockRef.current = true;
    setTogglingId(target.id);
    setToggleError(null);
    setFeedback(null);

    const nextActive = !(target.isActive !== false);
    try {
      const updated = await updateClient(
        target.id,
        { is_active: nextActive },
        controller.signal
      );
      if (controller.signal.aborted) return;

      await upsertLocalClient(updated);
      if (controller.signal.aborted) return;

      setToggleTarget(null);
      setFeedback({
        type: 'ok',
        text: nextActive
          ? `Cliente "${updated.name}" activado correctamente.`
          : `Cliente "${updated.name}" desactivado. Ya no aparecerá para nuevas bitácoras.`,
      });
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setToggleError(extractApiError(err, 'No se pudo actualizar el estado del cliente.'));
    } finally {
      if (toggleAbortRef.current === controller) {
        toggleAbortRef.current = null;
      }
      toggleLockRef.current = false;
      setTogglingId(null);
    }
  }, [isOnline, toggleTarget]);

  const openCreateModal = useCallback(() => {
    setEditingClient(null);
    setModalOpen(true);
  }, []);

  const openEditModal = useCallback((client: LocalClient) => {
    setEditingClient(client);
    setModalOpen(true);
  }, []);

  const handleClientSaved = useCallback((saved: LocalClient, wasEdit: boolean) => {
    setLoadError(null);
    setFeedback({
      type: 'ok',
      text: wasEdit
        ? `Cliente "${saved.name}" actualizado correctamente.`
        : `Cliente "${saved.name}" creado y sincronizado en caché offline.`,
    });
  }, []);

  return {
    isOnline,
    isInitialLoading,
    hasBlockingError,
    isOfflineWithoutCache,
    loadError,
    allClients,
    filteredClients,
    counts,
    lastCacheUpdatedAt,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    hasActiveFilters,
    clearFilters,
    handleSelectStatusKpi,
    refreshing,
    handleRefresh,
    togglingId,
    toggleTarget,
    toggleError,
    openToggleModal,
    closeToggleModal,
    handleConfirmToggleActive,
    modalOpen,
    setModalOpen,
    editingClient,
    openCreateModal,
    openEditModal,
    handleClientSaved,
    feedback,
    setFeedback,
  };
}
