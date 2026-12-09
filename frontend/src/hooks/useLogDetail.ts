import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db,
  mapRemoteLogToLocal,
  type LocalServiceLog,
  type LocalServicePhoto,
} from '../db/indexedDb';
import { extractApiError, fetchServiceLogById, isAbortError } from '../services/api';
import type { PhotoTag } from '../types';

export type LogDetailViewState =
  | 'loading'
  | 'ready'
  | 'offline_uncached'
  | 'not_found'
  | 'network_error';

export interface DisplayPhotoItem {
  id: string;
  url: string;
  tag: PhotoTag;
  caption: string;
  uploaded?: boolean;
}

interface BlobCacheEntry {
  blob: Blob;
  size: number;
  type: string;
  url: string;
}

/**
 * Gestiona la creación y revocación de ObjectURLs para fotos locales dentro de useEffect
 * (nunca en render/useMemo), reutilizando URLs mientras el blob no cambie y liberando memoria
 * al remover elementos o desmontar.
 */
export function useBlobUrls(photos: LocalServicePhoto[]): DisplayPhotoItem[] {
  const cacheRef = useRef<Map<string, BlobCacheEntry>>(new Map());
  const [items, setItems] = useState<DisplayPhotoItem[]>([]);

  useEffect(() => {
    const prevCache = cacheRef.current;
    const nextCache = new Map<string, BlobCacheEntry>();
    const nextItems: DisplayPhotoItem[] = [];

    for (const photo of photos) {
      const existing = prevCache.get(photo.id);
      const isSameBlob =
        existing !== undefined &&
        (existing.blob === photo.blob ||
          (existing.size === photo.blob.size && existing.type === photo.blob.type));

      if (existing && isSameBlob) {
        nextCache.set(photo.id, existing);
        nextItems.push({
          id: photo.id,
          url: existing.url,
          tag: photo.tag,
          caption: photo.caption,
          uploaded: photo.uploaded,
        });
      } else {
        const url = URL.createObjectURL(photo.blob);
        nextCache.set(photo.id, {
          blob: photo.blob,
          size: photo.blob.size,
          type: photo.blob.type,
          url,
        });
        nextItems.push({
          id: photo.id,
          url,
          tag: photo.tag,
          caption: photo.caption,
          uploaded: photo.uploaded,
        });
      }
    }

    prevCache.forEach((entry, key) => {
      const current = nextCache.get(key);
      if (!current || current.url !== entry.url) {
        URL.revokeObjectURL(entry.url);
      }
    });

    cacheRef.current = nextCache;
    setItems(nextItems);
  }, [photos]);

  useEffect(() => {
    return () => {
      cacheRef.current.forEach((entry) => URL.revokeObjectURL(entry.url));
      cacheRef.current.clear();
    };
  }, []);

  return items;
}

function useSingleBlobUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [blob]);

  return url;
}

export interface UseLogDetailResult {
  viewState: LogDetailViewState;
  log: LocalServiceLog | null;
  clientContactEmail: string;
  displayPhotos: DisplayPhotoItem[];
  signatureSrc: string | null;
  remoteError: string | null;
  retryLoad: () => void;
  schedulePdfUrlRevoke: (url: string, delayMs?: number) => void;
}

export function useLogDetail(
  id: string | undefined,
  isOnline: boolean
): UseLogDetailResult {
  // Centinela de hidratación Dexie para distinguir "leyendo" de "no existe en IndexedDB"
  const localQuery = useLiveQuery(
    async () => {
      if (!id) {
        return { resolved: true as const, id: undefined, log: null as LocalServiceLog | null };
      }
      const record = await db.serviceLogs.get(id);
      return { resolved: true as const, id, log: record ?? null };
    },
    [id]
  );

  const isLocalResolved = Boolean(localQuery && localQuery.id === id && localQuery.resolved);
  const localLog = isLocalResolved ? localQuery?.log ?? null : null;

  const localPhotosQuery = useLiveQuery(
    async () => {
      if (!id) {
        return { id: undefined, photos: [] as LocalServicePhoto[] };
      }
      const photos = await db.servicePhotos.where('serviceLogId').equals(id).sortBy('createdAt');
      return { id, photos };
    },
    [id]
  );

  const localPhotos = useMemo(
    () => (localPhotosQuery && localPhotosQuery.id === id ? localPhotosQuery.photos : []),
    [localPhotosQuery, id]
  );

  const [fallbackRecord, setFallbackRecord] = useState<{
    id: string;
    log: LocalServiceLog;
  } | null>(null);
  const [remoteStatus, setRemoteStatus] = useState<
    'idle' | 'loading' | 'not_found' | 'network_error'
  >('idle');
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  // Reiniciar estado remoto al cambiar el :id de la ruta
  useEffect(() => {
    setFallbackRecord(null);
    setRemoteStatus('idle');
    setRemoteError(null);
    setRetryToken(0);
  }, [id]);

  // Consultar API solo cuando Dexie ya resolvió, no existe localmente y hay conexión
  useEffect(() => {
    if (!id) {
      setRemoteStatus('not_found');
      setRemoteError('Identificador de bitácora no válido.');
      return;
    }

    if (!isLocalResolved) return;

    if (localLog) {
      setRemoteStatus('idle');
      setRemoteError(null);
      return;
    }

    if (!isOnline) {
      setRemoteStatus('idle');
      setRemoteError(null);
      return;
    }

    const controller = new AbortController();
    setRemoteStatus('loading');
    setRemoteError(null);

    fetchServiceLogById(id, controller.signal)
      .then((remote) => {
        if (controller.signal.aborted) return;
        const mapped = mapRemoteLogToLocal(remote);
        setFallbackRecord({ id, log: mapped });
        setRemoteStatus('idle');
        setRemoteError(null);
        void db.serviceLogs.put(mapped);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        if (axios.isAxiosError(err) && err.response) {
          const status = err.response.status;
          if (status === 404 || status === 403) {
            setRemoteStatus('not_found');
            setRemoteError(
              status === 403
                ? 'No tienes permisos para consultar esta bitácora.'
                : extractApiError(err, 'La bitácora solicitada no existe o fue eliminada.')
            );
            return;
          }
        }
        setRemoteStatus('network_error');
        setRemoteError(
          extractApiError(err, 'No se pudo consultar la bitácora en el servidor.')
        );
      });

    return () => {
      controller.abort();
    };
  }, [id, isLocalResolved, localLog, isOnline, retryToken]);

  const retryLoad = useCallback(() => {
    setRetryToken((prev) => prev + 1);
  }, []);

  const log = localLog ?? (fallbackRecord && fallbackRecord.id === id ? fallbackRecord.log : null);

  // Consultar correo del cliente en caché local para NotifyReportModal
  const clientRecord = useLiveQuery(
    () => (log?.clientId ? db.clients.get(log.clientId) : undefined),
    [log?.clientId]
  );
  const clientContactEmail = clientRecord?.contactEmail?.trim() || '';

  const localPhotoUrls = useBlobUrls(localPhotos);
  const localSignatureUrl = useSingleBlobUrl(log?.signatureBlob);

  const displayPhotos: DisplayPhotoItem[] = useMemo(() => {
    if (localPhotoUrls.length > 0) return localPhotoUrls;
    return (log?.remotePhotos || []).map((p) => ({
      id: p.id,
      url: p.image,
      tag: p.tag,
      caption: p.caption,
      uploaded: true,
    }));
  }, [localPhotoUrls, log?.remotePhotos]);

  const signatureSrc = localSignatureUrl || log?.signatureUrl || null;

  // Seguimiento y limpieza en unmount de ObjectURLs temporales usados al descargar PDFs
  const pdfRevokeTimersRef = useRef<Array<{ timerId: number; url: string }>>([]);

  const schedulePdfUrlRevoke = useCallback((url: string, delayMs = 10_000) => {
    const entry = { timerId: 0, url };
    entry.timerId = window.setTimeout(() => {
      URL.revokeObjectURL(url);
      pdfRevokeTimersRef.current = pdfRevokeTimersRef.current.filter((item) => item !== entry);
    }, delayMs);
    pdfRevokeTimersRef.current.push(entry);
  }, []);

  useEffect(() => {
    return () => {
      for (const entry of pdfRevokeTimersRef.current) {
        window.clearTimeout(entry.timerId);
        URL.revokeObjectURL(entry.url);
      }
      pdfRevokeTimersRef.current = [];
    };
  }, []);

  const viewState: LogDetailViewState = useMemo(() => {
    if (log) return 'ready';
    if (!id) return 'not_found';
    if (!isLocalResolved || remoteStatus === 'loading') return 'loading';
    if (remoteStatus === 'not_found') return 'not_found';
    if (remoteStatus === 'network_error') return 'network_error';
    if (!isOnline) return 'offline_uncached';
    return 'loading';
  }, [log, id, isLocalResolved, remoteStatus, isOnline]);

  return {
    viewState,
    log,
    clientContactEmail,
    displayPhotos,
    signatureSrc,
    remoteError,
    retryLoad,
    schedulePdfUrlRevoke,
  };
}
