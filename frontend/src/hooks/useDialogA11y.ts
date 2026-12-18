import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

// Contador global de modales activos para scroll-lock anidado seguro
let activeScrollLocks = 0;
let savedBodyOverflow = '';

// Pila de diálogos activos para garantizar que Escape y Tab solo afecten al diálogo superior
const dialogStack: symbol[] = [];

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.closest('[aria-hidden="true"]')) return false;
    if (el.offsetParent === null && window.getComputedStyle(el).position !== 'fixed') {
      return false;
    }
    return true;
  });
}

export interface UseDialogA11yOptions {
  open: boolean;
  containerRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  returnFocusEl?: HTMLElement | null;
  onEscape?: () => void;
  escapeDisabled?: boolean;
  onKeyDown?: (event: KeyboardEvent) => void;
}

/**
 * Hook compartido de accesibilidad para diálogos/modales/lightboxes (HIGH-10, HIGH-17):
 * - Scroll-lock con contador global para soportar modales anidados sin desbloquear prematuramente.
 * - Trampa de foco Tab/Shift+Tab dentro de `containerRef`.
 * - Manejo de Escape en fase `capture` con `stopImmediatePropagation()` restringido al diálogo superior.
 * - Foco inicial y restauración automática del foco al elemento disparador al cerrar.
 */
export function useDialogA11y({
  open,
  containerRef,
  initialFocusRef,
  returnFocusEl,
  onEscape,
  escapeDisabled = false,
  onKeyDown,
}: UseDialogA11yOptions): void {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const returnFocusElRef = useRef<HTMLElement | null | undefined>(returnFocusEl);
  const onEscapeRef = useRef(onEscape);
  const escapeDisabledRef = useRef(escapeDisabled);
  const onKeyDownRef = useRef(onKeyDown);

  returnFocusElRef.current = returnFocusEl;
  onEscapeRef.current = onEscape;
  escapeDisabledRef.current = escapeDisabled;
  onKeyDownRef.current = onKeyDown;

  useEffect(() => {
    if (!open || typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    const dialogId = Symbol('dialog');
    dialogStack.push(dialogId);

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (activeScrollLocks === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeScrollLocks += 1;

    const rafId = window.requestAnimationFrame(() => {
      const target = initialFocusRef?.current;
      if (target && !target.hasAttribute('disabled')) {
        target.focus();
        return;
      }
      const container = containerRef.current;
      if (!container) return;
      const focusables = getFocusableElements(container);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        container.focus();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== dialogId) {
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        if (!escapeDisabledRef.current) {
          onEscapeRef.current?.();
        }
        return;
      }

      if (event.key === 'Tab') {
        const container = containerRef.current;
        if (!container) return;

        const focusables = getFocusableElements(container);
        if (focusables.length === 0) {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          container.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
          if (active === first || !container.contains(active)) {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            last.focus();
          }
        } else if (active === last || !container.contains(active)) {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          first.focus();
        }
        return;
      }

      onKeyDownRef.current?.(event);
    };

    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown, true);

      const idx = dialogStack.lastIndexOf(dialogId);
      if (idx !== -1) {
        dialogStack.splice(idx, 1);
      }

      activeScrollLocks = Math.max(0, activeScrollLocks - 1);
      if (activeScrollLocks === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }

      const restoreTarget = returnFocusElRef.current ?? previousFocusRef.current;
      if (restoreTarget && restoreTarget.isConnected) {
        restoreTarget.focus();
      }
    };
  }, [open, containerRef, initialFocusRef]);
}
