import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle } from 'lucide-react';
import { ClientFormModal } from '../components/ClientFormModal';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { useServiceLogWizard } from '../features/service-log-wizard/useServiceLogWizard';
import { WizardHeader } from '../features/service-log-wizard/WizardHeader';
import { ClientEquipmentStep } from '../features/service-log-wizard/ClientEquipmentStep';
import { ServiceChecklistStep } from '../features/service-log-wizard/ServiceChecklistStep';
import { EvidenceSignatureStep } from '../features/service-log-wizard/EvidenceSignatureStep';
import { WizardFooterBar } from '../features/service-log-wizard/WizardFooterBar';

export function NewServiceLogPage() {
  const wizard = useServiceLogWizard();
  const blockerDialogRef = useRef<HTMLDivElement | null>(null);
  const keepEditingBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogA11y({
    open: wizard.blocker.state === 'blocked',
    containerRef: blockerDialogRef,
    initialFocusRef: keepEditingBtnRef,
    onEscape: wizard.resetBlockedNavigation,
  });

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <WizardHeader
        step={wizard.step}
        saving={wizard.saving}
        isOnline={wizard.isOnline}
        linkedAssignment={wizard.linkedAssignment}
        assignmentLoadState={wizard.assignmentLoadState}
        retryingAssignment={wizard.retryingAssignment}
        assignmentSyncError={wizard.assignmentSyncError}
        isManualAssignment={wizard.isManualAssignment}
        draftRestoredAt={wizard.draftRestoredAt}
        error={wizard.error}
        onBack={wizard.handleBackNavigation}
        onGoToStep={wizard.goToStep}
        onDiscardDraft={() => void wizard.handleDiscardDraft()}
        onUnlinkManualAssignment={wizard.unlinkManualAssignment}
        onRetryAssignmentSync={() => void wizard.handleRetryAssignmentSync()}
        onContinueWithoutAssignment={wizard.handleContinueWithoutAssignment}
      />

      {wizard.step === 1 && (
        <ClientEquipmentStep
          isAdmin={wizard.isAdmin}
          isOnline={wizard.isOnline}
          linkedAssignment={wizard.linkedAssignment}
          pendingAssignments={wizard.pendingAssignments}
          onSelectPendingAssignment={wizard.selectPendingAssignment}
          clients={wizard.clients}
          filteredClients={wizard.filteredClients}
          clientSearch={wizard.clientSearch}
          onClientSearchChange={wizard.setClientSearch}
          selectedClient={wizard.selectedClient}
          onSelectClient={wizard.handleSelectClient}
          onClearClient={wizard.handleClearClient}
          loadingClients={wizard.loadingClients}
          clientsError={wizard.clientsError}
          onRefreshClients={() => void wizard.handleRefreshClients()}
          onOpenQuickClientModal={() => wizard.setQuickClientModalOpen(true)}
          clientError={wizard.fieldErrors.client}
          clientSectionRef={wizard.clientSectionRef}
          clientSearchInputRef={wizard.clientSearchInputRef}
          brand={wizard.brand}
          onBrandChange={wizard.setBrand}
          model={wizard.model}
          onModelChange={wizard.setModel}
          serial={wizard.serial}
          onSerialChange={wizard.setSerial}
          assetTag={wizard.assetTag}
          onAssetTagChange={wizard.setAssetTag}
          location={wizard.location}
          onLocationChange={wizard.setLocation}
        />
      )}

      {wizard.step === 2 && (
        <ServiceChecklistStep
          serviceType={wizard.serviceType}
          onServiceTypeChange={wizard.setServiceType}
          checklist={wizard.checklist}
          checkedCount={wizard.checkedCount}
          checklistProgress={wizard.checklistProgress}
          customChecklistText={wizard.customChecklistText}
          onCustomChecklistTextChange={wizard.setCustomChecklistText}
          onToggleChecklistItem={wizard.toggleChecklistItem}
          onToggleAllChecklist={wizard.toggleAllChecklist}
          onAddCustomChecklistItem={wizard.addCustomChecklistItem}
          onRemoveChecklistItem={wizard.removeChecklistItem}
          findings={wizard.findings}
          onFindingsChange={wizard.setFindings}
          findingsError={wizard.fieldErrors.findings}
          findingsRef={wizard.findingsRef}
          workDone={wizard.workDone}
          onWorkDoneChange={wizard.setWorkDone}
        />
      )}

      {wizard.step === 3 && (
        <EvidenceSignatureStep
          photos={wizard.photos}
          onPhotosChange={wizard.handlePhotosChange}
          signaturePadRef={wizard.signaturePadRef}
          signedByName={wizard.signedByName}
          onSignedByNameChange={wizard.setSignedByName}
          signatureBlob={wizard.signatureBlob}
          onSignatureChange={wizard.handleSignatureChange}
          signedByNameError={wizard.fieldErrors.signedByName}
          signedByNameRef={wizard.signedByNameRef}
          clientName={wizard.selectedClient?.name}
          serviceType={wizard.serviceType}
          checkedCount={wizard.checkedCount}
          checklistTotal={wizard.checklist.length}
          isOnline={wizard.isOnline}
        />
      )}

      <WizardFooterBar
        step={wizard.step}
        saving={wizard.saving}
        isOnline={wizard.isOnline}
        onPrev={() => wizard.goToStep((wizard.step - 1) as 1 | 2)}
        onNext={() => wizard.goToStep((wizard.step + 1) as 2 | 3)}
        onSave={() => void wizard.handleSave()}
      />

      {/* Modal de confirmación por cambios sin guardar (useBlocker) montado en portal (HIGH-17) */}
      {wizard.blocker.state === 'blocked' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="unsaved-changes-title"
            onClick={wizard.resetBlockedNavigation}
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
                  <h2 id="unsaved-changes-title" className="max-w-none text-base font-medium text-ink">
                    Tienes cambios sin guardar
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Tu progreso se guardó como borrador local en este dispositivo, pero la bitácora aún no se ha registrado. ¿Seguro que deseas salir?
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-rule pt-4">
                <button
                  ref={keepEditingBtnRef}
                  type="button"
                  onClick={wizard.resetBlockedNavigation}
                  className="btn-primary"
                >
                  Seguir editando
                </button>
                <button
                  type="button"
                  onClick={wizard.proceedBlockedNavigation}
                  className="btn-secondary"
                >
                  Salir ahora
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <ClientFormModal
        open={wizard.quickClientModalOpen}
        onClose={() => wizard.setQuickClientModalOpen(false)}
        onSaved={(newClient) => {
          wizard.handleSelectClient(newClient);
        }}
      />
    </div>
  );
}
