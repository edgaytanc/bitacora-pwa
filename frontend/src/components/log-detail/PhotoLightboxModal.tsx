import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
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
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const [zoomed, setZoomed] = useState(false);

  const isOpen =
    activeIndex !== null && activeIndex >= 0 && activeIndex < photos.length;
  const activePhoto = isOpen ? photos[activeIndex] : null;
  const hasMultiple = photos.length > 1;

  // Reiniciar zoom al cambiar de imagen o cerrar
  useEffect(() => {
    setZoomed(false);
  }, [activeIndex, isOpen]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isOpen || activeIndex === null) return;
      if (e.key === 'ArrowLeft' && photos.length > 1) {
        e.preventDefault();
        e.stopPropagation();
        onChangeIndex((activeIndex - 1 + photos.length) % photos.length);
      } else if (e.key === 'ArrowRight' && photos.length > 1) {
        e.preventDefault();
        e.stopPropagation();
        onChangeIndex((activeIndex + 1) % photos.length);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoomed(true);
      } else if (e.key === '-' || e.key === '_' || e.key === '0') {
        e.preventDefault();
        setZoomed(false);
      }
    },
    [isOpen, activeIndex, photos.length, onChangeIndex]
  );

  useDialogA11y({
    open: isOpen,
    containerRef: modalCardRef,
    initialFocusRef: closeButtonRef,
    returnFocusEl,
    onEscape: onClose,
    onKeyDown: handleKeyDown,
  });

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
      className="fixed inset-0 z-modal flex items-center justify-center bg-scrim/80 p-3 backdrop-blur-[1px] sm:p-6"
    >
      <div
        ref={modalCardRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="surface-card flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden border-rule-2 bg-paper-2 focus:outline-none"
      >
        {/* Cabecera del visor con control de zoom 1x/2x (MED-13) */}
        <div className="flex items-center justify-between gap-2 border-b border-rule bg-paper-2 px-4 py-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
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

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoomed((prev) => !prev)}
              aria-pressed={zoomed}
              aria-label={zoomed ? 'Reducir zoom a 100%' : 'Ampliar imagen a 200%'}
              title={zoomed ? 'Reducir zoom (100%)' : 'Ampliar imagen (200%)'}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-pill border px-2.5 text-xs font-medium transition-colors duration-micro focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus lg:min-h-[36px] ${
                zoomed
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-rule bg-paper-2 text-ink-2 hover:border-rule-2 hover:bg-paper-3 hover:text-ink'
              }`}
            >
              {zoomed ? (
                <ZoomOut className="h-4 w-4 shrink-0" />
              ) : (
                <ZoomIn className="h-4 w-4 shrink-0" />
              )}
              <span className="measured">{zoomed ? '200%' : '100%'}</span>
            </button>

            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista ampliada"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-pill border border-rule bg-paper-2 text-ink transition-colors duration-micro hover:border-rule-2 hover:bg-paper-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus lg:min-h-[36px] lg:min-w-[36px]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Área principal de imagen con zoom 100% <-> 200% y controles fijos Anterior / Siguiente */}
        <div className="relative flex min-h-0 flex-1 bg-paper-3">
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

          <div
            className={`flex h-full max-h-[68vh] w-full flex-1 overflow-auto ${
              zoomed ? 'items-start justify-start p-3' : 'items-center justify-center'
            }`}
          >
            <img
              src={activePhoto.url}
              alt={activePhoto.caption || activeTagLabel}
              onDoubleClick={() => setZoomed((prev) => !prev)}
              title={zoomed ? 'Doble clic para ajustar a pantalla' : 'Doble clic para ampliar 200%'}
              className={
                zoomed
                  ? 'h-auto w-[200%] max-w-none cursor-zoom-out select-none object-contain'
                  : 'max-h-[68vh] w-full cursor-zoom-in select-none object-contain'
              }
            />
          </div>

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
        <div className="flex max-h-28 items-start justify-between gap-3 overflow-y-auto border-t border-rule bg-paper-2 px-4 py-3 text-xs">
          <div className="min-w-0 flex-1">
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
          <span className="hidden shrink-0 text-[11px] text-muted sm:inline">
            {zoomed ? 'Desplaza para inspeccionar · - para reducir' : 'Doble clic o + para zoom 2×'}
          </span>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
