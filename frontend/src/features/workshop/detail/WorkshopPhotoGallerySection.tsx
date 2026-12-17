import { useMemo, useState } from 'react';
import {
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

interface WorkshopPhotoGallerySectionProps {
  photos: WorkshopOrderPhoto[];
  canEdit: boolean;
  isOnline: boolean;
  uploadingPhotos: boolean;
  deletingPhotoId: string | null;
  onUploadPhotos: (
    category: WorkshopPhotoType,
    items: CapturedPhotoItem[]
  ) => Promise<boolean>;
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
  const [uploadCategory, setUploadCategory] = useState<WorkshopPhotoType>('DIAGNOSIS');
  const [pendingPhotos, setPendingPhotos] = useState<CapturedPhotoItem[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxTriggerEl, setLightboxTriggerEl] = useState<HTMLElement | null>(null);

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
    const ok = await onUploadPhotos(uploadCategory, pendingPhotos);
    if (ok) {
      setPendingPhotos([]);
      setShowUploader(false);
      if (activeFilter !== 'ALL' && activeFilter !== uploadCategory) {
        setActiveFilter(uploadCategory);
      }
    }
  };

  const handleOpenUploader = () => {
    if (activeFilter !== 'ALL') {
      setUploadCategory(activeFilter);
    }
    setPendingPhotos([]);
    setShowUploader(true);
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
            onClick={() => (showUploader ? setShowUploader(false) : handleOpenUploader())}
            disabled={!isOnline || uploadingPhotos}
            className="btn-secondary min-h-[40px] px-3 py-1.5 text-xs sm:min-h-[34px]"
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
          }}
          className={`min-h-[36px] rounded-pill border px-3 py-1 text-xs font-medium transition-colors duration-micro sm:min-h-[30px] ${
            activeFilter === 'ALL'
              ? 'border-accent bg-accent text-accent-ink'
              : 'border-rule bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
          }`}
        >
          Todas <span className="measured opacity-80">({photos.length})</span>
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
              }}
              className={`min-h-[36px] rounded-pill border px-3 py-1 text-xs font-medium transition-colors duration-micro sm:min-h-[30px] ${
                active
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-rule bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
              }`}
            >
              {cat.label}{' '}
              <span className="measured opacity-80">({countsByCategory[cat.value]})</span>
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
                    className={`min-h-[36px] rounded-pill border px-3 py-1 text-xs font-medium transition-colors duration-micro sm:min-h-[30px] ${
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
            onChange={setPendingPhotos}
            maxPhotos={6}
          />

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-rule pt-3">
            <button
              type="button"
              onClick={() => {
                setPendingPhotos([]);
                setShowUploader(false);
              }}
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
                className="group overflow-hidden rounded-card border border-rule bg-paper-2 transition-colors duration-micro hover:border-rule-2"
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

                  {canEdit && (
                    <button
                      type="button"
                      disabled={isDeleting || !isOnline}
                      onClick={() => {
                        if (awaitingConfirm) {
                          setConfirmDeleteId(null);
                          void onDeletePhoto(photo.id);
                        } else {
                          setConfirmDeleteId(photo.id);
                        }
                      }}
                      onBlur={() => {
                        if (awaitingConfirm) setConfirmDeleteId(null);
                      }}
                      aria-label={
                        awaitingConfirm
                          ? 'Confirmar eliminación de fotografía'
                          : 'Eliminar fotografía'
                      }
                      title={awaitingConfirm ? 'Clic nuevamente para eliminar' : 'Eliminar foto'}
                      className={`absolute right-2 top-2 inline-flex min-h-[32px] items-center justify-center gap-1 rounded-pill border px-2 text-[11px] font-medium transition-colors duration-micro ${
                        awaitingConfirm
                          ? 'border-bad bg-bad text-bad-ink'
                          : 'border-bad/40 bg-paper-2/95 text-bad hover:bg-bad hover:text-bad-ink'
                      }`}
                    >
                      {isDeleting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                      ) : (
                        <>
                          <Trash2 className="h-3.5 w-3.5" />
                          {awaitingConfirm && <span>Eliminar</span>}
                        </>
                      )}
                    </button>
                  )}
                </div>

                <figcaption className="space-y-0.5 border-t border-rule px-2.5 py-2 text-xs">
                  <p className="line-clamp-2 text-ink-2">
                    {photo.caption || `Evidencia de ${label.toLowerCase()}`}
                  </p>
                  <p className="measured text-[11px] text-muted">
                    {formatWorkshopDate(photo.uploaded_at)}
                  </p>
                </figcaption>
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
