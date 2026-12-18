import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CameraCapture, type CapturedPhotoItem } from '../../../components/CameraCapture';
import {
  PhotoLightboxModal,
  type LightboxPhotoItem,
} from '../../../components/log-detail/PhotoLightboxModal';
import type {
  WorkshopOrderPhoto,
  WorkshopPhotoType,
} from '../../../types/workshop';
import { formatWorkshopDate } from '../utils';

export const WORKSHOP_PHOTO_CATEGORIES: Array<{
  value: WorkshopPhotoType;
  label: string;
  badgeClass: string;
}> = [
  {
    value: 'INTAKE',
    label: 'Ingreso',
    badgeClass: 'border-accent/40 bg-accent-soft text-accent',
  },
  {
    value: 'DIAGNOSIS',
    label: 'Diagnóstico',
    badgeClass: 'border-cool/40 bg-cool-soft text-cool',
  },
  {
    value: 'DELIVERY',
    label: 'Entrega',
    badgeClass: 'border-ok/40 bg-ok-soft text-ok',
  },
];

const CATEGORY_LABEL_MAP: Record<WorkshopPhotoType, string> = {
  INTAKE: 'Ingreso',
  DIAGNOSIS: 'Diagnóstico',
  DELIVERY: 'Entrega',
};

const CATEGORY_BADGE_MAP: Record<WorkshopPhotoType, string> = {
  INTAKE: 'border-accent/40 bg-accent-soft text-accent',
  DIAGNOSIS: 'border-cool/40 bg-cool-soft text-cool',
  DELIVERY: 'border-ok/40 bg-ok-soft text-ok',
};

export interface WorkshopPhotoUploadResult {
  uploadedIds: string[];
  failedCount: number;
}

interface WorkshopPhotoGallerySectionProps {
  photos: WorkshopOrderPhoto[];
  canEdit: boolean;
  isOnline: boolean;
  uploadingPhotos: boolean;
  deletingPhotoId: string | null;
  onUploadPhotos: (
    category: WorkshopPhotoType,
    items: CapturedPhotoItem[]
  ) => Promise<WorkshopPhotoUploadResult>;
  onDeletePhoto: (photoId: string) => Promise<void>;
}

export function WorkshopPhotoGallerySection({
  photos,
  canEdit,
  isOnline,
  uploadingPhotos,
  deletingPhotoId,
  onUploadPhotos,
  onDeletePhoto,
}: WorkshopPhotoGallerySectionProps) {
  const [activeFilter, setActiveFilter] = useState<'ALL' | WorkshopPhotoType>('ALL');
  const [showUploader, setShowUploader] = useState(false);
  const [discardUploaderConfirm, setDiscardUploaderConfirm] = useState(false);
  const [uploadCategory, setUploadCategory] = useState<WorkshopPhotoType>('DIAGNOSIS');
  const [pendingPhotos, setPendingPhotos] = useState<CapturedPhotoItem[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxTriggerEl, setLightboxTriggerEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmDeleteId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDeleteId]);

  const countsByCategory = useMemo(() => {
    const counts: Record<WorkshopPhotoType, number> = {
      INTAKE: 0,
      DIAGNOSIS: 0,
      DELIVERY: 0,
    };
    for (const p of photos) {
      if (p.photo_type in counts) {
        counts[p.photo_type] += 1;
      }
    }
    return counts;
  }, [photos]);

  const visiblePhotos = useMemo(() => {
    if (activeFilter === 'ALL') return photos;
    return photos.filter((p) => p.photo_type === activeFilter);
  }, [photos, activeFilter]);

  const lightboxItems: LightboxPhotoItem[] = useMemo(
    () =>
      visiblePhotos.map((p) => ({
        id: p.id,
        url: p.image,
        tag: p.photo_type,
        tagLabel: CATEGORY_LABEL_MAP[p.photo_type] ?? p.photo_type,
        caption: p.caption,
        uploaded: true,
      })),
    [visiblePhotos]
  );

  const handleConfirmUpload = async () => {
    if (pendingPhotos.length === 0 || uploadingPhotos) return;
    const { uploadedIds, failedCount } = await onUploadPhotos(uploadCategory, pendingPhotos);
    if (uploadedIds.length > 0) {
      const uploadedSet = new Set(uploadedIds);
      setPendingPhotos((prev) => prev.filter((item) => !uploadedSet.has(item.id)));
      if (activeFilter !== 'ALL' && activeFilter !== uploadCategory) {
        setActiveFilter(uploadCategory);
      }
    }
    if (failedCount === 0) {
      setPendingPhotos([]);
      setDiscardUploaderConfirm(false);
      setShowUploader(false);
    }
  };

  const handleOpenUploader = () => {
    if (activeFilter !== 'ALL') {
      setUploadCategory(activeFilter);
    }
    setPendingPhotos([]);
    setDiscardUploaderConfirm(false);
    setShowUploader(true);
  };

  const handleRequestCloseUploader = () => {
    if (uploadingPhotos) return;
    if (pendingPhotos.length > 0 && !discardUploaderConfirm) {
      setDiscardUploaderConfirm(true);
      return;
    }
    setPendingPhotos([]);
    setDiscardUploaderConfirm(false);
    setShowUploader(false);
  };

  return (
    <section className="space-y-4 border-t border-rule pt-5">
      {/* Cabecera */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex max-w-none items-center gap-1.5 text-sm font-medium text-ink">
          <Camera className="h-4 w-4 text-accent" />
          <span>Galería Fotográfica</span>
          <span className="measured text-xs text-muted">({photos.length})</span>
        </h2>

        {canEdit && (
          <button
            type="button"
            onClick={() => (showUploader ? handleRequestCloseUploader() : handleOpenUploader())}
            disabled={!isOnline || uploadingPhotos}
            className="btn-secondary min-h-[44px] px-3 py-1.5 text-xs sm:min-h-[34px]"
          >
            {showUploader ? (
              <>
                <X className="h-3.5 w-3.5" />
                <span>Cerrar captura</span>
              </>
            ) : (
              <>
                <ImagePlus className="h-3.5 w-3.5" />
                <span>Agregar fotos</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Pestañas de categoría (Todas / Ingreso / Diagnóstico / Entrega) */}
      <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Categorías de fotografías">
        <button
          type="button"
          role="tab"
          aria-selected={activeFilter === 'ALL'}
          onClick={() => {
            setActiveFilter('ALL');
            setLightboxIndex(null);
            setConfirmDeleteId(null);
          }}
          className={`min-h-[44px] rounded-pill border px-3 py-1 text-xs font-medium transition-colors duration-micro sm:min-h-[32px] ${
            activeFilter === 'ALL'
              ? 'border-accent bg-accent text-accent-ink'
              : 'border-rule bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
          }`}
        >
          Todas <span className="measured">({photos.length})</span>
        </button>

        {WORKSHOP_PHOTO_CATEGORIES.map((cat) => {
          const active = activeFilter === cat.value;
          return (
            <button
              key={cat.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveFilter(cat.value);
                setLightboxIndex(null);
                setConfirmDeleteId(null);
              }}
              className={`min-h-[44px] rounded-pill border px-3 py-1 text-xs font-medium transition-colors duration-micro sm:min-h-[32px] ${
                active
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-rule bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
              }`}
            >
              {cat.label}{' '}
              <span className="measured">({countsByCategory[cat.value]})</span>
            </button>
          );
        })}
      </div>

      {/* Panel de subida con CameraCapture */}
      {showUploader && canEdit && (
        <div className="space-y-3.5 rounded-card border border-accent/40 bg-paper-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink">
              Categoría destino en la orden:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {WORKSHOP_PHOTO_CATEGORIES.map((cat) => {
                const selected = uploadCategory === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setUploadCategory(cat.value)}
                    aria-pressed={selected}
                    className={`min-h-[44px] rounded-pill border px-3 py-1 text-xs font-medium transition-colors duration-micro sm:min-h-[32px] ${
                      selected
                        ? 'border-accent bg-accent text-accent-ink'
                        : 'border-rule-2 bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          <CameraCapture
            photos={pendingPhotos}
            onChange={(next) => {
              setPendingPhotos(next);
              if (next.length === 0) setDiscardUploaderConfirm(false);
            }}
            maxPhotos={6}
            showTagSelector={false}
            emptyHint={`Toma o adjunta hasta 6 fotografías para guardarlas en la categoría «${CATEGORY_LABEL_MAP[uploadCategory]}».`}
          />

          {discardUploaderConfirm && pendingPhotos.length > 0 && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-pill border border-accent/45 bg-accent-soft px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-2 font-medium text-ink">
                <AlertTriangle className="h-4 w-4 shrink-0 text-accent" />
                <span>
                  Tienes {pendingPhotos.length}{' '}
                  {pendingPhotos.length === 1 ? 'foto sin subir' : 'fotos sin subir'}. ¿Descartar?
                </span>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDiscardUploaderConfirm(false)}
                  className="btn-secondary min-h-[44px] px-3 py-1 text-xs sm:min-h-[32px]"
                >
                  Seguir
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingPhotos([]);
                    setDiscardUploaderConfirm(false);
                    setShowUploader(false);
                  }}
                  className="btn-danger min-h-[44px] px-3 py-1 text-xs sm:min-h-[32px]"
                >
                  Descartar
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-rule pt-3">
            <button
              type="button"
              onClick={handleRequestCloseUploader}
              disabled={uploadingPhotos}
              className="btn-secondary text-xs"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmUpload()}
              disabled={pendingPhotos.length === 0 || uploadingPhotos || !isOnline}
              className="btn-primary text-xs"
            >
              {uploadingPhotos ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                  <span>Subiendo fotos…</span>
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    Subir {pendingPhotos.length > 0 ? `(${pendingPhotos.length}) ` : ''}a{' '}
                    {CATEGORY_LABEL_MAP[uploadCategory]}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Cuadrícula de fotografías */}
      {visiblePhotos.length > 0 ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
          {visiblePhotos.map((photo, index) => {
            const label = CATEGORY_LABEL_MAP[photo.photo_type] ?? photo.photo_type;
            const badgeStyle =
              CATEGORY_BADGE_MAP[photo.photo_type] ??
              'border-rule bg-paper-2 text-ink-2';
            const isDeleting = deletingPhotoId === photo.id;
            const awaitingConfirm = confirmDeleteId === photo.id;

            return (
              <figure
                key={photo.id}
                className={`group flex flex-col overflow-hidden rounded-card border bg-paper-2 transition-colors duration-micro ${
                  awaitingConfirm
                    ? 'border-bad ring-1 ring-inset ring-bad/40'
                    : 'border-rule hover:border-rule-2'
                }`}
              >
                <div className="relative aspect-[4/3] bg-paper-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      setLightboxTriggerEl(e.currentTarget);
                      setLightboxIndex(index);
                    }}
                    aria-label={`Ampliar foto ${index + 1} de ${visiblePhotos.length}: ${
                      photo.caption || label
                    }`}
                    className="block h-full w-full overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <img
                      src={photo.image}
                      alt={photo.caption || `Fotografía de ${label}`}
                      className="h-full w-full object-cover"
                    />
                  </button>

                  <span
                    className={`pointer-events-none absolute left-2 top-2 rounded border px-2 py-0.5 text-[11px] font-medium ${badgeStyle}`}
                  >
                    {label}
                  </span>

                  {canEdit && !awaitingConfirm && (
                    <button
                      type="button"
                      disabled={isDeleting || !isOnline}
                      onClick={() => setConfirmDeleteId(photo.id)}
                      aria-label="Eliminar fotografía"
                      title="Eliminar foto"
                      className="absolute right-1.5 top-1.5 inline-flex h-11 w-11 items-center justify-center rounded-pill border border-bad/40 bg-paper-2/95 text-bad transition-colors duration-micro hover:bg-bad hover:text-bad-ink sm:right-2 sm:top-2 sm:h-8 sm:w-8"
                    >
                      {isDeleting ? (
                        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none sm:h-3.5 sm:w-3.5" />
                      ) : (
                        <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      )}
                    </button>
                  )}
                </div>

                {canEdit && awaitingConfirm ? (
                  <div
                    role="alert"
                    className="flex flex-1 flex-col justify-between gap-2 border-t border-bad/40 bg-bad-soft/45 p-2.5 text-center"
                  >
                    <p className="text-xs font-medium text-bad">¿Eliminar fotografía?</p>
                    <div className="flex flex-col gap-1.5 sm:flex-row">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                        className="btn-secondary min-h-[44px] w-full flex-1 justify-center px-2 py-1 text-xs sm:min-h-[32px]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting || !isOnline}
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void onDeletePhoto(photo.id);
                        }}
                        className="inline-flex min-h-[44px] w-full flex-1 items-center justify-center gap-1 rounded-pill border border-bad bg-bad px-2 py-1 text-xs font-medium text-bad-ink transition-colors duration-micro hover:opacity-90 disabled:opacity-50 sm:min-h-[32px]"
                      >
                        <Trash2 className="h-3.5 w-3.5 shrink-0" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <figcaption className="space-y-0.5 border-t border-rule px-2.5 py-2 text-xs">
                    <p className="line-clamp-2 text-ink-2">
                      {photo.caption || `Evidencia de ${label.toLowerCase()}`}
                    </p>
                    <p className="measured text-[11px] text-muted">
                      {formatWorkshopDate(photo.uploaded_at)}
                    </p>
                  </figcaption>
                )}
              </figure>
            );
          })}
        </div>
      ) : (
        <div className="rounded-card border border-dashed border-rule bg-paper-3 px-4 py-6 text-center text-xs text-muted">
          {activeFilter === 'ALL'
            ? 'Aún no hay fotografías adjuntas en esta orden.'
            : `No hay fotografías registradas en la categoría «${CATEGORY_LABEL_MAP[activeFilter]}».`}
        </div>
      )}

      <PhotoLightboxModal
        photos={lightboxItems}
        activeIndex={lightboxIndex}
        returnFocusEl={lightboxTriggerEl}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </section>
  );
}
