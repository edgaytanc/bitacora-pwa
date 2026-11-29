import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db,
  mapRemoteClientToLocal,
  type LocalClient,
  type LocalServiceLog,
} from '../db/indexedDb';
import {
  extractApiError,
  fetchAllClients,
  fetchServiceLogs,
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
    useLiveQuery(
      () => db.serviceLogs.where('syncStatus').anyOf(['PENDING', 'SYNCING', 'ERROR']).count(),
      [],
      0
    ) ?? 0;

  const errorCount =
    useLiveQuery(() => db.serviceLogs.where('syncStatus').equals('ERROR').count(), [], 0) ?? 0;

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

      // Paso 3: Descargar las bitácoras recientes sincronizadas del servidor
      try {
        await pullRemoteLogs();
      } catch {
        // Ignorar si falla lectura remota tras subida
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
  }, [enabled, pullRemoteLogs, refreshClients, uploadSingleLogInternal]);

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
    syncSingleLog,
  };
}
