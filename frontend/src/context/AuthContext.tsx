import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '../types';
import { fetchMe, loginRequest, onAuthExpired } from '../services/api';
import {
  clearSession,
  getAccessToken,
  getRefreshToken,
  getStoredUser,
  saveSession,
  updateStoredUser,
} from '../services/authStorage';
import { clearOfflineData } from '../db/indexedDb';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isTechnician: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: (clearLocalCache?: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Inicialización síncrona desde localStorage para permitir abrir la PWA offline en campo
  const [user, setUser] = useState<User | null>(() => {
    const storedUser = getStoredUser();
    const hasToken = Boolean(getAccessToken() || getRefreshToken());
    return hasToken && storedUser ? storedUser : null;
  });

  useEffect(() => {
    const unsubscribe = onAuthExpired(() => {
      setUser(null);
    });
    return unsubscribe;
  }, []);

  // Si hay red y sesión guardada, refrescar datos del perfil/organización en segundo plano
  useEffect(() => {
    if (!user || !navigator.onLine) return;
    let cancelled = false;

    fetchMe()
      .then((freshUser) => {
        if (!cancelled) {
          updateStoredUser(freshUser);
          setUser(freshUser);
        }
      })
      .catch(() => {
        // Si falla por red o backend temporalmente no disponible, conservar sesión offline
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const login = useCallback(async (username: string, password: string) => {
    const previousUser = getStoredUser();
    const data = await loginRequest(username.trim(), password);
    if (previousUser && previousUser.id !== data.user.id) {
      await clearOfflineData();
    }
    saveSession({
      accessToken: data.access,
      refreshToken: data.refresh,
      user: data.user,
    });
    setUser(data.user);
  }, []);

  const logout = useCallback(async (clearLocalCache = false) => {
    clearSession();
    setUser(null);
    if (clearLocalCache) {
      await clearOfflineData();
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'ADMIN',
      isTechnician: user?.role === 'TECHNICIAN',
      login,
      logout,
    }),
    [user, login, logout]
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
