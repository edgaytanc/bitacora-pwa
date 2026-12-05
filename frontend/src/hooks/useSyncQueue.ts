import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db,
  mapRemoteAssignmentToLocal,
  mapRemoteClientToLocal,
  type LocalClient,
  type LocalServiceLog,
} from '../db/indexedDb';
import {
  extractApiError,
  fetchAllAssignments,
  fetchAllClients,
  fetchServiceLogs,
  updateAssignmentStatus,
  uploadServicePhoto,
  uploadServiceSignature,
  upsertServiceLog,
} from '../services/api';
import type { RemoteServiceLog } from '../types';

export interface SyncQueueState {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  errorCount: number;
  lastSyncedAt: string | null;
  lastSyncMessage: string | null;
  syncNow: () => Promise<void>;
  refreshClients: () => Promise<void>;
  refreshAssignments: () => Promise<void>;
  syncSingleLog: (logId: string) => Promise<void>;
}

function mapRemoteToLocalLog(remote: RemoteServiceLog): LocalServiceLog {
  return {
    id: remote.id,
    correlative: remote.correlative,
    clientId: remote.client,
    clientName: remote.client_name,
    technicianId: remote.technician,
    technicianName: remote.technician_name,
    assignmentId: remote.assignment ?? null,
    assignmentTitle: remote.assignment_title ?? null,
    serviceType: remote.service_type,
    equipmentInfo: remote.equipment_info || {},
    checklist: Array.isArray(remote.checklist) ? remote.checklist : [],
    findings: remote.findings,
    workDone: remote.work_done || '',
    status: remote.status,
    startedAt: remote.started_at,
    finishedAt: remote.finished_at,
    signedByName: remote.signed_by_name || '',
    signatureUrl: remote.signature_image,
    signatureUploaded: Boolean(remote.signature_image),
    remotePhotos: remote.photos || [],
    syncStatus: 'SYNCED',
    syncError: null,
    updatedAt: remote.synced_at || remote.started_at,
    syncedAt: remote.synced_at,
  };
}

export function useSyncQueue(enabled: boolean): SyncQueueState {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastSyncMessage, setLastSyncMessage] = useState<string | null>(null);

  const syncingRef = useRef(false);

  const pendingCount =
    useLiveQuery(async () => {
      const [logCount, assignCount] = await Promise.all([
        db.serviceLogs.where('syncStatus').anyOf(['PENDING', 'SYNCING', 'ERROR']).count(),
        db.serviceAssignments.where('syncStatus').anyOf(['PENDING', 'SYNCING', 'ERROR']).count(),
      ]);
      return logCount + assignCount;
    }, [], 0) ?? 0;

  const errorCount =
    useLiveQuery(async () => {
      const [logErr, assignErr] = await Promise.all([
        db.serviceLogs.where('syncStatus').equals('ERROR').count(),
        db.serviceAssignments.where('syncStatus').equals('ERROR').count(),
      ]);
      return logErr + assignErr;
    }, [], 0) ?? 0;

  const refreshClients = useCallback(async () => {
    if (!enabled || !navigator.onLine) return;
    const remoteClients = await fetchAllClients();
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
  }, [enabled]);

  const refreshAssignments = useCallback(async () => {
    if (!enabled || !navigator.onLine) return;
    const remoteAssignments = await fetchAllAssignments();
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
    });
  }, [enabled]);

  const syncPendingAssignments = useCallback(async () => {
    if (!enabled || !navigator.onLine) return;
    const pendingAssignments = await db.serviceAssignments
      .where('syncStatus')
      .anyOf(['PENDING', 'ERROR', 'SYNCING'])
      .toArray();

    for (const item of pendingAssignments) {
      if (!navigator.onLine) break;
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
      }
    }
  }, [enabled]);

  const pullRemoteLogs = useCallback(async () => {
    if (!enabled || !navigator.onLine) return;
    const remoteLogs: RemoteServiceLog[] = [];
    let page = 1;
    let hasNext = true;

    while (hasNext && page <= 4) {
      const response = await fetchServiceLogs(page);
      remoteLogs.push(...response.results);
      hasNext = Boolean(response.next);
      page += 1;
    }

    const remoteIds = new Set(remoteLogs.map((r) => r.id));

    await db.transaction('rw', db.serviceLogs, async () => {
      for (const remote of remoteLogs) {
        const existing = await db.serviceLogs.get(remote.id);
        // No sobrescribir cambios locales que todavía esperan sincronización
        if (existing && existing.syncStatus !== 'SYNCED') {
          continue;
        }
        await db.serviceLogs.put(mapRemoteToLocalLog(remote));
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
  }, [enabled]);

  const uploadSingleLogInternal = useCallback(async (log: LocalServiceLog) => {
    await db.serviceLogs.update(log.id, {
      syncStatus: 'SYNCING',
      syncError: null,
    });

    try {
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
        status: log.status === 'DRAFT' ? 'SYNCED' : log.status,
        started_at: log.startedAt,
        finished_at: log.finishedAt,
        signed_by_name: log.signedByName,
      });

      // 2. Subir fotografías locales pendientes de esta bitácora
      const localPhotos = await db.servicePhotos
        .where('serviceLogId')
        .equals(log.id)
        .sortBy('createdAt');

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
      if (log.signatureBlob && !log.signatureUploaded && log.signedByName.trim()) {
        finalRemoteLog = await uploadServiceSignature(
          log.id,
          log.signatureBlob,
          log.signedByName
        );
      }

      // 4. Marcar bitácora como SYNCED en IndexedDB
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
    if (!enabled || !navigator.onLine || syncingRef.current) return;

    syncingRef.current = true;
    setIsSyncing(true);
    setLastSyncMessage(null);

    try {
      // Paso 1: Actualizar catálogo de clientes en IndexedDB
      try {
        await refreshClients();
      } catch {
        // Continuar con la cola aunque falle la descarga de clientes
      }

      // Paso 2: Subir todas las bitácoras pendientes o con error en orden cronológico
      const queue = await db.serviceLogs
        .where('syncStatus')
        .anyOf(['PENDING', 'ERROR', 'SYNCING'])
        .sortBy('updatedAt');

      let uploadedCount = 0;
      let failedCount = 0;

      for (const item of queue) {
        if (!navigator.onLine) break;
        try {
          await uploadSingleLogInternal(item);
          uploadedCount += 1;
        } catch {
          failedCount += 1;
        }
      }

      // Paso 3: Sincronizar cambios locales de estado en asignaciones
      try {
        await syncPendingAssignments();
      } catch {
        // Ignorar error global, cada asignación guarda su propio syncError
      }

      // Paso 4: Descargar las bitácoras recientes sincronizadas del servidor
      try {
        await pullRemoteLogs();
      } catch {
        // Ignorar si falla lectura remota tras subida
      }

      // Paso 5: Actualizar asignaciones cacheadas offline en IndexedDB
      try {
        await refreshAssignments();
      } catch {
        // Mantener caché local de asignaciones si falla red
      }

      setLastSyncedAt(new Date().toISOString());
      if (failedCount > 0) {
        setLastSyncMessage(`${uploadedCount} subida(s), ${failedCount} con error.`);
      } else if (uploadedCount > 0) {
        setLastSyncMessage(`${uploadedCount} bitácora(s) sincronizada(s).`);
      } else {
        setLastSyncMessage('Todo actualizado.');
      }
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [
    enabled,
    pullRemoteLogs,
    refreshAssignments,
    refreshClients,
    syncPendingAssignments,
    uploadSingleLogInternal,
  ]);

  const syncSingleLog = useCallback(
    async (logId: string) => {
      if (!enabled || !navigator.onLine || syncingRef.current) return;
      const log = await db.serviceLogs.get(logId);
      if (!log) return;

      syncingRef.current = true;
      setIsSyncing(true);
      try {
        await uploadSingleLogInternal(log);
        setLastSyncedAt(new Date().toISOString());
        setLastSyncMessage('Bitácora sincronizada.');
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
      }
    },
    [enabled, uploadSingleLogInternal]
  );

  // Detectar cambios de conectividad en el navegador
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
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
    lastSyncedAt,
    lastSyncMessage,
    syncNow,
    refreshClients,
    refreshAssignments,
    syncSingleLog,
  };
}
