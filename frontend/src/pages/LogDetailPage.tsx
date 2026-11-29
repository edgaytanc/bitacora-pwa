import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Camera,
  CheckCircle2,
  Circle,
  Clock,
  Cpu,
  Download,
  Edit3,
  FileText,
  Loader2,
  Lock,
  Mail,
  PenTool,
  RefreshCw,
  Save,
  UserCheck,
  X,
} from 'lucide-react';
import { db, type LocalServiceLog } from '../db/indexedDb';
import { useSync } from '../context/SyncContext';
import { useAuth } from '../context/AuthContext';
import {
  downloadServiceLogPdf,
  extractApiError,
  fetchServiceLogById,
  notifyServiceLog,
} from '../services/api';
import { PHOTO_TAG_LABELS, type PhotoTag } from '../types';
import { LogStatusBadge, ServiceTypeBadge } from '../components/StatusBadges';
import { SignaturePad } from '../components/SignaturePad';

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
  const { user, isAdmin } = useAuth();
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
  const [updatingLog, setUpdatingLog] = useState(false);

  // Edición y firma en sitio (offline-first)
  const [isEditing, setIsEditing] = useState(false);
  const [editFindings, setEditFindings] = useState('');
  const [editWorkDone, setEditWorkDone] = useState('');
  const [showSignPanel, setShowSignPanel] = useState(false);
  const [newSignedByName, setNewSignedByName] = useState('');
  const [newSignatureBlob, setNewSignatureBlob] = useState<Blob | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    url: string;
    tag: PhotoTag;
    caption: string;
  } | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Cerrar visor de foto con tecla Escape
  useEffect(() => {
    if (!lightboxPhoto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhoto(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhoto]);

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
          technicianId: remote.technician,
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
      setActionMessage({ type: 'ok', text: 'Acta PDF descargada correctamente.' });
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

  const canModifyLog = Boolean(
    log &&
      log.status !== 'CLOSED' &&
      (isAdmin || !log.technicianId || log.technicianId === user?.id)
  );

  const openEditMode = () => {
    if (!log) return;
    setEditFindings(log.findings);
    setEditWorkDone(log.workDone || '');
    setIsEditing(true);
    setShowSignPanel(false);
    setActionMessage(null);
  };

  const handleSaveEdit = async () => {
    if (!log) return;
    if (!editFindings.trim()) {
      setActionMessage({ type: 'err', text: 'El campo de diagnóstico / hallazgos es obligatorio.' });
      return;
    }
    setUpdatingLog(true);
    setActionMessage(null);
    try {
      const now = new Date().toISOString();
      await db.serviceLogs.put({
        ...log,
        findings: editFindings.trim(),
        workDone: editWorkDone.trim(),
        syncStatus: 'PENDING',
        syncError: null,
        updatedAt: now,
      });
      setIsEditing(false);
      if (navigator.onLine) {
        await syncSingleLog(log.id);
        setActionMessage({ type: 'ok', text: 'Cambios guardados y sincronizados.' });
      } else {
        setActionMessage({
          type: 'ok',
          text: 'Cambios guardados en local. Se sincronizarán al recuperar conexión.',
        });
      }
    } catch (err) {
      setActionMessage({
        type: 'err',
        text: extractApiError(err, 'No se pudieron guardar los cambios.'),
      });
    } finally {
      setUpdatingLog(false);
    }
  };

  const handleSaveSignature = async () => {
    if (!log) return;
    if (!newSignatureBlob || !newSignedByName.trim()) {
      setActionMessage({
        type: 'err',
        text: 'Captura la firma e ingresa el nombre de quien firma.',
      });
      return;
    }
    setUpdatingLog(true);
    setActionMessage(null);
    try {
      const now = new Date().toISOString();
      await db.serviceLogs.put({
        ...log,
        signatureBlob: newSignatureBlob,
        signedByName: newSignedByName.trim(),
        signatureUploaded: false,
        status: 'SIGNED',
        finishedAt: log.finishedAt || now,
        syncStatus: 'PENDING',
        syncError: null,
        updatedAt: now,
      });
      setShowSignPanel(false);
      setNewSignatureBlob(null);
      if (navigator.onLine) {
        await syncSingleLog(log.id);
        setActionMessage({ type: 'ok', text: 'Firma registrada y sincronizada correctamente.' });
      } else {
        setActionMessage({
          type: 'ok',
          text: 'Firma guardada en local. Se subirá automáticamente al reconectar.',
        });
      }
    } catch (err) {
      setActionMessage({
        type: 'err',
        text: extractApiError(err, 'No se pudo guardar la firma.'),
      });
    } finally {
      setUpdatingLog(false);
    }
  };

  const handleCloseLog = async () => {
    if (!log) return;
    setUpdatingLog(true);
    setActionMessage(null);
    try {
      const now = new Date().toISOString();
      await db.serviceLogs.put({
        ...log,
        status: 'CLOSED',
        finishedAt: log.finishedAt || now,
        syncStatus: 'PENDING',
        syncError: null,
        updatedAt: now,
      });
      if (navigator.onLine) {
        await syncSingleLog(log.id);
        setActionMessage({ type: 'ok', text: 'Bitácora cerrada y sincronizada correctamente.' });
      } else {
        setActionMessage({
          type: 'ok',
          text: 'Bitácora marcada como cerrada en local. Se sincronizará al reconectar.',
        });
      }
    } catch (err) {
      setActionMessage({
        type: 'err',
        text: extractApiError(err, 'No se pudo cerrar la bitácora.'),
      });
    } finally {
      setUpdatingLog(false);
    }
  };

  if (loadingRemote && !log) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="surface-card animate-pulse space-y-4 p-6">
          <div className="h-5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-7 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-24 w-full rounded-xl bg-slate-100 dark:bg-slate-800/70" />
        </div>
      </div>
    );
  }

  if (!log) {
    return (
      <div className="surface-card mx-auto max-w-lg space-y-4 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
          <FileText className="h-6 w-6" />
        </div>
        <div>
          <p className="text-base font-bold text-slate-900 dark:text-white">
            Bitácora no encontrada
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            El registro no existe en caché local o requiere conexión para consultarse.
          </p>
        </div>
        <button type="button" onClick={() => navigate('/')} className="btn-primary">
          <ArrowLeft className="h-4 w-4" />
          Volver al tablero
        </button>
      </div>
    );
  }

  const isSynced = log.syncStatus === 'SYNCED';
  const checkedCount = (log.checklist || []).filter((i) => i.checked).length;
  const totalChecklist = (log.checklist || []).length;
  const checklistPct =
    totalChecklist > 0 ? Math.round((checkedCount / totalChecklist) * 100) : 0;

  const equipmentEntries = [
    { label: 'Marca', value: log.equipmentInfo?.brand },
    { label: 'Modelo', value: log.equipmentInfo?.model },
    { label: 'Serie', value: log.equipmentInfo?.serial, mono: true },
    { label: 'Etiqueta / Activo', value: log.equipmentInfo?.asset_tag, mono: true },
    { label: 'Ubicación', value: log.equipmentInfo?.location },
  ].filter((entry) => Boolean(entry.value));

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Navegación superior y folio */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Bitácoras</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-indigo-500/10 px-2.5 py-1 font-mono text-xs font-bold text-indigo-700 ring-1 ring-indigo-500/20 dark:text-indigo-300">
            {log.correlative
              ? `Folio #${String(log.correlative).padStart(4, '0')}`
              : 'Pendiente de folio'}
          </span>
          <LogStatusBadge syncStatus={log.syncStatus} logStatus={log.status} />
        </div>
      </div>

      {/* Aviso de sincronización pendiente o con error */}
      {!isSynced && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-medium ring-1 ${
            log.syncStatus === 'ERROR'
              ? 'bg-rose-500/10 text-rose-800 ring-rose-500/30 dark:text-rose-200'
              : 'bg-amber-500/10 text-amber-900 ring-amber-500/30 dark:text-amber-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {log.syncStatus === 'ERROR' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            ) : (
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            )}
            <div>
              <p className="font-bold">
                {log.syncStatus === 'ERROR'
                  ? 'Error al sincronizar esta bitácora'
                  : 'Guardada localmente (pendiente de subir al servidor)'}
              </p>
              {log.syncError && <p className="mt-0.5 opacity-90">{log.syncError}</p>}
            </div>
          </div>

          {isOnline && (
            <button
              type="button"
              onClick={() => void handleRetrySync()}
              disabled={isSyncing}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              Reintentar ahora
            </button>
          )}
        </div>
      )}

      {actionMessage && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-xs font-semibold ring-1 ${
            actionMessage.type === 'ok'
              ? 'bg-emerald-500/10 text-emerald-800 ring-emerald-500/30 dark:text-emerald-300'
              : 'bg-rose-500/10 text-rose-700 ring-rose-500/30 dark:text-rose-300'
          }`}
        >
          {actionMessage.text}
        </div>
      )}

      {/* Barra de acciones principales: Acta PDF, Notificación y Operación (editar/firmar/cerrar) */}
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => void handleDownloadPdf()}
          disabled={!isSynced || !isOnline || downloadingPdf}
          title={
            !isSynced
              ? 'Sincroniza la bitácora primero para generar el Acta PDF'
              : !isOnline
                ? 'Requiere conexión a internet'
                : 'Descargar Acta PDF oficial'
          }
          className="btn-primary flex-1 sm:flex-none sm:px-5"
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
          className="btn-secondary"
        >
          {sendingEmail ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Mail className="h-4 w-4" />
          )}
          <span>Enviar reporte</span>
        </button>

        {canModifyLog && (
          <>
            <button
              type="button"
              onClick={openEditMode}
              disabled={updatingLog}
              className="btn-secondary"
            >
              <Edit3 className="h-4 w-4" />
              <span>Editar</span>
            </button>

            {!signatureSrc && (
              <button
                type="button"
                onClick={() => {
                  setShowSignPanel((prev) => !prev);
                  setIsEditing(false);
                  setNewSignedByName(log.signedByName || '');
                }}
                disabled={updatingLog}
                className="btn-secondary"
              >
                <PenTool className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Firmar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCloseLog()}
              disabled={updatingLog}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
            >
              {updatingLog ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              <span>Cerrar bitácora</span>
            </button>
          </>
        )}
      </div>

      {/* Panel inline de edición offline-first */}
      {isEditing && canModifyLog && (
        <section className="surface-card space-y-4 border-indigo-200 p-5 dark:border-indigo-500/30">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Editar diagnóstico y trabajo realizado
            </h2>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="edit-findings"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Diagnóstico / Hallazgos *
              </label>
              <textarea
                id="edit-findings"
                rows={3}
                value={editFindings}
                onChange={(e) => setEditFindings(e.target.value)}
                className="field-input resize-y"
              />
            </div>

            <div>
              <label
                htmlFor="edit-work-done"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Trabajo realizado
              </label>
              <textarea
                id="edit-work-done"
                rows={3}
                value={editWorkDone}
                onChange={(e) => setEditWorkDone(e.target.value)}
                className="field-input resize-y"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              disabled={updatingLog}
              className="btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSaveEdit()}
              disabled={updatingLog}
              className="btn-primary"
            >
              {updatingLog ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>Guardar cambios</span>
            </button>
          </div>
        </section>
      )}

      {/* Panel inline de firma táctil */}
      {showSignPanel && canModifyLog && !signatureSrc && (
        <section className="surface-card space-y-4 border-emerald-200 p-5 dark:border-emerald-500/30">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Capturar firma de conformidad
            </h2>
            <button
              type="button"
              onClick={() => setShowSignPanel(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <SignaturePad
            signedByName={newSignedByName}
            onSignedByNameChange={setNewSignedByName}
            signatureBlob={newSignatureBlob}
            onSignatureChange={setNewSignatureBlob}
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSignPanel(false)}
              disabled={updatingLog}
              className="btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSaveSignature()}
              disabled={updatingLog}
              className="btn-primary"
            >
              {updatingLog ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenTool className="h-4 w-4" />}
              <span>Guardar firma</span>
            </button>
          </div>
        </section>
      )}

      {/* Contenido en dos columnas en escritorio */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Columna principal (ficha técnica) */}
        <article className="surface-card space-y-6 p-5 sm:p-6 lg:col-span-8">
          <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <ServiceTypeBadge type={log.serviceType} />
            </div>
            <h1 className="mt-2.5 text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {log.clientName}
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Iniciado el {formatDateTime(log.startedAt)}
              {log.technicianName ? ` · Técnico: ${log.technicianName}` : ''}
            </p>
          </div>

          {/* Datos del equipo */}
          {equipmentEntries.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Cpu className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                Equipo intervenido
              </h2>
              <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200/70 bg-slate-50/80 p-3.5 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-950/60">
                {equipmentEntries.map((item) => (
                  <div key={item.label} className="space-y-0.5">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {item.label}
                    </p>
                    <p
                      className={`text-xs font-bold text-slate-900 dark:text-slate-100 ${
                        item.mono ? 'font-mono' : ''
                      }`}
                    >
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Hallazgos y trabajo realizado */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/70 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/50">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Diagnóstico / Hallazgos
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                {log.findings}
              </p>
            </div>

            {log.workDone && (
              <div className="rounded-2xl border border-slate-200/70 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Trabajo realizado
                </h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {log.workDone}
                </p>
              </div>
            )}
          </div>

          {/* Checklist auditado */}
          {totalChecklist > 0 && (
            <div className="space-y-3 border-t border-slate-100 pt-5 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Checklist auditado
                </h2>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  {checkedCount}/{totalChecklist} ({checklistPct}%)
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${checklistPct}%` }}
                />
              </div>

              <ul className="space-y-2">
                {log.checklist.map((item, idx) => (
                  <li
                    key={`${item.label}-${idx}`}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm ${
                      item.checked
                        ? 'bg-emerald-500/5 text-slate-900 dark:text-slate-100'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {item.checked ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" />
                    )}
                    <span className={item.checked ? 'font-medium' : 'line-through'}>
                      {item.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Galería de evidencia fotográfica */}
          {displayPhotos.length > 0 && (
            <div className="space-y-3 border-t border-slate-100 pt-5 dark:border-slate-800">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Camera className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Evidencia fotográfica ({displayPhotos.length})
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {displayPhotos.map((photo) => (
                  <figure
                    key={photo.id}
                    className="group overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-50 transition-all hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxPhoto(photo)}
                      className="relative block aspect-[4/3] w-full overflow-hidden bg-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <img
                        src={photo.url}
                        alt={photo.caption || PHOTO_TAG_LABELS[photo.tag]}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                      <span className="absolute left-2 top-2 rounded-md bg-slate-950/75 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                        {PHOTO_TAG_LABELS[photo.tag]}
                      </span>
                    </button>
                    {photo.caption && (
                      <figcaption className="p-2.5 text-xs text-slate-600 dark:text-slate-300">
                        {photo.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            </div>
          )}

          {/* Firma de conformidad */}
          {(signatureSrc || log.signedByName) && (
            <div className="space-y-3 border-t border-slate-100 pt-5 dark:border-slate-800">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <PenTool className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Firma de conformidad
              </h2>
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-950/60">
                {signatureSrc && (
                  <div className="bg-white p-4 text-center">
                    <img
                      src={signatureSrc}
                      alt="Firma del cliente"
                      className="mx-auto max-h-36 object-contain"
                    />
                  </div>
                )}
                {log.signedByName && (
                  <div className="border-t border-slate-200/80 px-4 py-2.5 text-center dark:border-slate-800">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {log.signedByName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Recibió de conformidad
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </article>

        {/* Columna lateral: Auditoría y trazabilidad */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="surface-card space-y-4 p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <CalendarClock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Trazabilidad del Servicio
            </h2>

            <dl className="space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">Inicio</dt>
                <dd className="text-right font-semibold text-slate-900 dark:text-slate-100">
                  {formatDateTime(log.startedAt)}
                </dd>
              </div>

              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">Finalización</dt>
                <dd className="text-right font-semibold text-slate-900 dark:text-slate-100">
                  {formatDateTime(log.finishedAt)}
                </dd>
              </div>

              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">Sincronización</dt>
                <dd className="text-right font-semibold text-slate-900 dark:text-slate-100">
                  {formatDateTime(log.syncedAt)}
                </dd>
              </div>

              {log.technicianName && (
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
                  <dt className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <UserCheck className="h-3.5 w-3.5" />
                    Técnico
                  </dt>
                  <dd className="text-right font-semibold text-slate-900 dark:text-slate-100">
                    {log.technicianName}
                  </dd>
                </div>
              )}

              <div className="space-y-1">
                <dt className="text-slate-500 dark:text-slate-400">UUID del registro</dt>
                <dd className="break-all rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:bg-slate-950 dark:text-slate-300">
                  {log.id}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      {/* Modal lightbox para inspección de evidencia fotográfica */}
      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada de evidencia fotográfica"
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Cerrar vista ampliada"
              className="absolute right-3 top-3 z-10 rounded-full bg-slate-950/80 p-2 text-white transition hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.caption || PHOTO_TAG_LABELS[lightboxPhoto.tag]}
              className="max-h-[75vh] w-full bg-black object-contain"
            />
            <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs text-slate-200">
              <span className="font-bold text-indigo-300">
                {PHOTO_TAG_LABELS[lightboxPhoto.tag]}
              </span>
              {lightboxPhoto.caption && <span className="truncate">{lightboxPhoto.caption}</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
