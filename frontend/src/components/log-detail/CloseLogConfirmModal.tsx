import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CloudOff, Loader2, Lock, X } from 'lucide-react';

interface CloseLogConfirmModalProps {
  open: boolean;
  isClosing: boolean;
  hasSignature: boolean;
  isOnline: boolean;
  correlative?: number;
  clientName: string;
  submitError?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function CloseLogConfirmModal({
  open,
  isClosing,
  hasSignature,
  isOnline,
  correlative,
  clientName,
  submitError,
  onCancel,
  onConfirm,
}: CloseLogConfirmModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const rafId = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isClosing) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isClosing, onCancel]);

  if (!open) return null;

  const folioLabel = correlative ? `#${String(correlative).padStart(4, '0')}` : 'Pendiente de folio';

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="close-log-confirm-title"
      onClick={() => {
        if (!isClosing) onCancel();
      }}
      className="fixed inset-0 z-modal flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-card border border-rule-2 bg-paper-2 p-5 text-ink"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-ok/40 bg-ok-soft text-ok">
              <Lock className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 id="close-log-confirm-title" className="max-w-none text-base font-medium text-ink">
                ¿Cerrar bitácora definitivamente?
              </h2>
              <p className="truncate text-xs text-muted">
                {clientName} · <span className="measured">{folioLabel}</span>
              </p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            disabled={isClosing}
            onClick={onCancel}
            aria-label="Cancelar cierre de bitácora"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5 text-xs">
          <p className="leading-relaxed text-ink-2">
            Esta acción es <strong>irreversible</strong>. Una vez cerrada la bitácora, ya no podrás
            editar el diagnóstico, el trabajo realizado ni recabar una nueva firma de conformidad.
          </p>

          {!hasSignature && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-pill border border-bad/60 bg-bad-soft px-3.5 py-2.5 font-medium text-bad"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Esta bitácora aún no cuenta con firma del cliente. Si la cierras ahora no podrás
                recabar la firma después.
              </span>
            </div>
          )}

          {!isOnline && (
            <div className="flex items-start gap-2 rounded-pill border border-accent/40 bg-accent-soft px-3.5 py-2.5 font-medium text-accent">
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Sin conexión a internet: el cierre se guardará en este dispositivo y se sincronizará
                automáticamente al reconectar.
              </span>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="rounded-pill border border-bad/60 bg-bad-soft px-3.5 py-2.5 font-medium text-bad"
            >
              {submitError}
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5 border-t border-rule pt-4">
          <button
            type="button"
            disabled={isClosing}
            onClick={onCancel}
            className="btn-secondary"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isClosing}
            onClick={onConfirm}
            className="btn-primary"
          >
            {isClosing ? (
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            <span>{isClosing ? 'Cerrando…' : 'Confirmar cierre'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
