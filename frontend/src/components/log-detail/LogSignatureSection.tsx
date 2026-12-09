import { useEffect, useRef, useState, type RefObject } from 'react';
import { AlertTriangle, CloudOff, Loader2, PenTool, RefreshCw, X } from 'lucide-react';
import { SignaturePad, type SignaturePadHandle } from '../SignaturePad';

interface LogSignatureSectionProps {
  signatureSrc: string | null;
  signedByName: string;
  canModifyLog: boolean;
  showSignPanel: boolean;
  isSaving: boolean;
  newSignedByName: string;
  newSignatureBlob: Blob | null;
  hasUnsavedSignature: boolean;
  nameError: string | null;
  signatureError: string | null;
  pendingDiscardTarget: 'close' | 'switch-to-edit' | null;
  signPadRef: RefObject<SignaturePadHandle>;
  sectionRef: RefObject<HTMLDivElement>;
  nameInputRef: RefObject<HTMLInputElement>;
  onOpenSignPanel: () => void;
  onSignedByNameChange: (name: string) => void;
  onSignatureBlobChange: (blob: Blob | null) => void;
  onRequestCancelSign: () => void;
  onConfirmDiscardSign: () => void;
  onKeepSigning: () => void;
  onSaveSignature: () => void;
}

export function LogSignatureSection({
  signatureSrc,
  signedByName,
  canModifyLog,
  showSignPanel,
  isSaving,
  newSignedByName,
  newSignatureBlob,
  hasUnsavedSignature,
  nameError,
  signatureError,
  pendingDiscardTarget,
  signPadRef,
  sectionRef,
  nameInputRef,
  onOpenSignPanel,
  onSignedByNameChange,
  onSignatureBlobChange,
  onRequestCancelSign,
  onConfirmDiscardSign,
  onKeepSigning,
  onSaveSignature,
}: LogSignatureSectionProps) {
  const [localConfirmDiscard, setLocalConfirmDiscard] = useState(false);
  const [signatureLoadError, setSignatureLoadError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const wasSignPanelOpenRef = useRef(false);

  const showDiscardConfirm = localConfirmDiscard || pendingDiscardTarget !== null;
  const hasExistingSignature = Boolean(signatureSrc);

  // Reiniciar estado de error de imagen cuando cambia la fuente de la firma
  useEffect(() => {
    setSignatureLoadError(false);
    setRetryCount(0);
  }, [signatureSrc]);

  // Enfocar automáticamente el campo de nombre al abrir el panel de firma diferida
  useEffect(() => {
    if (showSignPanel && !wasSignPanelOpenRef.current) {
      const rafId = window.requestAnimationFrame(() => {
        sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        nameInputRef.current?.focus();
      });
      wasSignPanelOpenRef.current = true;
      return () => window.cancelAnimationFrame(rafId);
    }
    if (!showSignPanel) {
      wasSignPanelOpenRef.current = false;
      setLocalConfirmDiscard(false);
    }
  }, [showSignPanel, sectionRef, nameInputRef]);

  useEffect(() => {
    if (nameError) {
      nameInputRef.current?.focus();
    }
  }, [nameError, nameInputRef]);

  useEffect(() => {
    if (!hasUnsavedSignature) {
      setLocalConfirmDiscard(false);
    }
  }, [hasUnsavedSignature]);

  const handleCancelClick = () => {
    if (isSaving) return;
    if (hasUnsavedSignature) {
      setLocalConfirmDiscard(true);
      return;
    }
    onRequestCancelSign();
  };

  const resolvedSignatureSrc =
    signatureSrc && retryCount > 0 && !signatureSrc.startsWith('blob:')
      ? `${signatureSrc}${signatureSrc.includes('?') ? '&' : '?'}retry=${retryCount}`
      : signatureSrc;

  return (
    <div ref={sectionRef} className="space-y-3 border-t border-rule pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex max-w-none items-center gap-1.5 text-sm font-medium text-ink">
          <PenTool className={`h-4 w-4 ${hasExistingSignature ? 'text-ok' : 'text-accent'}`} />
          Firma de conformidad
        </h2>
        {showSignPanel && canModifyLog && !signatureSrc && (
          <button
            type="button"
            onClick={handleCancelClick}
            disabled={isSaving}
            aria-label="Cerrar panel de firma"
            className="-mr-1.5 flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-[36px] sm:min-w-[36px]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Caso 1: Firma existente con superficie invariante + fallback legible offline */}
      {hasExistingSignature ? (
        <div className="overflow-hidden rounded-pill bg-paper-2 ring-1 ring-rule">
          {resolvedSignatureSrc && (
            <div className="bg-signature-canvas p-4 text-center text-signature-ink">
              {signatureLoadError ? (
                <div className="flex flex-col items-center justify-center gap-2.5 py-4 text-xs text-signature-ink">
                  <CloudOff className="h-5 w-5 text-signature-muted" />
                  <p className="max-w-xs font-medium text-signature-ink">
                    Firma almacenada en servidor — conéctate para visualizarla
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSignatureLoadError(false);
                      setRetryCount((prev) => prev + 1);
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-pill border border-signature-rule bg-signature-canvas px-3.5 py-2 text-xs font-medium text-signature-ink transition-colors duration-micro hover:bg-signature-rule/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-[36px]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Reintentar</span>
                  </button>
                </div>
              ) : (
                <img
                  src={resolvedSignatureSrc}
                  alt="Firma del cliente"
                  onError={() => setSignatureLoadError(true)}
                  className="mx-auto max-h-36 object-contain"
                />
              )}
            </div>
          )}
          {signedByName && (
            <div className="border-t border-rule bg-paper-2 px-4 py-2.5 text-center">
              <p className="text-sm font-medium text-ink">
                {signedByName}
              </p>
              <p className="text-xs text-muted">
                Recibió de conformidad
              </p>
            </div>
          )}
        </div>
      ) : showSignPanel && canModifyLog ? (
        /* Caso 2: Panel inline de captura de firma diferida */
        <div className="space-y-4 rounded-card border border-ok/40 bg-paper-2 p-4 sm:p-5">
          {showDiscardConfirm && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2.5 rounded-pill border border-accent/50 bg-accent-soft px-3.5 py-2.5 text-xs text-accent"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="font-medium">
                  {pendingDiscardTarget === 'switch-to-edit'
                    ? 'Hay datos de firma sin guardar. ¿Descartarlos para editar el diagnóstico?'
                    : 'Hay datos de firma sin guardar. ¿Seguro que deseas cancelar?'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLocalConfirmDiscard(false);
                    onKeepSigning();
                  }}
                  className="btn-secondary min-h-[44px] px-3 py-1.5 text-xs sm:min-h-[34px]"
                >
                  Seguir firmando
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLocalConfirmDiscard(false);
                    onConfirmDiscardSign();
                  }}
                  className="btn-danger min-h-[44px] px-3 py-1.5 text-xs sm:min-h-[34px]"
                >
                  Descartar
                </button>
              </div>
            </div>
          )}

          <SignaturePad
            ref={signPadRef}
            signedByName={newSignedByName}
            onSignedByNameChange={onSignedByNameChange}
            signatureBlob={newSignatureBlob}
            onSignatureChange={onSignatureBlobChange}
            nameError={nameError || undefined}
            signatureError={signatureError || undefined}
            nameInputRef={nameInputRef}
            helperText="La firma se guardará en PNG y quedará asociada a esta bitácora (funciona también sin conexión)."
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={handleCancelClick}
              disabled={isSaving}
              className="btn-secondary whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={onSaveSignature}
              disabled={isSaving}
              className="btn-primary whitespace-nowrap"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <PenTool className="h-4 w-4" />
              )}
              <span>Guardar firma</span>
            </button>
          </div>
        </div>
      ) : canModifyLog ? (
        /* Caso 3: Sin firma + editable -> CTA directo "Recabar firma ahora" */
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-dashed border-accent/50 bg-paper-3 p-4">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-ink">
              Pendiente de firma del cliente
            </p>
            <p className="text-xs text-muted">
              Recaba la firma de conformidad en sitio para respaldar la entrega del servicio.
            </p>
            {signedByName.trim() && (
              <p className="pt-0.5 text-xs text-ink-2">
                Contacto previsto:{' '}
                <span className="font-medium text-ink">{signedByName.trim()}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenSignPanel}
            disabled={isSaving}
            className="btn-primary min-h-[44px] whitespace-nowrap sm:min-h-[40px]"
          >
            <PenTool className="h-4 w-4" />
            <span>Recabar firma ahora</span>
          </button>
        </div>
      ) : (
        /* Caso 4: Cerrada o solo lectura sin firma */
        <div className="rounded-pill border border-rule bg-paper-3 px-4 py-3 text-xs text-muted">
          Sin firma de conformidad registrada.
        </div>
      )}
    </div>
  );
}
