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
          assignmentId: remote.assignment ?? null,
          assignmentTitle: remote.assignment_title ?? null,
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
        <div className="surface-card space-y-4 p-6">
          <div className="h-5 w-32 animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none" />
          <div className="h-7 w-2/3 animate-pulse rounded-pill bg-paper-3 motion-reduce:animate-none" />
          <div className="h-24 w-full animate-pulse rounded-card bg-paper-3 motion-reduce:animate-none" />
        </div>
      </div>
    );
  }

  if (!log) {
    return (
      <div className="surface-card mx-auto max-w-lg space-y-4 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-pill bg-paper-3 text-muted">
          <FileText className="h-6 w-6" />
        </div>
        <div>
          <p className="text-base font-medium text-ink">
            Bitácora no encontrada
          </p>
          <p className="mt-1 text-xs text-muted">
            El registro no existe en caché local o requiere conexión para consultarse.
          </p>
        </div>
        <button type="button" onClick={() => navigate('/')} className="btn-primary whitespace-nowrap">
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
          className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-pill px-2.5 py-1.5 text-sm font-medium text-ink-2 transition-colors duration-micro hover:bg-paper-3 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Bitácoras</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-pill border border-cool/30 bg-cool-soft px-2.5 py-1 text-xs font-medium text-cool">
            {log.correlative ? (
              <>
                <span>Folio</span>
                <span className="measured">#{String(log.correlative).padStart(4, '0')}</span>
              </>
            ) : (
              <span>Pendiente de folio</span>
            )}
          </span>
          <LogStatusBadge syncStatus={log.syncStatus} logStatus={log.status} />
        </div>
      </div>

      {/* Franja técnica de metadatos (hoja de auditoría) */}
      <div className="panels grid-cols-2 sm:grid-cols-4">
        <div className="px-4 py-3">
          <p className="text-xs text-muted">Folio</p>
          <p className="mt-1 text-sm font-medium text-ink">
            {log.correlative ? (
              <span className="measured">#{String(log.correlative).padStart(4, '0')}</span>
            ) : (
              <span className="text-muted">Pendiente</span>
            )}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs text-muted">Inicio</p>
          <p className="measured mt-1 text-sm font-medium text-ink">
            {formatDateTime(log.startedAt)}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs text-muted">Checklist</p>
          <p className="measured mt-1 text-sm font-medium text-ink">
            {totalChecklist > 0 ? `${checkedCount}/${totalChecklist} (${checklistPct}%)` : '—'}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs text-muted">Evidencia</p>
          <p className="mt-1 text-sm font-medium text-ink">
            <span className="measured">{displayPhotos.length}</span>{' '}
            <span className="text-xs text-muted">
              {displayPhotos.length === 1 ? 'foto' : 'fotos'}
            </span>
          </p>
        </div>
      </div>

      {/* Aviso de sincronización pendiente o con error */}
      {!isSynced && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-3 text-xs ${
            log.syncStatus === 'ERROR'
              ? 'border-bad/30 bg-bad-soft text-bad'
              : 'border-accent/30 bg-accent-soft text-accent'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {log.syncStatus === 'ERROR' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
            ) : (
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            )}
            <div>
              <p className="font-medium">
                {log.syncStatus === 'ERROR'
                  ? 'Error al sincronizar esta bitácora'
                  : 'Guardada localmente (pendiente de subir al servidor)'}
              </p>
              {log.syncError && <p className="mt-0.5 text-ink-2">{log.syncError}</p>}
            </div>
          </div>

          {isOnline && (
            <button
              type="button"
              onClick={() => void handleRetrySync()}
              disabled={isSyncing}
              className="btn-primary whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin motion-reduce:animate-none' : ''}`}
              />
              <span>Reintentar ahora</span>
            </button>
          )}
        </div>
      )}

      {actionMessage && (
        <div
          role="status"
          className={`rounded-card border px-4 py-3 text-xs font-medium ${
            actionMessage.type === 'ok'
              ? 'border-ok/30 bg-ok-soft text-ok'
              : 'border-bad/30 bg-bad-soft text-bad'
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
          className="btn-primary flex-1 whitespace-nowrap sm:flex-none sm:px-5"
        >
          {downloadingPdf ? (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          <span>Descargar Acta PDF</span>
        </button>

        <button
          type="button"
          onClick={() => void handleNotify()}
          disabled={!isSynced || !isOnline || sendingEmail}
          className="btn-secondary whitespace-nowrap"
        >
          {sendingEmail ? (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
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
              className="btn-secondary whitespace-nowrap"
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
                className="btn-secondary whitespace-nowrap"
              >
                <PenTool className="h-4 w-4 text-ok" />
                <span>Firmar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCloseLog()}
              disabled={updatingLog}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 whitespace-nowrap rounded-pill border border-ok/40 bg-ok-soft px-4 py-2 text-sm font-medium text-ok transition-colors duration-micro hover:border-ok focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50"
            >
              {updatingLog ? (
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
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
        <section className="surface-card space-y-4 border-accent/40 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-ink">
              Editar diagnóstico y trabajo realizado
            </h2>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              aria-label="Cerrar edición"
              className="rounded-pill p-1.5 text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="edit-findings"
                className="mb-1.5 block text-xs font-medium text-ink-2"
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
                className="mb-1.5 block text-xs font-medium text-ink-2"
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
              className="btn-secondary whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSaveEdit()}
              disabled={updatingLog}
              className="btn-primary whitespace-nowrap"
            >
              {updatingLog ? (
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>Guardar cambios</span>
            </button>
          </div>
        </section>
      )}

      {/* Panel inline de firma táctil */}
      {showSignPanel && canModifyLog && !signatureSrc && (
        <section className="surface-card space-y-4 border-ok/40 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-ink">
              Capturar firma de conformidad
            </h2>
            <button
              type="button"
              onClick={() => setShowSignPanel(false)}
              aria-label="Cerrar panel de firma"
              className="rounded-pill p-1.5 text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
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
              className="btn-secondary whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSaveSignature()}
              disabled={updatingLog}
              className="btn-primary whitespace-nowrap"
            >
              {updatingLog ? (
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <PenTool className="h-4 w-4" />
              )}
              <span>Guardar firma</span>
            </button>
          </div>
        </section>
      )}

      {/* Contenido en dos columnas en escritorio */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Columna principal (ficha técnica) */}
        <article className="surface-card space-y-6 p-5 sm:p-6 lg:col-span-8">
          <div className="border-b border-rule pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <ServiceTypeBadge type={log.serviceType} />
              {log.assignmentTitle && (
                <span className="inline-flex items-center gap-1 rounded border border-cool/30 bg-cool-soft px-2 py-0.5 text-xs font-medium text-cool">
                  Asignación: {log.assignmentTitle}
                </span>
              )}
            </div>
            <h1 className="mt-2.5 text-xl font-medium tracking-[-0.02em] text-ink">
              {log.clientName}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              <span>
                Iniciado el{' '}
                <span className="measured text-ink-2">{formatDateTime(log.startedAt)}</span>
              </span>
              {log.technicianName && (
                <span>
                  Técnico: <span className="text-ink-2">{log.technicianName}</span>
                </span>
              )}
            </div>
          </div>

          {/* Datos del equipo */}
          {equipmentEntries.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <Cpu className="h-4 w-4 text-cool" />
                Equipo intervenido
              </h2>
              <div className="panels grid-cols-1 sm:grid-cols-2">
                {equipmentEntries.map((item) => (
                  <div key={item.label} className="space-y-0.5 px-3.5 py-2.5">
                    <p className="text-xs text-muted">{item.label}</p>
                    <p
                      className={`text-sm font-medium text-ink ${
                        item.mono ? 'measured' : ''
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
            <div className="rounded-pill bg-paper-3 p-4">
              <h2 className="text-sm font-medium text-ink">
                Diagnóstico / Hallazgos
              </h2>
              <p className="mt-2 max-w-[65ch] whitespace-pre-wrap text-sm leading-relaxed text-ink-2">
                {log.findings}
              </p>
            </div>

            {log.workDone && (
              <div className="rounded-pill bg-paper-3 p-4">
                <h2 className="text-sm font-medium text-ink">
                  Trabajo realizado
                </h2>
                <p className="mt-2 max-w-[65ch] whitespace-pre-wrap text-sm leading-relaxed text-ink-2">
                  {log.workDone}
                </p>
              </div>
            )}
          </div>

          {/* Checklist auditado */}
          {totalChecklist > 0 && (
            <div className="space-y-3 border-t border-rule pt-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium text-ink">
                  Checklist auditado
                </h2>
                <span className="measured rounded border border-ok/30 bg-ok-soft px-2 py-0.5 text-xs font-medium text-ok">
                  {checkedCount}/{totalChecklist} ({checklistPct}%)
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper-3">
                <div
                  className="h-full rounded-full bg-ok"
                  style={{ width: `${checklistPct}%` }}
                />
              </div>

              <ul className="space-y-1.5">
                {log.checklist.map((item, idx) => (
                  <li
                    key={`${item.label}-${idx}`}
                    className={`flex items-center gap-2.5 rounded-pill border px-3 py-2 text-sm ${
                      item.checked
                        ? 'border-rule bg-paper-3 text-ink'
                        : 'border-transparent text-muted'
                    }`}
                  >
                    {item.checked ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-rule-2" />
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
            <div className="space-y-3 border-t border-rule pt-5">
              <h2 className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <Camera className="h-4 w-4 text-accent" />
                <span>Evidencia fotográfica</span>
                <span className="measured text-xs text-muted">({displayPhotos.length})</span>
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {displayPhotos.map((photo) => (
                  <figure
                    key={photo.id}
                    className="overflow-hidden rounded-pill bg-paper-3 ring-1 ring-rule transition-colors duration-micro hover:ring-rule-2"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxPhoto(photo)}
                      className="relative block aspect-[4/3] w-full overflow-hidden bg-paper-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                      <img
                        src={photo.url}
                        alt={photo.caption || PHOTO_TAG_LABELS[photo.tag]}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute left-2 top-2 rounded border border-rule bg-paper-2/95 px-2 py-0.5 text-xs font-medium text-ink">
                        {PHOTO_TAG_LABELS[photo.tag]}
                      </span>
                    </button>
                    {photo.caption && (
                      <figcaption className="border-t border-rule bg-paper-2 p-2.5 text-xs text-ink-2">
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
            <div className="space-y-3 border-t border-rule pt-5">
              <h2 className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <PenTool className="h-4 w-4 text-ok" />
                Firma de conformidad
              </h2>
              <div className="overflow-hidden rounded-pill bg-paper-2 ring-1 ring-rule">
                {signatureSrc && (
                  <div className="bg-signature-canvas p-4 text-center">
                    <img
                      src={signatureSrc}
                      alt="Firma del cliente"
                      className="mx-auto max-h-36 object-contain"
                    />
                  </div>
                )}
                {log.signedByName && (
                  <div className="border-t border-rule bg-paper-2 px-4 py-2.5 text-center">
                    <p className="text-sm font-medium text-ink">
                      {log.signedByName}
                    </p>
                    <p className="text-xs text-muted">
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
            <h2 className="flex items-center gap-2 text-sm font-medium text-ink">
              <CalendarClock className="h-4 w-4 text-cool" />
              Trazabilidad del Servicio
            </h2>

            <dl className="space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2 border-b border-rule pb-2.5">
                <dt className="text-muted">Inicio</dt>
                <dd className="measured text-right font-medium text-ink">
                  {formatDateTime(log.startedAt)}
                </dd>
              </div>

              <div className="flex items-start justify-between gap-2 border-b border-rule pb-2.5">
                <dt className="text-muted">Finalización</dt>
                <dd className="measured text-right font-medium text-ink">
                  {formatDateTime(log.finishedAt)}
                </dd>
              </div>

              <div className="flex items-start justify-between gap-2 border-b border-rule pb-2.5">
                <dt className="text-muted">Sincronización</dt>
                <dd className="measured text-right font-medium text-ink">
                  {formatDateTime(log.syncedAt)}
                </dd>
              </div>

              {log.technicianName && (
                <div className="flex items-start justify-between gap-2 border-b border-rule pb-2.5">
                  <dt className="inline-flex items-center gap-1 text-muted">
                    <UserCheck className="h-3.5 w-3.5" />
                    Técnico
                  </dt>
                  <dd className="text-right font-medium text-ink">
                    {log.technicianName}
                  </dd>
                </div>
              )}

              <div className="space-y-1.5">
                <dt className="text-muted">UUID del registro</dt>
                <dd className="measured break-all rounded-pill border border-rule bg-paper-3 px-2.5 py-1.5 text-xs text-ink-2">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-paper/90 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="surface-card relative max-h-[90vh] w-full max-w-3xl overflow-hidden border-rule-2 bg-paper-2"
          >
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Cerrar vista ampliada"
              className="absolute right-3 top-3 z-10 rounded-pill border border-rule bg-paper-2/95 p-2 text-ink transition-colors duration-micro hover:border-rule-2 hover:bg-paper-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.caption || PHOTO_TAG_LABELS[lightboxPhoto.tag]}
              className="max-h-[75vh] w-full bg-paper-3 object-contain"
            />
            <div className="flex items-center justify-between gap-3 border-t border-rule bg-paper-2 px-4 py-3 text-xs">
              <span className="font-medium text-accent">
                {PHOTO_TAG_LABELS[lightboxPhoto.tag]}
              </span>
              {lightboxPhoto.caption && (
                <span className="truncate text-ink-2">{lightboxPhoto.caption}</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
