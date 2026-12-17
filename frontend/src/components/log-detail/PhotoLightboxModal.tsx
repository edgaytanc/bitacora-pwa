import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { DisplayPhotoItem } from '../../hooks/useLogDetail';
import { PHOTO_TAG_LABELS, type PhotoTag } from '../../types';

export interface LightboxPhotoItem {
  id: string;
  url: string;
  tag: PhotoTag | string;
  tagLabel?: string;
  caption: string;
  uploaded?: boolean;
}

interface PhotoLightboxModalProps {
  photos: Array<DisplayPhotoItem | LightboxPhotoItem>;
  activeIndex: number | null;
  returnFocusEl: HTMLElement | null;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
}

export function PhotoLightboxModal({
  photos,
  activeIndex,
  returnFocusEl,
  onClose,
  onChangeIndex,
}: PhotoLightboxModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);

  const isOpen =
    activeIndex !== null && activeIndex >= 0 && activeIndex < photos.length;
  const activePhoto = isOpen ? photos[activeIndex] : null;
  const hasMultiple = photos.length > 1;

  // Bloqueo de scroll del body, foco inicial en el visor y restauración de foco al cerrar
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const rafId = window.requestAnimationFrame(() => {
        closeButtonRef.current?.focus();
      });
      return () => {
        window.cancelAnimationFrame(rafId);
        document.body.style.overflow = previousOverflow;
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      returnFocusEl?.focus();
    }
  }, [isOpen, returnFocusEl]);

  // Navegación por teclado: Escape, ArrowLeft y ArrowRight
  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && photos.length > 1) {
        e.preventDefault();
        onChangeIndex((activeIndex - 1 + photos.length) % photos.length);
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        e.preventDefault();
        onChangeIndex((activeIndex + 1) % photos.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activeIndex, photos.length, onClose, onChangeIndex]);

  if (!isOpen || !activePhoto || activeIndex === null) return null;

  const activeTagLabel =
    ('tagLabel' in activePhoto && activePhoto.tagLabel) ||
    PHOTO_TAG_LABELS[activePhoto.tag as PhotoTag] ||
    String(activePhoto.tag);

  const handlePrev = () => {
    onChangeIndex((activeIndex - 1 + photos.length) % photos.length);
  };

  const handleNext = () => {
    onChangeIndex((activeIndex + 1) % photos.length);
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Evidencia fotográfica ${activeIndex + 1} de ${photos.length}`}
      onClick={onClose}
      className="fixed inset-0 z-modal flex items-center justify-center bg-ink/70 p-3 backdrop-blur-[1px] sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-card flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden border-rule-2 bg-paper-2"
      >
        {/* Cabecera del visor */}
        <div className="flex items-center justify-between gap-3 border-b border-rule bg-paper-2 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded border border-accent/30 bg-accent-soft px-2 py-0.5 font-medium text-accent">
              {activeTagLabel}
            </span>
            {activePhoto.uploaded === false && (
              <span className="rounded border border-rule-2 bg-paper-3 px-2 py-0.5 font-medium text-ink-2">
                Solo en dispositivo
              </span>
            )}
            <span className="measured text-muted">
              {activeIndex + 1} / {photos.length}
            </span>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar vista ampliada"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-pill border border-rule bg-paper-2 text-ink transition-colors duration-micro hover:border-rule-2 hover:bg-paper-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-[36px] sm:min-w-[36px]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Área principal de imagen con controles Anterior / Siguiente */}
        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-paper-3">
          {hasMultiple && (
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Foto anterior"
              className="absolute left-2 top-1/2 z-raised flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-pill border border-rule-2 bg-paper-2/95 text-ink transition-colors duration-micro hover:bg-paper-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:left-3"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}

          <img
            src={activePhoto.url}
            alt={activePhoto.caption || activeTagLabel}
            className="max-h-[68vh] w-full object-contain"
          />

          {hasMultiple && (
            <button
              type="button"
              onClick={handleNext}
              aria-label="Foto siguiente"
              className="absolute right-2 top-1/2 z-raised flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-pill border border-rule-2 bg-paper-2/95 text-ink transition-colors duration-micro hover:bg-paper-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:right-3"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Pie de foto completo multilínea */}
        <div className="max-h-28 overflow-y-auto border-t border-rule bg-paper-2 px-4 py-3 text-xs">
          {activePhoto.caption ? (
            <p className="whitespace-pre-wrap break-words leading-relaxed text-ink-2">
              {activePhoto.caption}
            </p>
          ) : (
            <p className="italic text-muted">
              Sin descripción adjunta para esta evidencia.
            </p>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
