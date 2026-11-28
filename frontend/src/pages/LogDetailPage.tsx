import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  Loader2,
  Mail,
  PenTool,
  RefreshCw,
} from 'lucide-react';
import { db, type LocalServiceLog } from '../db/indexedDb';
import { useSync } from '../context/SyncContext';
import {
  downloadServiceLogPdf,
  extractApiError,
  fetchServiceLogById,
  notifyServiceLog,
} from '../services/api';
import {
  LOG_STATUS_LABELS,
  PHOTO_TAG_LABELS,
  SERVICE_TYPE_LABELS,
  type PhotoTag,
} from '../types';

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function LogDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isOnline, isSyncing, syncSingleLog } = useSync();

  const localLog = useLiveQuery(
    () => (id ? db.serviceLogs.get(id) : undefined),
    [id]
  );

  const localPhotos = useLiveQuery(
    () => (id ? db.servicePhotos.where('serviceLogId').equals(id).sortBy('createdAt') : []),
    [id],
    []
  );

  const [fallbackLog, setFallbackLog] = useState<LocalServiceLog | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Si la bitácora no está en IndexedDB aún y hay red, cargarla desde la API
  useEffect(() => {
    if (!id || localLog !== undefined || !navigator.onLine) return;
    let cancelled = false;
    setLoadingRemote(true);

    fetchServiceLogById(id)
      .then((remote) => {
        if (cancelled) return;
        const mapped: LocalServiceLog = {
          id: remote.id,
          correlative: remote.correlative,
          clientId: remote.client,
          clientName: remote.client_name,
          technicianName: remote.technician_name,
          serviceType: remote.service_type,
          equipmentInfo: remote.equipment_info || {},
          checklist: remote.checklist || [],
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
        setFallbackLog(mapped);
        void db.serviceLogs.put(mapped);
      })
      .catch(() => {
        // Ignorar si no existe o falló red
      })
      .finally(() => {
        if (!cancelled) setLoadingRemote(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, localLog]);

  const log = localLog ?? fallbackLog;

  // Generar ObjectURLs para fotos y firma almacenadas como Blob en IndexedDB
  const localPhotoUrls = useMemo(
    () =>
      localPhotos.map((p) => ({
        id: p.id,
        url: URL.createObjectURL(p.blob),
        tag: p.tag,
        caption: p.caption,
      })),
    [localPhotos]
  );

  useEffect(() => {
    return () => {
      localPhotoUrls.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [localPhotoUrls]);

  const localSignatureUrl = useMemo(
    () => (log?.signatureBlob ? URL.createObjectURL(log.signatureBlob) : null),
    [log?.signatureBlob]
  );

  useEffect(() => {
    return () => {
      if (localSignatureUrl) URL.revokeObjectURL(localSignatureUrl);
    };
  }, [localSignatureUrl]);

  const displayPhotos: { id: string; url: string; tag: PhotoTag; caption: string }[] = useMemo(() => {
    if (localPhotoUrls.length > 0) return localPhotoUrls;
    return (log?.remotePhotos || []).map((p) => ({
      id: p.id,
      url: p.image,
      tag: p.tag,
      caption: p.caption,
    }));
  }, [localPhotoUrls, log?.remotePhotos]);

  const signatureSrc = localSignatureUrl || log?.signatureUrl || null;

  const handleDownloadPdf = async () => {
    if (!log) return;
    setActionMessage(null);
    setDownloadingPdf(true);
    try {
      const pdfBlob = await downloadServiceLogPdf(log.id);
      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = url;
      const correlativeLabel = log.correlative
        ? String(log.correlative).padStart(4, '0')
        : log.id.slice(0, 8);
      link.download = `bitacora_${correlativeLabel}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setActionMessage({ type: 'ok', text: 'PDF descargado correctamente.' });
    } catch (err) {
      setActionMessage({
        type: 'err',
        text: extractApiError(err, 'No se pudo descargar el PDF.'),
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleNotify = async () => {
    if (!log) return;
    setActionMessage(null);
    setSendingEmail(true);
    try {
      await notifyServiceLog(log.id);
      setActionMessage({
        type: 'ok',
        text: 'Envío de reporte encolado correctamente.',
      });
    } catch (err) {
      setActionMessage({
        type: 'err',
        text: extractApiError(err, 'No se pudo encolar la notificación.'),
      });
    } finally {
      setSendingEmail(false);
    }
  };

  const handleRetrySync = async () => {
    if (!log) return;
    setActionMessage(null);
    try {
      await syncSingleLog(log.id);
      setActionMessage({ type: 'ok', text: 'Bitácora sincronizada con el servidor.' });
    } catch (err) {
      setActionMessage({
        type: 'err',
        text: extractApiError(err, 'No se pudo sincronizar la bitácora.'),
      });
    }
  };

  if (loadingRemote && !log) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        <p className="mt-2 text-sm font-medium">Cargando bitácora...</p>
      </div>
    );
  }

  if (!log) {
    return (
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-sm font-bold text-slate-800">Bitácora no encontrada</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al inicio
        </button>
      </div>
    );
  }

  const isSynced = log.syncStatus === 'SYNCED';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1 text-sm font-bold text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Bitácoras
        </button>

        <span className="text-xs font-extrabold text-blue-700">
          {log.correlative ? `Folio #${log.correlative}` : 'Pendiente de folio'}
        </span>
      </div>

      {/* Estado de sincronización */}
      {!isSynced && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-3 text-xs font-medium ring-1 ${
            log.syncStatus === 'ERROR'
              ? 'bg-red-50 text-red-800 ring-red-200'
              : 'bg-amber-50 text-amber-900 ring-amber-200'
          }`}
        >
          <div className="flex items-start gap-2">
            {log.syncStatus === 'ERROR' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div>
              <p className="font-bold">
                {log.syncStatus === 'ERROR'
                  ? 'Error al sincronizar esta bitácora'
                  : 'Guardada localmente (pendiente de subir)'}
              </p>
              {log.syncError && <p className="mt-0.5">{log.syncError}</p>}
            </div>
          </div>

          {isOnline && (
            <button
              type="button"
              onClick={() => void handleRetrySync()}
              disabled={isSyncing}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              Reintentar
            </button>
          )}
        </div>
      )}

      {actionMessage && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold ring-1 ${
            actionMessage.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
              : 'bg-red-50 text-red-700 ring-red-200'
          }`}
        >
          {actionMessage.text}
        </div>
      )}

      {/* Acciones PDF y Notificación */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void handleDownloadPdf()}
          disabled={!isSynced || !isOnline || downloadingPdf}
          title={
            !isSynced
              ? 'Sincroniza la bitácora primero para generar el PDF'
              : !isOnline
                ? 'Requiere conexión a internet'
                : 'Descargar PDF oficial'
          }
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          {downloadingPdf ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          <span>Descargar Acta PDF</span>
        </button>

        <button
          type="button"
          onClick={() => void handleNotify()}
          disabled={!isSynced || !isOnline || sendingEmail}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sendingEmail ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Mail className="h-4 w-4" />
          )}
          <span>Enviar</span>
        </button>
      </div>

      {/* Tarjeta principal de resumen */}
      <article className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
              {SERVICE_TYPE_LABELS[log.serviceType]}
            </span>
            <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
              {LOG_STATUS_LABELS[log.status]}
            </span>
          </div>
          <h1 className="mt-2 text-lg font-extrabold text-slate-900">{log.clientName}</h1>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            <span>Inicio: {formatDateTime(log.startedAt)}</span>
            {log.finishedAt && <span>Fin: {formatDateTime(log.finishedAt)}</span>}
            {log.technicianName && <span>Técnico: {log.technicianName}</span>}
          </div>
        </div>

        {/* Equipo */}
        {Object.values(log.equipmentInfo || {}).some(Boolean) && (
          <div className="space-y-1.5">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">Equipo</h2>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
              {log.equipmentInfo.brand && (
                <div>
                  <span className="text-slate-500">Marca:</span>{' '}
                  <strong className="text-slate-900">{log.equipmentInfo.brand}</strong>
                </div>
              )}
              {log.equipmentInfo.model && (
                <div>
                  <span className="text-slate-500">Modelo:</span>{' '}
                  <strong className="text-slate-900">{log.equipmentInfo.model}</strong>
                </div>
              )}
              {log.equipmentInfo.serial && (
                <div>
                  <span className="text-slate-500">Serie:</span>{' '}
                  <strong className="text-slate-900">{log.equipmentInfo.serial}</strong>
                </div>
              )}
              {log.equipmentInfo.location && (
                <div>
                  <span className="text-slate-500">Ubicación:</span>{' '}
                  <strong className="text-slate-900">{log.equipmentInfo.location}</strong>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Hallazgos y trabajo */}
        <div className="space-y-3">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Diagnóstico / Hallazgos
            </h2>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{log.findings}</p>
          </div>

          {log.workDone && (
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Trabajo realizado
              </h2>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{log.workDone}</p>
            </div>
          )}
        </div>

        {/* Checklist */}
        {log.checklist.length > 0 && (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">Checklist</h2>
            <ul className="space-y-1.5">
              {log.checklist.map((item, idx) => (
                <li key={`${item.label}-${idx}`} className="flex items-center gap-2 text-sm">
                  {item.checked ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-slate-300" />
                  )}
                  <span className={item.checked ? 'text-slate-900' : 'text-slate-400'}>
                    {item.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Evidencia fotográfica */}
        {displayPhotos.length > 0 && (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Evidencia fotográfica ({displayPhotos.length})
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {displayPhotos.map((photo) => (
                <figure
                  key={photo.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                >
                  <img
                    src={photo.url}
                    alt={photo.caption || PHOTO_TAG_LABELS[photo.tag]}
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <figcaption className="p-2 text-xs">
                    <span className="font-bold text-slate-800">{PHOTO_TAG_LABELS[photo.tag]}</span>
                    {photo.caption && <p className="mt-0.5 text-slate-600">{photo.caption}</p>}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        )}

        {/* Firma del cliente */}
        {(signatureSrc || log.signedByName) && (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
              <PenTool className="h-3.5 w-3.5" />
              Firma de conformidad
            </h2>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
              {signatureSrc && (
                <img
                  src={signatureSrc}
                  alt="Firma del cliente"
                  className="mx-auto max-h-32 object-contain"
                />
              )}
              {log.signedByName && (
                <p className="mt-2 border-t border-slate-200 pt-2 text-xs font-bold text-slate-800">
                  {log.signedByName}
                </p>
              )}
            </div>
          </div>
        )}
      </article>
    </div>
  );
}
