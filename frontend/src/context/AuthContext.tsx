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
import type { User } from '../types';
import { fetchMe, isAbortError, loginRequest, onAuthExpired } from '../services/api';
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
import { clearOfflineData } from '../db/indexedDb';

export type EditableUserProfile = Partial<
  Pick<User, 'first_name' | 'last_name' | 'email' | 'role'>
>;

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isTechnician: boolean;
  isReception: boolean;
  login: (username: string, password: string, signal?: AbortSignal) => Promise<void>;
  logout: (clearLocalCache?: boolean) => Promise<void>;
  updateUserProfile: (partial: EditableUserProfile) => void;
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

  useEffect(() => {
    const unsubscribe = onAuthExpired(() => {
      meAbortRef.current?.abort();
      meAbortRef.current = null;
      setUser(null);
    });
    return unsubscribe;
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
        .then((freshUser) => {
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

  const login = useCallback(async (username: string, password: string, signal?: AbortSignal) => {
    const previousOwnerId = getLastOfflineOwnerId() || getStoredUser()?.id || null;
    const data = await loginRequest(username.trim(), password, signal);
    if (signal?.aborted) return;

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
  }, []);

  const logout = useCallback(async (clearLocalCache = false) => {
    meAbortRef.current?.abort();
    meAbortRef.current = null;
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

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'ADMIN',
      isTechnician: user?.role === 'TECHNICIAN',
      isReception: user?.role === 'RECEPTION',
      login,
      logout,
      updateUserProfile,
    }),
    [user, login, logout, updateUserProfile]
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
