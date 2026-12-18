import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  X,
} from 'lucide-react';
import {
  extractApiError,
  isAbortError,
  resetOrganizationUserPassword,
} from '../../services/api';
import type { OrganizationUser } from '../../types';
import {
  USER_FIELD_LIMITS,
  validateResetPasswordForm,
  type ResetPasswordFieldErrors,
  type ResetPasswordFieldKey,
} from './validation';

interface ResetPasswordModalProps {
  target: OrganizationUser | null;
  isOnline: boolean;
  onClose: () => void;
  onResetDone: (target: OrganizationUser) => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ResetPasswordModal({
  target,
  isOnline,
  onClose,
  onResetDone,
}: ResetPasswordModalProps) {
  const open = Boolean(target);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ResetPasswordFieldErrors>({});
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  const submittingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const newPasswordInputRef = useRef<HTMLInputElement | null>(null);
  const confirmPasswordInputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const onCloseRef = useRef(onClose);
  const savingRef = useRef(saving);
  onCloseRef.current = onClose;
  savingRef.current = saving;

  const isDirty = useMemo(
    () => Boolean(newPassword || confirmPassword),
    [newPassword, confirmPassword]
  );

  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  const discardConfirmOpenRef = useRef(discardConfirmOpen);
  discardConfirmOpenRef.current = discardConfirmOpen;

  const requestClose = useCallback(() => {
    if (savingRef.current || submittingRef.current) return;
    if (isDirtyRef.current && !discardConfirmOpenRef.current) {
      setDiscardConfirmOpen(true);
      return;
    }
    setDiscardConfirmOpen(false);
    onCloseRef.current();
  }, []);

  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  useEffect(() => {
    if (!open) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      submittingRef.current = false;
      setDiscardConfirmOpen(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      return;
    }

    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setError(null);
    setFieldErrors({});
    setDiscardConfirmOpen(false);
  }, [open, target?.id]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      submittingRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const isCoarsePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;

    const focusTimer = window.requestAnimationFrame(() => {
      if (!isCoarsePointer) {
        newPasswordInputRef.current?.focus();
      } else {
        modalCardRef.current?.focus();
      }
    });

    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (savingRef.current || submittingRef.current) return;
        e.preventDefault();
        if (discardConfirmOpenRef.current) {
          setDiscardConfirmOpen(false);
          return;
        }
        requestCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && modalCardRef.current) {
        const focusables = Array.from(
          modalCardRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !modalCardRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !modalCardRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!target || typeof document === 'undefined') {
    return null;
  }

  const clearFieldError = (field: ResetPasswordFieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const passwordsMatchLive =
    confirmPassword.length > 0 && newPassword.length >= USER_FIELD_LIMITS.passwordMin
      ? newPassword === confirmPassword
      : null;

  const liveMismatchError =
    confirmPassword.length > 0 && newPassword !== confirmPassword
      ? 'Las contraseñas no coinciden.'
      : null;

  const confirmErrorText = fieldErrors.confirmPassword || liveMismatchError;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || saving) return;

    setError(null);
    setDiscardConfirmOpen(false);

    if (!isOnline) {
      setError('Sin conexión a internet. Conéctate para restablecer contraseñas.');
      return;
    }

    const validationErrors = validateResetPasswordForm({ newPassword, confirmPassword });
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      if (validationErrors.newPassword) {
        newPasswordInputRef.current?.focus();
      } else if (validationErrors.confirmPassword) {
        confirmPasswordInputRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setShowNewPassword(false);
    setShowConfirmPassword(false);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    submittingRef.current = true;
    setSaving(true);

    try {
      await resetOrganizationUserPassword(target.id, newPassword, controller.signal);
      if (controller.signal.aborted) return;
      onResetDone(target);
      onClose();
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      setError(extractApiError(err, 'No se pudo restablecer la contraseña.'));
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      submittingRef.current = false;
      setSaving(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-modal-title"
      onClick={requestClose}
      className="fixed inset-0 z-modal flex items-end justify-center bg-scrim/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
    >
      <div
        ref={modalCardRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-card border border-rule-2 bg-paper-2 text-ink focus:outline-none sm:rounded-card"
      >
        {/* Cabecera fija */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-rule px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-rule-2 bg-paper-3 text-accent">
              <KeyRound className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="reset-modal-title"
                className="max-w-none truncate text-base font-medium text-ink"
              >
                Restablecer contraseña
              </h2>
              <p className="truncate text-xs text-muted">
                Usuario: <span className="measured text-ink-2">@{target.username}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            aria-label="Cerrar restablecimiento de contraseña"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Confirmación inline de descarte */}
        {discardConfirmOpen && (
          <div
            role="alert"
            className="flex shrink-0 flex-col gap-2.5 border-b border-accent/40 bg-accent-soft px-5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2 font-medium text-ink">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>Tienes cambios sin guardar. ¿Descartar?</span>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDiscardConfirmOpen(false)}
                className="btn-secondary min-h-[44px] px-3 py-1 text-xs sm:min-h-[36px]"
              >
                Seguir editando
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiscardConfirmOpen(false);
                  onClose();
                }}
                className="btn-danger min-h-[44px] px-3 py-1 text-xs sm:min-h-[36px]"
              >
                Descartar
              </button>
            </div>
          </div>
        )}

        {/* Cuerpo desplazable */}
        <form
          id="reset-password-modal-form"
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex-1 space-y-4 overflow-y-auto p-5"
        >
          {!isOnline && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-pill border border-accent/50 bg-accent-soft px-3.5 py-2.5 text-xs font-medium text-ink"
            >
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>
                Sin conexión a internet. Recupera señal para restablecer la contraseña.
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-pill border border-bad/40 bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="reset-new-password"
              className="mb-1.5 block text-xs font-medium text-ink-2"
            >
              Nueva contraseña <span className="text-bad">*</span>
            </label>
            <div className="relative">
              <input
                ref={newPasswordInputRef}
                id="reset-new-password"
                type={showNewPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                maxLength={USER_FIELD_LIMITS.passwordMax}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  clearFieldError('newPassword');
                  if (error) setError(null);
                }}
                placeholder="Mínimo 8 caracteres"
                aria-invalid={Boolean(fieldErrors.newPassword)}
                aria-describedby={
                  fieldErrors.newPassword ? 'reset-new-password-error' : 'reset-new-password-hint'
                }
                className={`field-input pr-12 ${fieldErrors.newPassword ? 'border-bad' : ''}`}
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                aria-label={showNewPassword ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'}
                aria-pressed={showNewPassword}
                className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:text-ink sm:h-9 sm:w-9"
              >
                {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {fieldErrors.newPassword ? (
              <p id="reset-new-password-error" role="alert" className="mt-1 text-xs text-bad">
                {fieldErrors.newPassword}
              </p>
            ) : (
              <p id="reset-new-password-hint" className="mt-1 text-xs text-muted">
                Entre 8 y 128 caracteres.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="reset-confirm-password"
              className="mb-1.5 block text-xs font-medium text-ink-2"
            >
              Confirmar contraseña <span className="text-bad">*</span>
            </label>
            <div className="relative">
              <input
                ref={confirmPasswordInputRef}
                id="reset-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                maxLength={USER_FIELD_LIMITS.passwordMax}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  clearFieldError('confirmPassword');
                  if (error) setError(null);
                }}
                placeholder="Repite la nueva contraseña"
                aria-invalid={Boolean(confirmErrorText)}
                aria-describedby={confirmErrorText ? 'reset-confirm-password-error' : undefined}
                className={`field-input pr-12 ${confirmErrorText ? 'border-bad' : ''}`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword
                    ? 'Ocultar confirmación de contraseña'
                    : 'Mostrar confirmación de contraseña'
                }
                aria-pressed={showConfirmPassword}
                className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:text-ink sm:h-9 sm:w-9"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {confirmErrorText ? (
              <p id="reset-confirm-password-error" role="alert" className="mt-1 text-xs text-bad">
                {confirmErrorText}
              </p>
            ) : (
              passwordsMatchLive === true && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-ok">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Las contraseñas coinciden.</span>
                </p>
              )
            )}
          </div>
        </form>

        {/* Pie fijo siempre accesible */}
        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-rule px-5 py-4 safe-bottom">
          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            className="btn-secondary whitespace-nowrap"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="reset-password-modal-form"
            disabled={saving || !isOnline}
            className="btn-primary whitespace-nowrap"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                <span>Actualizando…</span>
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                <span>Actualizar contraseña</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
