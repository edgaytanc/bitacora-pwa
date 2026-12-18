import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { useSync } from '../context/SyncContext';
import { useAuth } from '../context/AuthContext';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { useLogDetail } from '../hooks/useLogDetail';
import { useLogDetailActions } from '../hooks/useLogDetailActions';
import type { SignaturePadHandle } from '../components/SignaturePad';
import { LogDetailSkeleton } from '../components/log-detail/LogDetailSkeleton';
import { LogDetailEmptyStates } from '../components/log-detail/LogDetailEmptyStates';
import { LogDetailHeader } from '../components/log-detail/LogDetailHeader';
import { LogSyncBanner } from '../components/log-detail/LogSyncBanner';
import { LogActionBar } from '../components/log-detail/LogActionBar';
import { LogEditPanel } from '../components/log-detail/LogEditPanel';
import { LogTechnicalSummary } from '../components/log-detail/LogTechnicalSummary';
import { LogPhotoGallery } from '../components/log-detail/LogPhotoGallery';
import { LogSignatureSection } from '../components/log-detail/LogSignatureSection';
import { LogAuditSidebar } from '../components/log-detail/LogAuditSidebar';
import { PhotoLightboxModal } from '../components/log-detail/PhotoLightboxModal';
import { CloseLogConfirmModal } from '../components/log-detail/CloseLogConfirmModal';
import { NotifyReportModal } from '../components/log-detail/NotifyReportModal';

export function LogDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const routeLocation = useLocation();
  const { user, isAdmin } = useAuth();
  const { isOnline, isSyncing, syncSingleLog } = useSync();

  const {
    viewState,
    log,
    clientContactEmail,
    displayPhotos,
    signatureSrc,
    remoteError,
    retryLoad,
    schedulePdfUrlRevoke,
  } = useLogDetail(id, isOnline);

  const editPanelRef = useRef<HTMLDivElement | null>(null);
  const signPadRef = useRef<SignaturePadHandle | null>(null);
  const signSectionRef = useRef<HTMLDivElement | null>(null);
  const signNameInputRef = useRef<HTMLInputElement | null>(null);

  const actions = useLogDetailActions({
    id,
    log,
    syncSingleLog,
    schedulePdfUrlRevoke,
    signPadRef,
  });
  const { clearActionMessage } = actions;

  const initialNavState = routeLocation.state as {
    justSaved?: boolean;
    savedOffline?: boolean;
  } | null;
  const [showJustSavedBanner, setShowJustSavedBanner] = useState(() =>
    Boolean(initialNavState?.justSaved)
  );
  const [savedOfflineInitial, setSavedOfflineInitial] = useState(() =>
    Boolean(initialNavState?.savedOffline)
  );

  // Estado de edición inline
  const [isEditing, setIsEditing] = useState(false);
  const [editFindings, setEditFindings] = useState('');
  const [editWorkDone, setEditWorkDone] = useState('');
  const [editFindingsError, setEditFindingsError] = useState<string | null>(null);
  const [pendingEditDiscard, setPendingEditDiscard] = useState<'close' | 'switch-to-sign' | null>(
    null
  );

  // Estado de firma diferida inline
  const [showSignPanel, setShowSignPanel] = useState(false);
  const [newSignedByName, setNewSignedByName] = useState('');
  const [newSignatureBlob, setNewSignatureBlob] = useState<Blob | null>(null);
  const [signNameError, setSignNameError] = useState<string | null>(null);
  const [signCanvasError, setSignCanvasError] = useState<string | null>(null);
  const [pendingSignDiscard, setPendingSignDiscard] = useState<'close' | 'switch-to-edit' | null>(
    null
  );

  // Estado de modales y lightbox indexado
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closeModalError, setCloseModalError] = useState<string | null>(null);
  const [notifyModalOpen, setNotifyModalOpen] = useState(false);
  const [notifyModalError, setNotifyModalError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxTriggerEl, setLightboxTriggerEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const state = routeLocation.state as { justSaved?: boolean; savedOffline?: boolean } | null;
    setShowJustSavedBanner(Boolean(state?.justSaved));
    setSavedOfflineInitial(Boolean(state?.savedOffline));
    setIsEditing(false);
    setEditFindings('');
    setEditWorkDone('');
    setEditFindingsError(null);
    setPendingEditDiscard(null);
    setShowSignPanel(false);
    setNewSignedByName('');
    setNewSignatureBlob(null);
    setSignNameError(null);
    setSignCanvasError(null);
    setPendingSignDiscard(null);
    setCloseModalOpen(false);
    setCloseModalError(null);
    setNotifyModalOpen(false);
    setNotifyModalError(null);
    setLightboxIndex(null);
    setLightboxTriggerEl(null);
  }, [id, routeLocation.state]);

  const handleBack = useCallback(() => {
    const historyIdx =
      typeof window !== 'undefined' &&
      window.history.state &&
      typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;
    if (historyIdx > 0) {
      navigate(-1);
    } else {
      navigate('/');
    }
  }, [navigate]);

  const isEditDirty = Boolean(
    log &&
      isEditing &&
      (editFindings.trim() !== (log.findings || '').trim() ||
        editWorkDone.trim() !== (log.workDone || '').trim())
  );

  const hasUnsavedSignature = Boolean(
    log &&
      showSignPanel &&
      (Boolean(newSignatureBlob) || newSignedByName.trim() !== (log.signedByName || '').trim())
  );

  const hasUnsavedWork = (isEditDirty || hasUnsavedSignature) && !actions.updatingLog;
  const blockerDialogRef = useRef<HTMLDivElement | null>(null);
  const keepEditingBtnRef = useRef<HTMLButtonElement | null>(null);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasUnsavedWork && currentLocation.pathname !== nextLocation.pathname
  );

  useDialogA11y({
    open: blocker.state === 'blocked',
    containerRef: blockerDialogRef,
    initialFocusRef: keepEditingBtnRef,
    onEscape: () => blocker.reset?.(),
  });

  useEffect(() => {
    if (!hasUnsavedWork) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedWork]);

  const activateEditPanel = useCallback(() => {
    if (!log) return;
    setEditFindings(log.findings);
    setEditWorkDone(log.workDone || '');
    setEditFindingsError(null);
    setPendingEditDiscard(null);
    setIsEditing(true);
    setShowSignPanel(false);
    setPendingSignDiscard(null);
    clearActionMessage();
  }, [log, clearActionMessage]);

  const activateSignPanel = useCallback(() => {
    if (!log) return;
    setNewSignedByName(log.signedByName || '');
    setNewSignatureBlob(null);
    setSignNameError(null);
    setSignCanvasError(null);
    setPendingSignDiscard(null);
    setShowSignPanel(true);
    setIsEditing(false);
    setPendingEditDiscard(null);
    clearActionMessage();
  }, [log, clearActionMessage]);

  const handleRequestOpenEdit = () => {
    if (!log || actions.isMutating()) return;
    if (showSignPanel && hasUnsavedSignature) {
      setPendingSignDiscard('switch-to-edit');
      signSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    activateEditPanel();
  };

  const handleRequestOpenSign = () => {
    if (!log || actions.isMutating()) return;
    if (isEditing && isEditDirty) {
      setPendingEditDiscard('switch-to-sign');
      editPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (showSignPanel) {
      signSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      signNameInputRef.current?.focus();
      return;
    }
    activateSignPanel();
  };

  const handleSaveEdit = async () => {
    if (!editFindings.trim()) {
      setEditFindingsError('El campo de diagnóstico / hallazgos es obligatorio.');
      return;
    }
    setEditFindingsError(null);
    const saved = await actions.saveEdit(editFindings, editWorkDone);
    if (saved) {
      setIsEditing(false);
      setPendingEditDiscard(null);
    }
  };

  const handleSaveSignature = async () => {
    const result = await actions.saveSignature(newSignedByName, newSignatureBlob);
    setSignNameError(
      result.missingName ? 'Ingresa el nombre completo de quien recibe o firma.' : null
    );
    setSignCanvasError(
      result.missingStroke
        ? 'Traza la firma de conformidad en el lienzo antes de guardar.'
        : null
    );
    if (result.saved) {
      setShowSignPanel(false);
      setPendingSignDiscard(null);
      setNewSignatureBlob(null);
    }
  };

  const handleConfirmClose = async () => {
    setCloseModalError(null);
    const result = await actions.closeLog();
    if (result.ok) {
      setCloseModalOpen(false);
      setIsEditing(false);
      setShowSignPanel(false);
    } else if (result.error) {
      setCloseModalError(result.error);
    }
  };

  const handleConfirmNotify = async (email: string) => {
    setNotifyModalError(null);
    const result = await actions.sendReportEmail(email);
    if (result.ok) {
      setNotifyModalOpen(false);
    } else if (result.error) {
      setNotifyModalError(result.error);
    }
  };

  if (viewState === 'loading') {
    return <LogDetailSkeleton />;
  }

  if (
    viewState === 'offline_uncached' ||
    viewState === 'network_error' ||
    viewState === 'not_found' ||
    !log
  ) {
    const kind =
      viewState === 'offline_uncached' || viewState === 'network_error'
        ? viewState
        : 'not_found';
    return (
      <LogDetailEmptyStates
        kind={kind}
        errorMessage={remoteError}
        onRetry={retryLoad}
        onBack={handleBack}
      />
    );
  }

  const isSynced = log.syncStatus === 'SYNCED';
  const hasSignature = Boolean(signatureSrc);
  const canModifyLog = Boolean(
    log.status !== 'CLOSED' && (isAdmin || !log.technicianId || log.technicianId === user?.id)
  );
  const checkedCount = (log.checklist || []).filter((item) => item.checked).length;
  const totalChecklist = (log.checklist || []).length;
  const checklistPct =
    totalChecklist > 0 ? Math.round((checkedCount / totalChecklist) * 100) : 0;
  const localPendingPhotoCount = displayPhotos.filter((photo) => photo.uploaded === false).length;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <LogDetailHeader
        log={log}
        hasSignature={hasSignature}
        checkedCount={checkedCount}
        totalChecklist={totalChecklist}
        checklistPct={checklistPct}
        photoCount={displayPhotos.length}
        localPendingPhotoCount={localPendingPhotoCount}
        onBack={handleBack}
      />

      <LogSyncBanner
        log={log}
        isOnline={isOnline}
        isSyncing={isSyncing}
        showJustSavedBanner={showJustSavedBanner}
        savedOfflineInitial={savedOfflineInitial}
        onDismissJustSaved={() => setShowJustSavedBanner(false)}
        onRetrySync={() => void actions.retrySync()}
      />

      <LogActionBar
        isSynced={isSynced}
        isOnline={isOnline}
        canModifyLog={canModifyLog}
        hasSignature={hasSignature}
        isEditing={isEditing}
        showSignPanel={showSignPanel}
        downloadingPdf={actions.downloadingPdf}
        sendingEmail={actions.sendingEmail}
        updatingLog={actions.updatingLog}
        actionMessage={actions.actionMessage}
        onDismissActionMessage={clearActionMessage}
        onDownloadPdf={() => void actions.downloadPdf()}
        onOpenNotifyModal={() => {
          setNotifyModalError(null);
          setNotifyModalOpen(true);
        }}
        onOpenEdit={handleRequestOpenEdit}
        onOpenSign={handleRequestOpenSign}
        onOpenCloseModal={() => {
          setCloseModalError(null);
          setCloseModalOpen(true);
        }}
      />

      {isEditing && canModifyLog && (
        <div ref={editPanelRef}>
          <LogEditPanel
            findings={editFindings}
            workDone={editWorkDone}
            isDirty={isEditDirty}
            isSaving={actions.updatingLog}
            findingsError={editFindingsError}
            pendingDiscardTarget={pendingEditDiscard}
            onFindingsChange={(value) => {
              setEditFindings(value);
              if (editFindingsError && value.trim()) setEditFindingsError(null);
            }}
            onWorkDoneChange={setEditWorkDone}
            onRequestCancel={() => {
              setIsEditing(false);
              setEditFindingsError(null);
              setPendingEditDiscard(null);
            }}
            onConfirmDiscard={() => {
              const target = pendingEditDiscard;
              setIsEditing(false);
              setEditFindingsError(null);
              setPendingEditDiscard(null);
              if (target === 'switch-to-sign') activateSignPanel();
            }}
            onKeepEditing={() => setPendingEditDiscard(null)}
            onSave={() => void handleSaveEdit()}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <article className="surface-card space-y-6 p-5 sm:p-6 lg:col-span-8">
          <LogTechnicalSummary
            log={log}
            checkedCount={checkedCount}
            totalChecklist={totalChecklist}
            checklistPct={checklistPct}
          />

          <LogPhotoGallery
            photos={displayPhotos}
            onSelectPhoto={(index, triggerEl) => {
              setLightboxTriggerEl(triggerEl);
              setLightboxIndex(index);
            }}
          />

          <LogSignatureSection
            signatureSrc={signatureSrc}
            signedByName={log.signedByName}
            canModifyLog={canModifyLog}
            showSignPanel={showSignPanel}
            isSaving={actions.updatingLog}
            newSignedByName={newSignedByName}
            newSignatureBlob={newSignatureBlob}
            hasUnsavedSignature={hasUnsavedSignature}
            nameError={signNameError}
            signatureError={signCanvasError}
            pendingDiscardTarget={pendingSignDiscard}
            signPadRef={signPadRef}
            sectionRef={signSectionRef}
            nameInputRef={signNameInputRef}
            onOpenSignPanel={handleRequestOpenSign}
            onSignedByNameChange={(name) => {
              setNewSignedByName(name);
              if (signNameError && name.trim()) setSignNameError(null);
            }}
            onSignatureBlobChange={(blob) => {
              setNewSignatureBlob(blob);
              if (signCanvasError && blob) setSignCanvasError(null);
            }}
            onRequestCancelSign={() => {
              setShowSignPanel(false);
              setNewSignatureBlob(null);
              setSignNameError(null);
              setSignCanvasError(null);
              setPendingSignDiscard(null);
            }}
            onConfirmDiscardSign={() => {
              const target = pendingSignDiscard;
              setShowSignPanel(false);
              setNewSignatureBlob(null);
              setSignNameError(null);
              setSignCanvasError(null);
              setPendingSignDiscard(null);
              if (target === 'switch-to-edit') activateEditPanel();
            }}
            onKeepSigning={() => setPendingSignDiscard(null)}
            onSaveSignature={() => void handleSaveSignature()}
          />
        </article>

        <LogAuditSidebar log={log} />
      </div>

      <PhotoLightboxModal
        photos={displayPhotos}
        activeIndex={lightboxIndex}
        returnFocusEl={lightboxTriggerEl}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />

      <CloseLogConfirmModal
        open={closeModalOpen}
        isClosing={actions.updatingLog}
        hasSignature={hasSignature}
        isOnline={isOnline}
        correlative={log.correlative}
        clientName={log.clientName}
        submitError={closeModalError}
        onCancel={() => {
          setCloseModalOpen(false);
          setCloseModalError(null);
        }}
        onConfirm={() => void handleConfirmClose()}
      />

      <NotifyReportModal
        open={notifyModalOpen}
        isSending={actions.sendingEmail}
        isOnline={isOnline}
        clientName={log.clientName}
        defaultEmail={clientContactEmail}
        correlative={log.correlative}
        submitError={notifyModalError}
        onCancel={() => {
          setNotifyModalOpen(false);
          setNotifyModalError(null);
        }}
        onConfirm={(email) => void handleConfirmNotify(email)}
      />

      {/* Modal de confirmación por edición o firma sin guardar (MED-12) */}
      {blocker.state === 'blocked' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="log-unsaved-changes-title"
            onClick={() => blocker.reset?.()}
            className="fixed inset-0 z-modal flex items-center justify-center bg-scrim/50 p-4 backdrop-blur-[1px]"
          >
            <div
              ref={blockerDialogRef}
              tabIndex={-1}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-card border border-rule-2 bg-paper-2 p-5 text-ink focus:outline-none"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-accent/40 bg-accent-soft text-accent">
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <div>
                  <h2
                    id="log-unsaved-changes-title"
                    className="max-w-none text-base font-medium text-ink"
                  >
                    Tienes cambios sin guardar
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {hasUnsavedSignature
                      ? 'Tienes una firma diferida sin guardar en esta bitácora. Si sales ahora, deberás recabarla nuevamente.'
                      : 'Tienes ediciones pendientes en el diagnóstico o trabajo realizado. Si sales ahora, esos cambios se perderán.'}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-rule pt-4">
                <button
                  ref={keepEditingBtnRef}
                  type="button"
                  onClick={() => blocker.reset?.()}
                  className="btn-primary"
                >
                  Seguir aquí
                </button>
                <button
                  type="button"
                  onClick={() => blocker.proceed?.()}
                  className="btn-secondary"
                >
                  Salir sin guardar
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
