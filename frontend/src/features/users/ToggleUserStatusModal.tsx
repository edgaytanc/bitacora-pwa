import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Loader2,
  Power,
  Shield,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { USER_ROLE_LABELS, type OrganizationUser } from '../../types';

interface ToggleUserStatusModalProps {
  target: OrganizationUser | null;
  isOnline: boolean;
  isSubmitting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ToggleUserStatusModal({
  target,
  isOnline,
  isSubmitting,
  error,
  onClose,
  onConfirm,
}: ToggleUserStatusModalProps) {
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const isSubmittingRef = useRef(isSubmitting);

  onCloseRef.current = onClose;
  isSubmittingRef.current = isSubmitting;

  const open = Boolean(target);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.requestAnimationFrame(() => {
      cancelButtonRef.current?.focus();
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
      if (e.key === 'Escape' && !isSubmittingRef.current) {
        e.preventDefault();
        onCloseRef.current();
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

  const isCurrentlyActive = target.is_active;
  const isUserAdmin = target.role === 'ADMIN';
  const isUserReception = target.role === 'RECEPTION';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="toggle-user-status-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      className="fixed inset-0 z-modal flex items-end justify-center bg-scrim/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
    >
      <div
        ref={modalCardRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-card border border-rule-2 bg-paper-2 text-ink focus:outline-none sm:rounded-card"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-rule px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border ${
                isCurrentlyActive
                  ? 'border-bad/40 bg-bad-soft text-bad'
                  : 'border-ok/40 bg-ok-soft text-ok'
              }`}
            >
              {isCurrentlyActive ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0">
              <h2
                id="toggle-user-status-title"
                className="max-w-none text-base font-medium text-ink"
              >
                {isCurrentlyActive ? '¿Desactivar cuenta?' : '¿Reactivar cuenta?'}
              </h2>
              <p className="truncate text-xs text-muted">
                Control de acceso a la organización
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Cerrar confirmación"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto p-5 text-xs">
          <div className="rounded-pill border border-rule bg-paper-3 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{target.full_name}</p>
                <p className="measured truncate text-xs text-muted">@{target.username}</p>
              </div>
              <span
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-pill border px-2 py-0.5 text-xs font-medium ${
                  isUserAdmin
                    ? 'border-accent bg-accent-soft text-accent'
                    : isUserReception
                      ? 'border-rule-2 bg-paper-3 text-ink'
                      : 'border-cool bg-cool-soft text-cool'
                }`}
              >
                {isUserAdmin ? (
                  <Shield className="h-3 w-3 shrink-0" />
                ) : isUserReception ? (
                  <UserCheck className="h-3 w-3 shrink-0 text-accent" />
                ) : (
                  <Wrench className="h-3 w-3 shrink-0" />
                )}
                {USER_ROLE_LABELS[target.role]}
              </span>
            </div>
          </div>

          {isCurrentlyActive ? (
            <p className="leading-relaxed text-ink-2">
              Al desactivar la cuenta de{' '}
              <strong className="measured font-medium text-ink">@{target.username}</strong>, no
              podrá iniciar sesión
              {isUserReception
                ? ' ni gestionar órdenes de taller o clientes en la organización'
                : isUserAdmin
                  ? ', recibir nuevas asignaciones ni acceder al panel administrativo'
                  : ' ni recibir nuevas asignaciones en la organización'}
              . El historial de bitácoras y órdenes ya registradas se conserva intacto y podrás
              reactivar la cuenta en cualquier momento.
            </p>
          ) : (
            <p className="leading-relaxed text-ink-2">
              Al reactivar la cuenta de{' '}
              <strong className="measured font-medium text-ink">@{target.username}</strong>, podrá
              iniciar sesión nuevamente con su rol de{' '}
              <strong className="font-medium text-ink">{USER_ROLE_LABELS[target.role]}</strong>
              {isUserReception
                ? ' para operar en mostrador, taller y catálogo de clientes.'
                : isUserAdmin
                  ? ' con acceso completo a operación y administración.'
                  : ' y recibir asignaciones en campo y taller.'}
            </p>
          )}

          {!isOnline && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-pill border border-accent/50 bg-accent-soft px-3.5 py-2.5 font-medium text-ink"
            >
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>
                Sin conexión a internet. Recupera señal para cambiar el estado de esta cuenta.
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-pill border border-bad/40 bg-bad-soft px-3.5 py-2.5 font-medium text-bad"
            >
              {error}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-rule px-5 py-4 safe-bottom">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="btn-secondary"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isSubmitting || !isOnline}
            onClick={onConfirm}
            className={isCurrentlyActive ? 'btn-danger' : 'btn-primary'}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                <span>Actualizando…</span>
              </>
            ) : (
              <>
                <Power className="h-4 w-4" />
                <span>{isCurrentlyActive ? 'Desactivar cuenta' : 'Reactivar cuenta'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
