import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Organization, User } from '../types';
import {
  fetchMe,
  isAbortError,
  loginRequest,
  logoutRequest,
  onAuthExpired,
} from '../services/api';
import {
  clearLastOfflineOwnerId,
  clearSession,
  getAccessToken,
  getLastOfflineOwnerId,
  getRefreshToken,
  getStoredUser,
  saveSession,
  setLastOfflineOwnerId,
  updateStoredUser,
} from '../services/authStorage';
import { clearFieldOfflineData, clearOfflineData } from '../db/indexedDb';

export type EditableUserProfile = Partial<
  Pick<User, 'first_name' | 'last_name' | 'email' | 'role'>
>;

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isTechnician: boolean;
  isReception: boolean;
  login: (username: string, password: string, signal?: AbortSignal) => Promise<User | null>;
  logout: (clearLocalCache?: boolean) => Promise<void>;
  updateUserProfile: (partial: EditableUserProfile) => void;
  updateOrganization: (organization: Organization) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Inicialización síncrona desde localStorage para permitir abrir la PWA offline en campo
  const [user, setUser] = useState<User | null>(() => {
    const storedUser = getStoredUser();
    const hasToken = Boolean(getAccessToken() || getRefreshToken());
    if (hasToken && storedUser) {
      if (!getLastOfflineOwnerId()) {
        setLastOfflineOwnerId(storedUser.id);
      }
      return storedUser;
    }
    return null;
  });

  const meAbortRef = useRef<AbortController | null>(null);
  const userRef = useRef<User | null>(user);
  userRef.current = user;

  useEffect(() => {
    const unsubscribe = onAuthExpired(() => {
      meAbortRef.current?.abort();
      meAbortRef.current = null;
      setUser(null);
    });
    return unsubscribe;
  }, []);

  // Sincronización multi-pestaña de cierre o cambio de sesión (MED-06)
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key !== null &&
        event.key !== 'bitacora_access_token' &&
        event.key !== 'bitacora_refresh_token' &&
        event.key !== 'bitacora_user'
      ) {
        return;
      }

      const hasToken = Boolean(getAccessToken() || getRefreshToken());
      const storedUser = getStoredUser();
      if (!hasToken || !storedUser) {
        meAbortRef.current?.abort();
        meAbortRef.current = null;
        setUser(null);
        return;
      }

      const current = userRef.current;
      if (
        !current ||
        current.id !== storedUser.id ||
        current.role !== storedUser.role ||
        Boolean(current.is_superuser) !== Boolean(storedUser.is_superuser) ||
        current.organization?.id !== storedUser.organization?.id ||
        current.organization?.name !== storedUser.organization?.name ||
        current.organization?.logo !== storedUser.organization?.logo
      ) {
        setUser(storedUser);
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Si hay red y sesión guardada (o al recuperar conexión), refrescar perfil/organización con AbortController
  useEffect(() => {
    const currentUserId = user?.id;
    if (!currentUserId) {
      meAbortRef.current?.abort();
      meAbortRef.current = null;
      return;
    }

    const refreshProfile = () => {
      if (!navigator.onLine) return;
      meAbortRef.current?.abort();
      const controller = new AbortController();
      meAbortRef.current = controller;

      fetchMe(controller.signal)
        .then(async (freshUser) => {
          if (controller.signal.aborted) return;
          const prevUser = userRef.current;
          if (prevUser) {
            const orgChanged =
              prevUser.organization?.id !== freshUser.organization?.id;
            const roleChanged = prevUser.role !== freshUser.role;
            if (orgChanged) {
              await clearOfflineData().catch(() => {});
            } else if (roleChanged) {
              if (freshUser.role === 'RECEPTION') {
                await clearFieldOfflineData().catch(() => {});
              } else if (prevUser.role === 'ADMIN') {
                await clearFieldOfflineData({
                  keepOwnPendingUserId: freshUser.id,
                }).catch(() => {});
              }
            }
          }
          if (controller.signal.aborted) return;
          updateStoredUser(freshUser);
          setLastOfflineOwnerId(freshUser.id);
          setUser(freshUser);
        })
        .catch((err) => {
          if (isAbortError(err) || controller.signal.aborted) return;
          // Si falla por red o backend temporalmente no disponible, conservar sesión offline
        })
        .finally(() => {
          if (meAbortRef.current === controller) {
            meAbortRef.current = null;
          }
        });
    };

    refreshProfile();

    const handleOnline = () => {
      refreshProfile();
    };
    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('online', handleOnline);
      meAbortRef.current?.abort();
      meAbortRef.current = null;
    };
  }, [user?.id]);

  const login = useCallback(async (username: string, password: string, signal?: AbortSignal): Promise<User | null> => {
    const previousOwnerId = getLastOfflineOwnerId() || getStoredUser()?.id || null;
    const data = await loginRequest(username.trim(), password, signal);
    if (signal?.aborted) return null;

    if (previousOwnerId && previousOwnerId !== data.user.id) {
      await clearOfflineData();
      clearLastOfflineOwnerId();
    }

    saveSession({
      accessToken: data.access,
      refreshToken: data.refresh,
      user: data.user,
    });
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async (clearLocalCache = false) => {
    meAbortRef.current?.abort();
    meAbortRef.current = null;
    const refreshToken = getRefreshToken();
    if (refreshToken && navigator.onLine) {
      await logoutRequest(refreshToken).catch(() => {
        // Best-effort: no bloquear el cierre de sesión local si el servidor no responde
      });
    }
    clearSession();
    setUser(null);
    if (clearLocalCache) {
      await clearOfflineData();
      clearLastOfflineOwnerId();
    }
  }, []);

  const updateUserProfile = useCallback((partial: EditableUserProfile) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next: User = { ...prev, ...partial };
      updateStoredUser(next);
      return next;
    });
  }, []);

  const updateOrganization = useCallback((organization: Organization) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next: User = { ...prev, organization };
      updateStoredUser(next);
      return next;
    });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'ADMIN' || Boolean(user?.is_superuser),
      isTechnician: user?.role === 'TECHNICIAN' && !user?.is_superuser,
      isReception: user?.role === 'RECEPTION' && !user?.is_superuser,
      login,
      logout,
      updateUserProfile,
      updateOrganization,
    }),
    [user, login, logout, updateUserProfile, updateOrganization]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider');
  }
  return ctx;
}
