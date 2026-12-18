import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CloudOff, Loader2, X, XCircle } from 'lucide-react';
import type { LocalServiceAssignment } from '../../db/indexedDb';
import { AssignmentStatusBadge } from '../StatusBadges';

interface CancelAssignmentModalProps {
  assignment: LocalServiceAssignment | null;
  isOnline: boolean;
  isCancelling: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function CancelAssignmentModal({
  assignment,
  isOnline,
  isCancelling,
  error,
  onClose,
  onConfirm,
}: CancelAssignmentModalProps) {
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const keepButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const isCancellingRef = useRef(isCancelling);

  onCloseRef.current = onClose;
  isCancellingRef.current = isCancelling;

  const open = Boolean(assignment);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.requestAnimationFrame(() => {
      keepButtonRef.current?.focus();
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
      if (e.key === 'Escape' && !isCancellingRef.current) {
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

  if (!assignment || typeof document === 'undefined') {
    return null;
  }

  const isInProgress = assignment.status === 'IN_PROGRESS';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-assignment-title"
      onClick={() => {
        if (!isCancelling) onClose();
      }}
      className="fixed inset-0 z-modal flex items-center justify-center overflow-y-auto bg-scrim/50 p-4 backdrop-blur-[1px]"
    >
      <div
        ref={modalCardRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-md overflow-hidden rounded-card border border-rule-2 bg-paper-2 text-ink"
      >
        <div className="flex items-start justify-between gap-3 border-b border-rule px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-bad/40 bg-bad-soft text-bad">
              <XCircle className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="cancel-assignment-title"
                className="max-w-none text-base font-medium text-ink"
              >
                ¿Cancelar esta asignación?
              </h2>
              <p className="text-xs text-muted">
                Esta acción detiene la atención en agenda
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isCancelling}
            onClick={onClose}
            aria-label="Cerrar confirmación de cancelación"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 p-5 text-xs">
          <div className="space-y-1.5 rounded-pill border border-rule bg-paper-3 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-ink">{assignment.title}</p>
              <AssignmentStatusBadge status={assignment.status} />
            </div>
            <p className="text-muted">
              Cliente: <span className="font-medium text-ink-2">{assignment.clientName}</span>
            </p>
            <p className="text-muted">
              Técnico: <span className="font-medium text-ink-2">{assignment.technicianName}</span>
            </p>
          </div>

          {isInProgress ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-pill border border-bad/60 bg-bad-soft px-3.5 py-2.5 font-medium text-bad"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Esta orden ya está <strong>En progreso</strong>. Si la cancelas ahora, el técnico
                dejará de poder iniciar bitácora o actualizar avances desde su agenda, y cualquier
                cambio local pendiente en su dispositivo podría generar error de sincronización.
              </span>
            </div>
          ) : (
            <p className="leading-relaxed text-muted">
              La asignación pasará a estado <strong>Cancelada</strong> y el técnico dejará de ver
              la opción para iniciar bitácora sobre esta orden.
            </p>
          )}

          {!isOnline && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-pill border border-accent bg-accent-soft px-3.5 py-2.5 font-medium text-ink"
            >
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>
                Sin conexión a internet. Reconéctate para cancelar esta asignación en el servidor.
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-pill border border-bad bg-bad-soft px-3.5 py-2.5 font-medium text-bad"
            >
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-rule px-5 py-4">
          <button
            ref={keepButtonRef}
            type="button"
            disabled={isCancelling}
            onClick={onClose}
            className="btn-secondary"
          >
            Mantener orden
          </button>
          <button
            type="button"
            disabled={isCancelling || !isOnline}
            onClick={onConfirm}
            className="btn-danger"
          >
            {isCancelling ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                <span>Cancelando…</span>
              </>
            ) : (
              <>
                <XCircle className="h-4 w-4" />
                <span>Sí, cancelar orden</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
