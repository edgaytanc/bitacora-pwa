import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { useSyncQueue, type SyncQueueState } from '../hooks/useSyncQueue';

export interface SyncContextValue extends SyncQueueState {
  syncDrawerOpen: boolean;
  openSyncDrawer: () => void;
  closeSyncDrawer: () => void;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isReception } = useAuth();
  const syncState = useSyncQueue(isAuthenticated, { clientsOnly: isReception });
  const [syncDrawerOpen, setSyncDrawerOpen] = useState(false);

  // Cerrar el drawer de sincronización al expirar o cerrar sesión (LOW-02)
  useEffect(() => {
    if (!isAuthenticated) {
      setSyncDrawerOpen(false);
    }
  }, [isAuthenticated]);

  const openSyncDrawer = useCallback(() => {
    setSyncDrawerOpen(true);
  }, []);

  const closeSyncDrawer = useCallback(() => {
    setSyncDrawerOpen(false);
  }, []);

  return (
    <SyncContext.Provider
      value={{
        ...syncState,
        syncDrawerOpen,
        openSyncDrawer,
        closeSyncDrawer,
      }}
    >
      {children}
    </SyncContext.Provider>
  );
}

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) {
    throw new Error('useSync debe utilizarse dentro de SyncProvider');
  }
  return ctx;
}
