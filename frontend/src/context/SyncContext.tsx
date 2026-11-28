import { createContext, useContext, type ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { useSyncQueue, type SyncQueueState } from '../hooks/useSyncQueue';

const SyncContext = createContext<SyncQueueState | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const syncState = useSyncQueue(isAuthenticated);

  return <SyncContext.Provider value={syncState}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncQueueState {
  const ctx = useContext(SyncContext);
  if (!ctx) {
    throw new Error('useSync debe utilizarse dentro de SyncProvider');
  }
  return ctx;
}
