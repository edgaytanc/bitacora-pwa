import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { db, type LocalServiceLog } from '../db/indexedDb';
import type { SyncSingleLogResult } from './useSyncQueue';
import {
  downloadServiceLogPdf,
  extractApiError,
  extractBlobApiError,
  isAbortError,
  notifyServiceLog,
} from '../services/api';
import type { SignaturePadHandle } from '../components/SignaturePad';
import type { ActionFeedback } from '../components/log-detail/LogActionBar';

function buildSyncResultFeedback(
  result: SyncSingleLogResult,
  syncedText: string,
  localSavedPrefix: string
): ActionFeedback {
  if (result === 'synced') return { type: 'ok', text: syncedText };
  if (result === 'queued') {
    return {
      type: 'info',
      text: `${localSavedPrefix}. Hay una sincronización en curso; quedó en cola automática.`,
    };
  }
  if (result === 'offline') {
    return {
      type: 'info',
      text: `${localSavedPrefix}. Se sincronizará automáticamente al recuperar conexión.`,
    };
  }
  return { type: 'err', text: 'No se encontró la bitácora local para sincronizar.' };
}

interface UseLogDetailActionsParams {
  id: string | undefined;
  log: LocalServiceLog | null;
  syncSingleLog: (logId: string) => Promise<SyncSingleLogResult>;
  schedulePdfUrlRevoke: (url: string, delayMs?: number) => void;
  signPadRef: RefObject<SignaturePadHandle>;
}

export function useLogDetailActions({
  id,
  log,
  syncSingleLog,
  schedulePdfUrlRevoke,
  signPadRef,
}: UseLogDetailActionsParams) {
  const pdfAbortRef = useRef<AbortController | null>(null);

  // Guards síncronos anti doble envío activados antes del primer await (Fase 1)
  const pdfActionRef = useRef(false);
  const notifyActionRef = useRef(false);
  const syncActionRef = useRef(false);
  const logMutationRef = useRef(false);

  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [updatingLog, setUpdatingLog] = useState(false);
  const [actionMessage, setActionMessage] = useState<ActionFeedback | null>(null);

  // Abortar descarga PDF activa y limpiar mensajes al cambiar :id
  useEffect(() => {
    pdfAbortRef.current?.abort();
    pdfAbortRef.current = null;
    pdfActionRef.current = false;
    setDownloadingPdf(false);
    setActionMessage(null);
  }, [id]);

  // Abortar descarga PDF activa en desmontaje
  useEffect(() => {
    return () => {
      pdfAbortRef.current?.abort();
      pdfAbortRef.current = null;
    };
  }, []);

  const isMutating = () => logMutationRef.current;

  const downloadPdf = async () => {
    if (!log || pdfActionRef.current) return;
    pdfActionRef.current = true;
    setActionMessage(null);
    setDownloadingPdf(true);

    pdfAbortRef.current?.abort();
    const controller = new AbortController();
    pdfAbortRef.current = controller;

    try {
      const pdfBlob = await downloadServiceLogPdf(log.id, controller.signal);
      if (controller.signal.aborted) return;

      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = url;
      const correlativeLabel = log.correlative
        ? String(log.correlative).padStart(4, '0')
        : log.id.slice(0, 8);
      link.download = `trazix_acta_${correlativeLabel}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      schedulePdfUrlRevoke(url, 10_000);
      setActionMessage({ type: 'ok', text: 'Acta PDF descargada correctamente.' });
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return;
      const message = await extractBlobApiError(err, 'No se pudo descargar el PDF.');
      if (controller.signal.aborted) return;
      setActionMessage({ type: 'err', text: message });
    } finally {
      if (pdfAbortRef.current === controller) pdfAbortRef.current = null;
      pdfActionRef.current = false;
      setDownloadingPdf(false);
    }
  };

  const sendReportEmail = async (
    recipientEmail: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!log || notifyActionRef.current) return { ok: false };
    notifyActionRef.current = true;
    setActionMessage(null);
    setSendingEmail(true);
    try {
      await notifyServiceLog(log.id, recipientEmail);
      setActionMessage({
        type: 'ok',
        text: `Envío de reporte encolado para ${recipientEmail}.`,
      });
      return { ok: true };
    } catch (err) {
      const errorMsg = extractApiError(err, 'No se pudo encolar la notificación.');
      setActionMessage({ type: 'err', text: errorMsg });
      return { ok: false, error: errorMsg };
    } finally {
      notifyActionRef.current = false;
      setSendingEmail(false);
    }
  };

  const retrySync = async () => {
    if (!log || syncActionRef.current) return;
    syncActionRef.current = true;
    setActionMessage(null);
    try {
      const result = await syncSingleLog(log.id);
      if (result === 'synced') {
        setActionMessage({ type: 'ok', text: 'Bitácora sincronizada con el servidor.' });
      } else if (result === 'queued') {
        setActionMessage({
          type: 'info',
          text: 'Hay una sincronización en curso; esta bitácora quedó en cola y se subirá enseguida.',
        });
      } else if (result === 'offline') {
        setActionMessage({
          type: 'info',
          text: 'Sin conexión a internet. Se sincronizará automáticamente al reconectar.',
        });
      } else {
        setActionMessage({ type: 'err', text: 'No se encontró la bitácora en caché local.' });
      }
    } catch (err) {
      setActionMessage({
        type: 'err',
        text: extractApiError(err, 'No se pudo sincronizar la bitácora.'),
      });
    } finally {
      syncActionRef.current = false;
    }
  };

  const saveEdit = async (findings: string, workDone: string): Promise<boolean> => {
    if (!log || logMutationRef.current) return false;
    logMutationRef.current = true;
    setUpdatingLog(true);
    setActionMessage(null);

    try {
      const now = new Date().toISOString();
      try {
        await db.serviceLogs.put({
          ...log,
          findings: findings.trim(),
          workDone: workDone.trim(),
          syncStatus: 'PENDING',
          syncError: null,
          updatedAt: now,
        });
      } catch (localErr) {
        setActionMessage({
          type: 'err',
          text: extractApiError(localErr, 'No se pudieron guardar los cambios en el dispositivo.'),
        });
        return false;
      }

      if (navigator.onLine) {
        try {
          const syncResult = await syncSingleLog(log.id);
          setActionMessage(
            buildSyncResultFeedback(
              syncResult,
              'Cambios guardados y sincronizados.',
              'Cambios guardados en este dispositivo'
            )
          );
        } catch (syncErr) {
          setActionMessage({
            type: 'err',
            text: `Cambios guardados en este dispositivo, pero falló la subida al servidor: ${extractApiError(
              syncErr,
              'Error de red.'
            )}`,
          });
        }
      } else {
        setActionMessage({
          type: 'info',
          text: 'Cambios guardados en este dispositivo. Se sincronizarán automáticamente al recuperar conexión.',
        });
      }
      return true;
    } finally {
      logMutationRef.current = false;
      setUpdatingLog(false);
    }
  };

  const saveSignature = async (
    signedByName: string,
    fallbackBlob: Blob | null
  ): Promise<{ saved: boolean; missingName: boolean; missingStroke: boolean }> => {
    if (!log || logMutationRef.current) {
      return { saved: false, missingName: false, missingStroke: false };
    }

    const trimmedName = signedByName.trim();
    // Guard síncrono activado ANTES del primer await (flushSignature)
    logMutationRef.current = true;
    setUpdatingLog(true);
    setActionMessage(null);

    try {
      const resolvedBlob = signPadRef.current
        ? await signPadRef.current.flushSignature()
        : fallbackBlob;

      const missingName = !trimmedName;
      const missingStroke = !resolvedBlob;
      if (missingName || missingStroke) {
        return { saved: false, missingName, missingStroke };
      }

      const now = new Date().toISOString();
      try {
        await db.serviceLogs.put({
          ...log,
          signatureBlob: resolvedBlob,
          signedByName: trimmedName,
          signatureUploaded: false,
          status: 'SIGNED',
          finishedAt: log.finishedAt || now,
          syncStatus: 'PENDING',
          syncError: null,
          updatedAt: now,
        });
      } catch (localErr) {
        setActionMessage({
          type: 'err',
          text: extractApiError(localErr, 'No se pudo guardar la firma en el dispositivo.'),
        });
        return { saved: false, missingName: false, missingStroke: false };
      }

      if (navigator.onLine) {
        try {
          const syncResult = await syncSingleLog(log.id);
          setActionMessage(
            buildSyncResultFeedback(
              syncResult,
              'Firma registrada y sincronizada correctamente.',
              'Firma guardada en este dispositivo'
            )
          );
        } catch (syncErr) {
          setActionMessage({
            type: 'err',
            text: `Firma guardada en este dispositivo, pero falló la subida al servidor: ${extractApiError(
              syncErr,
              'Error de red.'
            )}`,
          });
        }
      } else {
        setActionMessage({
          type: 'info',
          text: 'Firma guardada en este dispositivo. Se subirá automáticamente al reconectar.',
        });
      }
      return { saved: true, missingName: false, missingStroke: false };
    } finally {
      logMutationRef.current = false;
      setUpdatingLog(false);
    }
  };

  const closeLog = async (): Promise<{ ok: boolean; error?: string }> => {
    if (!log || logMutationRef.current) return { ok: false };
    logMutationRef.current = true;
    setUpdatingLog(true);
    setActionMessage(null);

    try {
      const now = new Date().toISOString();
      try {
        await db.serviceLogs.put({
          ...log,
          status: 'CLOSED',
          finishedAt: log.finishedAt || now,
          syncStatus: 'PENDING',
          syncError: null,
          updatedAt: now,
        });
      } catch (localErr) {
        const errorMsg = extractApiError(
          localErr,
          'No se pudo cerrar la bitácora en el dispositivo.'
        );
        setActionMessage({ type: 'err', text: errorMsg });
        return { ok: false, error: errorMsg };
      }

      if (navigator.onLine) {
        try {
          const syncResult = await syncSingleLog(log.id);
          setActionMessage(
            buildSyncResultFeedback(
              syncResult,
              'Bitácora cerrada y sincronizada correctamente.',
              'Bitácora marcada como cerrada en este dispositivo'
            )
          );
        } catch (syncErr) {
          setActionMessage({
            type: 'err',
            text: `Bitácora marcada como cerrada en este dispositivo, pero falló la subida al servidor: ${extractApiError(
              syncErr,
              'Error de red.'
            )}`,
          });
        }
      } else {
        setActionMessage({
          type: 'info',
          text: 'Bitácora marcada como cerrada en este dispositivo. Se sincronizará automáticamente al reconectar.',
        });
      }
      return { ok: true };
    } finally {
      logMutationRef.current = false;
      setUpdatingLog(false);
    }
  };

  const clearActionMessage = useCallback(() => {
    setActionMessage(null);
  }, []);

  return {
    downloadingPdf,
    sendingEmail,
    updatingLog,
    actionMessage,
    clearActionMessage,
    isMutating,
    downloadPdf,
    sendReportEmail,
    retrySync,
    saveEdit,
    saveSignature,
    closeLog,
  };
}
