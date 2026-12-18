import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { CloudOff, Loader2, Mail, Send, X } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface NotifyReportModalProps {
  open: boolean;
  isSending: boolean;
  isOnline?: boolean;
  clientName: string;
  defaultEmail: string;
  correlative?: number;
  submitError?: string | null;
  onCancel: () => void;
  onConfirm: (email: string) => void;
}

export function NotifyReportModal({
  open,
  isSending,
  isOnline = true,
  clientName,
  defaultEmail,
  correlative,
  submitError,
  onCancel,
  onConfirm,
}: NotifyReportModalProps) {
  const [recipientEmail, setRecipientEmail] = useState(defaultEmail);
  const [validationError, setValidationError] = useState<string | null>(null);
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  // Sincronizar recipientEmail solo en la transición open: false -> true
  // para evitar sobrescribir un correo alternativo si db.clients se refresca en segundo plano
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setRecipientEmail(defaultEmail);
      setValidationError(null);
    }
    wasOpenRef.current = open;
  }, [open, defaultEmail]);

  useDialogA11y({
    open,
    containerRef: modalCardRef,
    initialFocusRef: emailInputRef,
    escapeDisabled: isSending,
    onEscape: onCancel,
  });

  if (!open) return null;

  const folioLabel = correlative ? `#${String(correlative).padStart(4, '0')}` : 'Pendiente de folio';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isSending || !isOnline) return;
    const trimmed = recipientEmail.trim();
    if (!trimmed) {
      setValidationError('Ingresa un correo electrónico destinatario para enviar el reporte.');
      emailInputRef.current?.focus();
      return;
    }
    if (!EMAIL_PATTERN.test(trimmed)) {
      setValidationError('El formato del correo electrónico no es válido.');
      emailInputRef.current?.focus();
      return;
    }
    setValidationError(null);
    onConfirm(trimmed);
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notify-report-title"
      onClick={() => {
        if (!isSending) onCancel();
      }}
      className="fixed inset-0 z-modal flex items-center justify-center bg-scrim/50 p-4 backdrop-blur-[1px]"
    >
      <div
        ref={modalCardRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-card border border-rule-2 bg-paper-2 p-5 text-ink focus:outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-cool/40 bg-cool-soft text-cool">
              <Mail className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 id="notify-report-title" className="max-w-none text-base font-medium text-ink">
                Enviar reporte por correo
              </h2>
              <p className="truncate text-xs text-muted">
                {clientName} · <span className="measured">{folioLabel}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSending}
            onClick={onCancel}
            aria-label="Cancelar envío de reporte"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus lg:h-9 lg:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3" noValidate>
          <p className="text-xs leading-relaxed text-ink-2">
            {defaultEmail
              ? 'Se enviará el Acta PDF adjunta al correo de contacto del cliente. Puedes confirmarlo o ingresar una dirección alternativa.'
              : 'No se encontró un correo registrado para este cliente en el caché local. Ingresa la dirección de destino para enviar el Acta PDF.'}
          </p>

          {!isOnline && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-pill border border-accent/50 bg-accent-soft px-3.5 py-2.5 text-xs font-medium text-ink"
            >
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>
                Sin conexión a internet. Reconéctate para enviar el Acta PDF por correo.
              </span>
            </div>
          )}

          <div>
            <label
              htmlFor="notify-recipient-email"
              className="mb-1.5 block text-xs font-medium text-ink-2"
            >
              Correo electrónico destinatario *
            </label>
            <input
              ref={emailInputRef}
              id="notify-recipient-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={recipientEmail}
              disabled={isSending}
              onChange={(e) => {
                setRecipientEmail(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="contacto@cliente.com"
              aria-invalid={Boolean(validationError)}
              aria-describedby={validationError ? 'notify-recipient-email-error' : undefined}
              className={`field-input ${validationError ? 'border-bad focus-visible:border-bad' : ''}`}
            />
            {validationError && (
              <p
                id="notify-recipient-email-error"
                role="alert"
                className="mt-1.5 text-xs font-medium text-bad"
              >
                {validationError}
              </p>
            )}
          </div>

          {submitError && (
            <div
              role="alert"
              className="rounded-pill border border-bad/60 bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
            >
              {submitError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-rule pt-4">
            <button
              type="button"
              disabled={isSending}
              onClick={onCancel}
              className="btn-secondary"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSending || !isOnline}
              className="btn-primary"
            >
              {isSending ? (
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{isSending ? 'Enviando…' : 'Confirmar y enviar'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
