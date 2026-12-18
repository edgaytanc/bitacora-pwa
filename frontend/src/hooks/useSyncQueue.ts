import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db,
  mapRemoteAssignmentToLocal,
  mapRemoteClientToLocal,
  mapRemoteLogToLocal,
  type LocalClient,
  type LocalServiceLog,
} from '../db/indexedDb';
import {
  extractApiError,
  fetchAllAssignments,
  fetchAllClients,
  fetchServiceLogs,
  isAbortError,
  patchServiceLogStatus,
  updateAssignmentStatus,
  uploadServicePhoto,
  uploadServiceSignature,
  upsertServiceLog,
} from '../services/api';
import type { RemoteServiceLog } from '../types';

const CLIENTS_REFRESH_TTL_MS = 5 * 60 * 1000;
const RETRY_BACKOFF_STEPS_MS = [15_000, 45_000, 120_000, 300_000];
const MAX_PULL_LOG_PAGES = 4;

export interface RefreshClientsOptions {
  force?: boolean;
  signal?: AbortSignal;
}

export interface PullRemoteLogsResult {
  totalRemoteCount: number;
  isTruncated: boolean;
}

export type SyncSingleLogResult = 'synced' | 'queued' | 'offline' | 'not_found';
export type SyncSingleAssignmentResult = 'synced' | 'queued' | 'offline' | 'not_found';

export interface SyncQueueState {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  errorCount: number;
  pendingLogsCount: number;
  pendingAssignmentsCount: number;
  errorLogsCount: number;
  errorAssignmentsCount: number;
  lastSyncedAt: string | null;
  lastSyncMessage: string | null;
  lastPullError: string | null;
  hasCompletedInitialSync: boolean;
  totalRemoteLogsCount: number;
  isLogsCacheTruncated: boolean;
  syncNow: () => Promise<void>;
  refreshClients: (options?: RefreshClientsOptions) => Promise<void>;
  refreshAssignments: (signal?: AbortSignal) => Promise<void>;
  syncSingleLog: (logId: string) => Promise<SyncSingleLogResult>;
  syncSingleAssignment: (assignmentId: string) => Promise<SyncSingleAssignmentResult>;
}

const DEFAULT_QUEUE_COUNTS = {
  pendingLogsCount: 0,
  pendingAssignmentsCount: 0,
  errorLogsCount: 0,
  errorAssignmentsCount: 0,
};

export interface UseSyncQueueOptions {
  clientsOnly?: boolean;
}

export function useSyncQueue(
  enabled: boolean,
  options?: UseSyncQueueOptions
): SyncQueueState {
  const clientsOnly = Boolean(options?.clientsOnly);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncMessage, setLastSyncMessage] = useState<string | null>(null);
  const [lastPullError, setLastPullError] = useState<string | null>(null);
  const [hasCompletedInitialSync, setHasCompletedInitialSync] = useState(false);
  const [totalRemoteLogsCount, setTotalRemoteLogsCount] = useState(0);
  const [isLogsCacheTruncated, setIsLogsCacheTruncated] = useState(false);

  const syncingRef = useRef(false);
  const queuedResyncRef = useRef(false);
  const lastClientsRefreshRef = useRef<number>(0);
  const retryAttemptRef = useRef<number>(0);
  const syncAbortControllerRef = useRef<AbortController | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const syncNowRef = useRef<() => Promise<void>>(async () => {});

  const queueCounts =
    useLiveQuery(async () => {
      const [
        pendingLogsCount,
        pendingAssignmentsCount,
        errorLogsCount,
        errorAssignmentsCount,
      ] = await Promise.all([
        db.serviceLogs.where('syncStatus').anyOf(['PENDING', 'SYNCING', 'ERROR']).count(),
        db.serviceAssignments.where('syncStatus').anyOf(['PENDING', 'SYNCING', 'ERROR']).count(),
        db.serviceLogs.where('syncStatus').equals('ERROR').count(),
        db.serviceAssignments.where('syncStatus').equals('ERROR').count(),
      ]);
      return {
        pendingLogsCount,
        pendingAssignmentsCount,
        errorLogsCount,
        errorAssignmentsCount,
      };
    }, [], DEFAULT_QUEUE_COUNTS) ?? DEFAULT_QUEUE_COUNTS;

  const {
    pendingLogsCount,
    pendingAssignmentsCount,
    errorLogsCount,
    errorAssignmentsCount,
  } = queueCounts;
  const pendingCount = pendingLogsCount + pendingAssignmentsCount;
  const errorCount = errorLogsCount + errorAssignmentsCount;

  // Cancelar peticiones GET en curso al cerrar sesión (enabled = false) o desmontar
  useEffect(() => {
    if (!enabled) {
      syncAbortControllerRef.current?.abort();
      syncAbortControllerRef.current = null;
      queuedResyncRef.current = false;
      retryAttemptRef.current = 0;
      lastClientsRefreshRef.current = 0;
      setLastPullError(null);
      setLastSyncMessage(null);
      setLastSyncedAt(null);
      setHasCompletedInitialSync(false);
      setTotalRemoteLogsCount(0);
      setIsLogsCacheTruncated(false);
    }

    return () => {
      syncAbortControllerRef.current?.abort();
      syncAbortControllerRef.current = null;
    };
  }, [enabled]);

  const refreshClients = useCallback(
    async (options?: RefreshClientsOptions) => {
      if (!enabled || !navigator.onLine) return;
      const force = Boolean(options?.force);
      const signal = options?.signal;
      if (signal?.aborted) return;

      if (!force && lastClientsRefreshRef.current > 0) {
        const elapsed = Date.now() - lastClientsRefreshRef.current;
        if (elapsed < CLIENTS_REFRESH_TTL_MS) {
          const cachedCount = await db.clients.count();
          if (cachedCount > 0) {
            return;
          }
        }
      }

      const remoteClients = await fetchAllClients(signal);
      if (signal?.aborted) return;

      const now = new Date().toISOString();
      const localClients: LocalClient[] = remoteClients.map((c) =>
        mapRemoteClientToLocal(c, now)
      );

      await db.transaction('rw', db.clients, async () => {
        await db.clients.clear();
        if (localClients.length > 0) {
          await db.clients.bulkPut(localClients);
        }
      });

      lastClientsRefreshRef.current = Date.now();
    },
    [enabled]
  );

  const refreshAssignments = useCallback(
    async (signal?: AbortSignal) => {
      if (!enabled || !navigator.onLine || signal?.aborted) return;
      const { items: remoteAssignments, complete } = await fetchAllAssignments(signal);
      if (signal?.aborted) return;

      const remoteIds = new Set(remoteAssignments.map((a) => a.id));

      await db.transaction('rw', db.serviceAssignments, async () => {
        for (const remote of remoteAssignments) {
          const existing = await db.serviceAssignments.get(remote.id);
          // Preservar actualizaciones de estado locales pendientes de sincronización
          if (existing && existing.syncStatus !== 'SYNCED') {
            continue;
          }
          await db.serviceAssignments.put(mapRemoteAssignmentToLocal(remote));
        }

        // Solo purgar registros SYNCED huérfanos si se descargó la lista completa sin truncar páginas
        if (complete) {
          const localSynced = await db.serviceAssignments
            .where('syncStatus')
            .equals('SYNCED')
            .toArray();
          const staleIds = localSynced
            .filter((item) => !remoteIds.has(item.id))
            .map((item) => item.id);
          if (staleIds.length > 0) {
            await db.serviceAssignments.bulkDelete(staleIds);
          }
        }
      });
    },
    [enabled]
  );

  const syncSingleAssignmentInternal = useCallback(async (assignmentId: string) => {
    const item = await db.serviceAssignments.get(assignmentId);
    if (!item) return;

    const targetStatus = item.pendingStatus || item.status;
    await db.serviceAssignments.update(item.id, {
      syncStatus: 'SYNCING',
      syncError: null,
    });
    try {
      const updated = await updateAssignmentStatus(item.id, targetStatus);
      await db.serviceAssignments.put(mapRemoteAssignmentToLocal(updated));
    } catch (error) {
      const message = extractApiError(error, 'Error al sincronizar asignación.');
      await db.serviceAssignments.update(item.id, {
        syncStatus: 'ERROR',
        syncError: message,
      });
      throw new Error(message);
    }
  }, []);

  const syncPendingAssignments = useCallback(async (): Promise<{
    uploaded: number;
    failed: number;
  }> => {
    if (!enabled || !navigator.onLine) return { uploaded: 0, failed: 0 };
    const pendingAssignments = await db.serviceAssignments
      .where('syncStatus')
      .anyOf(['PENDING', 'ERROR', 'SYNCING'])
      .toArray();

    let uploaded = 0;
    let failed = 0;

    for (const item of pendingAssignments) {
      if (!navigator.onLine || !enabledRef.current) break;
      try {
        await syncSingleAssignmentInternal(item.id);
        uploaded += 1;
      } catch {
        failed += 1;
      }
    }

    return { uploaded, failed };
  }, [enabled, syncSingleAssignmentInternal]);

  const pullRemoteLogs = useCallback(
    async (signal?: AbortSignal): Promise<PullRemoteLogsResult | null> => {
      if (!enabled || !navigator.onLine || signal?.aborted) return null;
      const remoteLogs: RemoteServiceLog[] = [];
      let page = 1;
      let hasNext = true;
      let totalRemoteCount = 0;

      while (hasNext && page <= MAX_PULL_LOG_PAGES) {
        if (signal?.aborted) return null;
        const response = await fetchServiceLogs(page, signal);
        if (typeof response.count === 'number') {
          totalRemoteCount = response.count;
        }
        remoteLogs.push(...response.results);
        hasNext = Boolean(response.next);
        page += 1;
      }

      if (signal?.aborted) return null;
      const remoteIds = new Set(remoteLogs.map((r) => r.id));

      await db.transaction('rw', db.serviceLogs, async () => {
        for (const remote of remoteLogs) {
          const existing = await db.serviceLogs.get(remote.id);
          // No sobrescribir cambios locales que todavía esperan sincronización
          if (existing && existing.syncStatus !== 'SYNCED') {
            continue;
          }
          await db.serviceLogs.put(mapRemoteLogToLocal(remote));
        }

        // Si se trajeron todas las páginas visibles para el rol actual, limpiar registros SYNCED huérfanos
        if (!hasNext) {
          const localSynced = await db.serviceLogs
            .where('syncStatus')
            .equals('SYNCED')
            .toArray();
          const staleIds = localSynced
            .filter((item) => !remoteIds.has(item.id))
            .map((item) => item.id);
          if (staleIds.length > 0) {
            await db.serviceLogs.bulkDelete(staleIds);
          }
        }
      });

      const resolvedTotal = Math.max(totalRemoteCount, remoteLogs.length);
      return {
        totalRemoteCount: resolvedTotal,
        isTruncated: hasNext,
      };
    },
    [enabled]
  );

  const uploadSingleLogInternal = useCallback(async (log: LocalServiceLog) => {
    await db.serviceLogs.update(log.id, {
      syncStatus: 'SYNCING',
      syncError: null,
    });

    try {
      // Consultar fotografías locales pendientes antes del upsert para no cerrar antes de subir media (HIGH-14)
      const localPhotos = await db.servicePhotos
        .where('serviceLogId')
        .equals(log.id)
        .sortBy('createdAt');
      const hasPendingPhotos = localPhotos.some((p) => !p.uploaded);
      const hasPendingSignature = Boolean(
        log.signatureBlob && !log.signatureUploaded && log.signedByName.trim()
      );
      const shouldCloseAfterMedia =
        log.status === 'CLOSED' && (hasPendingPhotos || hasPendingSignature);

      const initialStatus = shouldCloseAfterMedia
        ? hasPendingSignature || log.signatureUploaded
          ? 'SIGNED'
          : 'SYNCED'
        : log.status === 'DRAFT'
          ? 'SYNCED'
          : log.status;

      // 1. Subir / actualizar bitácora de forma idempotente usando el UUID generado en cliente
      const syncedLog = await upsertServiceLog({
        id: log.id,
        client: log.clientId,
        assignment: log.assignmentId ?? null,
        service_type: log.serviceType,
        equipment_info: log.equipmentInfo,
        checklist: log.checklist,
        findings: log.findings,
        work_done: log.workDone,
        status: initialStatus,
        started_at: log.startedAt,
        finished_at: log.finishedAt,
        signed_by_name: log.signedByName,
      });

      // 2. Subir fotografías locales pendientes de esta bitácora
      const uploadedRemotePhotos = [...(syncedLog.photos || [])];

      for (const photo of localPhotos) {
        if (photo.uploaded) continue;
        const remotePhoto = await uploadServicePhoto(log.id, {
          id: photo.id,
          blob: photo.blob,
          tag: photo.tag,
          caption: photo.caption,
        });
        await db.servicePhotos.update(photo.id, {
          uploaded: true,
          remoteUrl: remotePhoto.image,
        });
        const existingIdx = uploadedRemotePhotos.findIndex((p) => p.id === remotePhoto.id);
        if (existingIdx >= 0) {
          uploadedRemotePhotos[existingIdx] = remotePhoto;
        } else {
          uploadedRemotePhotos.push(remotePhoto);
        }
      }

      // 3. Subir firma táctil PNG si existe y aún no se ha enviado
      let finalRemoteLog = syncedLog;
      if (hasPendingSignature && log.signatureBlob) {
        finalRemoteLog = await uploadServiceSignature(
          log.id,
          log.signatureBlob,
          log.signedByName
        );
      }

      // 4. Si la bitácora estaba lista para cerrarse tras subir fotos/firma, cerrar ahora en backend
      if (shouldCloseAfterMedia && finalRemoteLog.status !== 'CLOSED') {
        finalRemoteLog = await patchServiceLogStatus(log.id, 'CLOSED');
      }

      // 5. Marcar bitácora como SYNCED en IndexedDB
      await db.serviceLogs.update(log.id, {
        correlative: finalRemoteLog.correlative,
        technicianId: finalRemoteLog.technician,
        technicianName: finalRemoteLog.technician_name,
        status: finalRemoteLog.status,
        finishedAt: finalRemoteLog.finished_at,
        signatureUrl: finalRemoteLog.signature_image,
        signatureUploaded: Boolean(finalRemoteLog.signature_image) || log.signatureUploaded,
        remotePhotos: finalRemoteLog.photos?.length
          ? finalRemoteLog.photos
          : uploadedRemotePhotos,
        syncStatus: 'SYNCED',
        syncError: null,
        syncedAt: finalRemoteLog.synced_at || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } catch (error) {
      const message = extractApiError(error, 'Error al sincronizar bitácora.');
      await db.serviceLogs.update(log.id, {
        syncStatus: 'ERROR',
        syncError: message,
        updatedAt: new Date().toISOString(),
      });
      throw new Error(message);
    }
  }, []);

  const syncNow = useCallback(async () => {
    if (!enabled || !navigator.onLine) return;
    if (syncingRef.current) {
      queuedResyncRef.current = true;
      return;
    }

    syncAbortControllerRef.current?.abort();
    const controller = new AbortController();
    syncAbortControllerRef.current = controller;
    const { signal } = controller;

    syncingRef.current = true;
    setIsSyncing(true);
    setLastSyncMessage(null);
    setLastPullError(null);

    try {
      let uploadedLogs = 0;
      let failedLogs = 0;
      let assignResult = { uploaded: 0, failed: 0 };

      if (!clientsOnly) {
        // Paso 1 (Prioridad): Subir bitácoras locales pendientes o con error en orden cronológico
        const queue = await db.serviceLogs
          .where('syncStatus')
          .anyOf(['PENDING', 'ERROR', 'SYNCING'])
          .sortBy('updatedAt');

        for (const item of queue) {
          if (!navigator.onLine || signal.aborted) break;
          try {
            await uploadSingleLogInternal(item);
            uploadedLogs += 1;
          } catch {
            failedLogs += 1;
          }
        }

        if (signal.aborted) return;

        // Paso 2 (Prioridad): Sincronizar cambios locales de estado en asignaciones
        try {
          assignResult = await syncPendingAssignments();
        } catch {
          // Cada asignación guarda su propio syncError en IndexedDB
        }

        if (signal.aborted) return;
      }

      const pullErrors: string[] = [];

      // Paso 3: Refrescar catálogo de clientes respetando TTL de 5 minutos
      try {
        await refreshClients({ force: false, signal });
      } catch (err) {
        if (!isAbortError(err) && !signal.aborted) {
          pullErrors.push(
            extractApiError(err, 'No se pudo actualizar el catálogo de clientes.')
          );
        }
      }

      if (signal.aborted) return;

      if (!clientsOnly) {
        // Paso 4: Descargar las bitácoras recientes sincronizadas del servidor
        try {
          const pullResult = await pullRemoteLogs(signal);
          if (pullResult && !signal.aborted) {
            setTotalRemoteLogsCount(pullResult.totalRemoteCount);
            setIsLogsCacheTruncated(pullResult.isTruncated);
          }
        } catch (err) {
          if (!isAbortError(err) && !signal.aborted) {
            pullErrors.push(
              extractApiError(err, 'No se pudieron actualizar las bitácoras desde el servidor.')
            );
          }
        }

        if (signal.aborted) return;

        // Paso 5: Actualizar asignaciones cacheadas offline en IndexedDB
        try {
          await refreshAssignments(signal);
        } catch (err) {
          if (!isAbortError(err) && !signal.aborted) {
            pullErrors.push(
              extractApiError(err, 'No se pudieron actualizar las asignaciones desde el servidor.')
            );
          }
        }
      }

      if (signal.aborted || !enabledRef.current) return;

      const totalUploaded = uploadedLogs + assignResult.uploaded;
      const totalFailed = failedLogs + assignResult.failed;
      const pullErrorMessage = pullErrors.length > 0 ? pullErrors[0] : null;

      setLastPullError(pullErrorMessage);
      setHasCompletedInitialSync(true);

      if (pullErrorMessage) {
        if (totalFailed > 0) {
          retryAttemptRef.current = Math.min(
            retryAttemptRef.current + 1,
            RETRY_BACKOFF_STEPS_MS.length - 1
          );
          setLastSyncMessage(
            `${totalFailed} registro${totalFailed === 1 ? '' : 's'} con error al subir y fallo al actualizar desde el servidor.`
          );
        } else if (totalUploaded > 0) {
          setLastSyncMessage(
            `${totalUploaded} registro${totalUploaded === 1 ? '' : 's'} subido${totalUploaded === 1 ? '' : 's'}, pero no se pudo actualizar desde el servidor.`
          );
        } else {
          setLastSyncMessage(null);
        }
        return;
      }

      // Solo actualizar lastSyncedAt y reportar "Todo actualizado." si todos los GET completaron sin error
      setLastSyncedAt(new Date().toISOString());
      if (totalFailed > 0) {
        retryAttemptRef.current = Math.min(
          retryAttemptRef.current + 1,
          RETRY_BACKOFF_STEPS_MS.length - 1
        );
        setLastSyncMessage(
          totalUploaded > 0
            ? `${totalUploaded} sincronizado${totalUploaded === 1 ? '' : 's'}, ${totalFailed} con error.`
            : `${totalFailed} elemento${totalFailed === 1 ? '' : 's'} con error de sincronización.`
        );
      } else {
        retryAttemptRef.current = 0;
        if (uploadedLogs > 0) {
          setLastSyncMessage(
            `${uploadedLogs} bitácora${uploadedLogs === 1 ? '' : 's'} sincronizada${uploadedLogs === 1 ? '' : 's'}.`
          );
        } else if (assignResult.uploaded > 0) {
          setLastSyncMessage(
            `${assignResult.uploaded} asignación${assignResult.uploaded === 1 ? '' : 'es'} actualizada${assignResult.uploaded === 1 ? '' : 's'}.`
          );
        } else {
          setLastSyncMessage('Todo actualizado.');
        }
      }
    } finally {
      if (syncAbortControllerRef.current === controller) {
        syncAbortControllerRef.current = null;
      }
      syncingRef.current = false;
      setIsSyncing(false);

      if (queuedResyncRef.current && !signal.aborted && enabledRef.current && navigator.onLine) {
        queuedResyncRef.current = false;
        void syncNowRef.current();
      }
    }
  }, [
    clientsOnly,
    enabled,
    pullRemoteLogs,
    refreshAssignments,
    refreshClients,
    syncPendingAssignments,
    uploadSingleLogInternal,
  ]);

  syncNowRef.current = syncNow;

  const syncSingleLog = useCallback(
    async (logId: string): Promise<SyncSingleLogResult> => {
      if (clientsOnly) return 'not_found';
      if (!enabled || !navigator.onLine) return 'offline';
      if (syncingRef.current) {
        queuedResyncRef.current = true;
        return 'queued';
      }

      syncingRef.current = true;
      setIsSyncing(true);
      try {
        const log = await db.serviceLogs.get(logId);
        if (!log) return 'not_found';

        await uploadSingleLogInternal(log);
        retryAttemptRef.current = 0;
        setLastSyncedAt(new Date().toISOString());
        setLastSyncMessage('Bitácora sincronizada.');
        return 'synced';
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
        if (queuedResyncRef.current && enabledRef.current && navigator.onLine) {
          queuedResyncRef.current = false;
          void syncNowRef.current();
        }
      }
    },
    [clientsOnly, enabled, uploadSingleLogInternal]
  );

  const syncSingleAssignment = useCallback(
    async (assignmentId: string): Promise<SyncSingleAssignmentResult> => {
      if (clientsOnly) return 'not_found';
      if (!enabled || !navigator.onLine) return 'offline';
      if (syncingRef.current) {
        queuedResyncRef.current = true;
        return 'queued';
      }

      syncingRef.current = true;
      setIsSyncing(true);
      try {
        const item = await db.serviceAssignments.get(assignmentId);
        if (!item) return 'not_found';

        await syncSingleAssignmentInternal(assignmentId);
        retryAttemptRef.current = 0;
        setLastSyncedAt(new Date().toISOString());
        setLastSyncMessage('Asignación sincronizada.');
        return 'synced';
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
        if (queuedResyncRef.current && enabledRef.current && navigator.onLine) {
          queuedResyncRef.current = false;
          void syncNowRef.current();
        }
      }
    },
    [clientsOnly, enabled, syncSingleAssignmentInternal]
  );

  // Detectar cambios de conectividad en el navegador
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      retryAttemptRef.current = 0;
      if (enabled) {
        void syncNow();
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [enabled, syncNow]);

  // Reintentar sincronización cuando la PWA vuelve a primer plano
  useEffect(() => {
    if (!enabled) return;
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncNow();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled, syncNow]);

  // Backoff exponencial automático cuando hay elementos pendientes o con error y existe red
  useEffect(() => {
    if (!enabled || !isOnline || isSyncing || pendingCount === 0) {
      if (pendingCount === 0) {
        retryAttemptRef.current = 0;
      }
      return;
    }

    const delayMs =
      RETRY_BACKOFF_STEPS_MS[
        Math.min(retryAttemptRef.current, RETRY_BACKOFF_STEPS_MS.length - 1)
      ];

    const timer = window.setTimeout(() => {
      if (navigator.onLine && !syncingRef.current) {
        void syncNow();
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [enabled, isOnline, isSyncing, pendingCount, errorCount, syncNow]);

  // Sincronización inicial cuando el usuario entra autenticado y hay red
  useEffect(() => {
    if (enabled && isOnline) {
      void syncNow();
    }
  }, [enabled, isOnline, syncNow]);

  return {
    isOnline,
    isSyncing,
    pendingCount,
    errorCount,
    pendingLogsCount,
    pendingAssignmentsCount,
    errorLogsCount,
    errorAssignmentsCount,
    lastSyncedAt,
    lastSyncMessage,
    lastPullError,
    hasCompletedInitialSync,
    totalRemoteLogsCount,
    isLogsCacheTruncated,
    syncNow,
    refreshClients,
    refreshAssignments,
    syncSingleLog,
    syncSingleAssignment,
  };
}
