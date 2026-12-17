import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import {
  extractApiError,
  fetchOrganizationUsers,
  isAbortError,
  updateOrganizationUser,
} from '../../services/api';
import { USER_ROLE_LABELS, type OrganizationUser, type UserRole } from '../../types';

export type UserRoleFilter = 'ALL' | UserRole;
export type UserStatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

export interface UsersFeedback {
  type: 'ok' | 'err';
  text: string;
}

export interface UsersCounts {
  total: number;
  active: number;
  inactive: number;
  technicians: number;
  reception: number;
  admins: number;
}

export function sortOrganizationUsers(list: OrganizationUser[]): OrganizationUser[] {
  return [...list].sort((a, b) => {
    const firstCmp = (a.first_name || '').localeCompare(b.first_name || '', 'es', {
      sensitivity: 'base',
    });
    if (firstCmp !== 0) return firstCmp;

    const lastCmp = (a.last_name || '').localeCompare(b.last_name || '', 'es', {
      sensitivity: 'base',
    });
    if (lastCmp !== 0) return lastCmp;

    return a.username.localeCompare(b.username, 'es', { sensitivity: 'base' });
  });
}

export function formatLastLogin(iso?: string | null): string {
  if (!iso) return 'Sin accesos';
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return 'Sin accesos';
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return 'Sin accesos';
  }
}

export function useUsersManagement() {
  const { user: currentUser, updateUserProfile } = useAuth();
  const { isOnline } = useSync();

  const [users, setUsers] = useState<OrganizationUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRoleFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>('ALL');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<UsersFeedback | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<OrganizationUser | null>(null);
  const [resetTarget, setResetTarget] = useState<OrganizationUser | null>(null);
  const [toggleTarget, setToggleTarget] = useState<OrganizationUser | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const usersAbortRef = useRef<AbortController | null>(null);
  const loadLockRef = useRef(false);
  const toggleAbortRef = useRef<AbortController | null>(null);
  const toggleLockRef = useRef(false);

  const loadUsers = useCallback(async () => {
    if (!isOnline) {
      usersAbortRef.current?.abort();
      usersAbortRef.current = null;
      loadLockRef.current = false;
      setLoading(false);
      return;
    }

    usersAbortRef.current?.abort();
    const controller = new AbortController();
    usersAbortRef.current = controller;
    loadLockRef.current = true;
    setLoading(true);
    setLoadError(null);

    try {
      const data = await fetchOrganizationUsers(controller.signal);
      if (controller.signal.aborted) return;
      setUsers(sortOrganizationUsers(data));
      setHasLoadedOnce(true);
      setLoadError(null);
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setLoadError(extractApiError(err, 'No se pudo cargar la lista de usuarios.'));
    } finally {
      if (usersAbortRef.current === controller) {
        usersAbortRef.current = null;
        loadLockRef.current = false;
        setLoading(false);
      }
    }
  }, [isOnline]);

  useEffect(() => {
    void loadUsers();
    return () => {
      usersAbortRef.current?.abort();
      usersAbortRef.current = null;
      loadLockRef.current = false;
    };
  }, [loadUsers]);

  useEffect(() => {
    return () => {
      usersAbortRef.current?.abort();
      usersAbortRef.current = null;
      loadLockRef.current = false;
      toggleAbortRef.current?.abort();
      toggleAbortRef.current = null;
      toggleLockRef.current = false;
    };
  }, []);

  const counts = useMemo<UsersCounts>(() => {
    const total = users.length;
    const active = users.filter((u) => u.is_active).length;
    const technicians = users.filter((u) => u.role === 'TECHNICIAN').length;
    const reception = users.filter((u) => u.role === 'RECEPTION').length;
    const admins = users.filter((u) => u.role === 'ADMIN').length;
    return { total, active, inactive: total - active, technicians, reception, admins };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter === 'ACTIVE' && !u.is_active) return false;
      if (statusFilter === 'INACTIVE' && u.is_active) return false;
      if (!q) return true;
      const haystack = [u.full_name, u.username, u.email, u.first_name, u.last_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [users, search, roleFilter, statusFilter]);

  const hasActiveFilters = Boolean(
    search.trim() || roleFilter !== 'ALL' || statusFilter !== 'ALL'
  );

  const isInitialLoading = !hasLoadedOnce && loading && isOnline;
  const isRefreshing = hasLoadedOnce && loading;
  const hasBlockingError = !hasLoadedOnce && Boolean(loadError);
  const isOfflineWithoutData = !isOnline && users.length === 0;

  const clearFilters = useCallback(() => {
    setSearch('');
    setRoleFilter('ALL');
    setStatusFilter('ALL');
  }, []);

  const handleSelectAllKpi = useCallback(() => {
    setRoleFilter('ALL');
    setStatusFilter('ALL');
  }, []);

  const handleToggleRoleKpi = useCallback((role: UserRole) => {
    setRoleFilter((prev) => (prev === role ? 'ALL' : role));
  }, []);

  const handleToggleActiveKpi = useCallback(() => {
    setStatusFilter((prev) => (prev === 'ACTIVE' ? 'ALL' : 'ACTIVE'));
  }, []);

  const handleManualRefresh = useCallback(() => {
    if (!isOnline || loadLockRef.current) return;
    setFeedback(null);
    void loadUsers();
  }, [isOnline, loadUsers]);

  const openCreateModal = useCallback(() => {
    setEditingUser(null);
    setFormModalOpen(true);
  }, []);

  const openEditModal = useCallback((target: OrganizationUser) => {
    setEditingUser(target);
    setFormModalOpen(true);
  }, []);

  const handleUserSaved = useCallback(
    (saved: OrganizationUser, wasEdit: boolean) => {
      setHasLoadedOnce(true);
      setLoadError(null);
      if (wasEdit) {
        setUsers((prev) =>
          sortOrganizationUsers(prev.map((u) => (u.id === saved.id ? saved : u)))
        );
        if (saved.id === currentUser?.id) {
          updateUserProfile({
            first_name: saved.first_name,
            last_name: saved.last_name,
            email: saved.email,
            role: saved.role,
          });
        }
        setFeedback({
          type: 'ok',
          text: `Usuario "${saved.full_name}" actualizado correctamente.`,
        });
      } else {
        setUsers((prev) => sortOrganizationUsers([...prev, saved]));
        setFeedback({
          type: 'ok',
          text: `Usuario "${saved.full_name}" (${USER_ROLE_LABELS[saved.role]}) creado correctamente.`,
        });
      }
    },
    [currentUser?.id, updateUserProfile]
  );

  const openToggleModal = useCallback(
    (target: OrganizationUser) => {
      if (target.id === currentUser?.id || toggleLockRef.current) return;
      setToggleError(null);
      setToggleTarget(target);
    },
    [currentUser?.id]
  );

  const closeToggleModal = useCallback(() => {
    if (toggleLockRef.current) return;
    setToggleError(null);
    setToggleTarget(null);
  }, []);

  const handleConfirmToggleActive = useCallback(async () => {
    const target = toggleTarget;
    if (!target || target.id === currentUser?.id || toggleLockRef.current) return;

    if (!isOnline) {
      setToggleError('Se requiere conexión a internet para cambiar el estado de la cuenta.');
      return;
    }

    toggleAbortRef.current?.abort();
    const controller = new AbortController();
    toggleAbortRef.current = controller;

    toggleLockRef.current = true;
    setTogglingId(target.id);
    setToggleError(null);
    setFeedback(null);

    const nextActive = !target.is_active;
    try {
      const updated = await updateOrganizationUser(
        target.id,
        { is_active: nextActive },
        controller.signal
      );
      if (controller.signal.aborted) return;

      setUsers((prev) =>
        sortOrganizationUsers(prev.map((u) => (u.id === updated.id ? updated : u)))
      );
      setToggleTarget(null);
      setFeedback({
        type: 'ok',
        text: nextActive
          ? `Cuenta "${updated.username}" reactivada correctamente.`
          : `Cuenta "${updated.username}" desactivada. Ya no podrá iniciar sesión.`,
      });
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setToggleError(extractApiError(err, 'No se pudo cambiar el estado de la cuenta.'));
    } finally {
      if (toggleAbortRef.current === controller) {
        toggleAbortRef.current = null;
      }
      toggleLockRef.current = false;
      setTogglingId(null);
    }
  }, [currentUser?.id, isOnline, toggleTarget]);

  const openResetModal = useCallback((target: OrganizationUser) => {
    setResetTarget(target);
  }, []);

  const handleResetDone = useCallback((target: OrganizationUser) => {
    setFeedback({
      type: 'ok',
      text: `Contraseña de "${target.username}" restablecida correctamente.`,
    });
  }, []);

  return {
    currentUser,
    isOnline,
    users,
    filteredUsers,
    counts,
    loading,
    hasLoadedOnce,
    isInitialLoading,
    isRefreshing,
    loadError,
    hasBlockingError,
    isOfflineWithoutData,
    search,
    setSearch,
    roleFilter,
    setRoleFilter,
    statusFilter,
    setStatusFilter,
    hasActiveFilters,
    clearFilters,
    handleSelectAllKpi,
    handleToggleRoleKpi,
    handleToggleActiveKpi,
    togglingId,
    feedback,
    setFeedback,
    formModalOpen,
    setFormModalOpen,
    editingUser,
    resetTarget,
    setResetTarget,
    toggleTarget,
    toggleError,
    handleManualRefresh,
    openCreateModal,
    openEditModal,
    handleUserSaved,
    openToggleModal,
    closeToggleModal,
    handleConfirmToggleActive,
    openResetModal,
    handleResetDone,
  };
}
