import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import imageCompression from 'browser-image-compression';
import {
  Camera,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Maximize2,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { PHOTO_TAG_LABELS, type PhotoTag } from '../types';

export interface CapturedPhotoItem {
  id: string;
  blob: Blob;
  tag: PhotoTag;
  caption: string;
  sizeKB: number;
}

interface CameraCaptureProps {
  photos: CapturedPhotoItem[];
  onChange: (photos: CapturedPhotoItem[]) => void;
  maxPhotos?: number;
  showTagSelector?: boolean;
  emptyHint?: string;
}

const PHOTO_TAGS: PhotoTag[] = ['BEFORE', 'AFTER', 'EVIDENCE'];
const MAX_RAW_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_COMPRESSED_BYTES = 500 * 1024; // 500 KB
const UNDO_TIMEOUT_MS = 5000;

const TAG_PILL_STYLES: Record<PhotoTag, string> = {
  BEFORE: 'border-accent/40 bg-accent-soft text-accent',
  AFTER: 'border-ok/40 bg-ok-soft text-ok',
  EVIDENCE: 'border-cool/40 bg-cool-soft text-cool',
};

function isValidImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  if (!file.type) {
    return /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name);
  }
  return false;
}

async function compressImageWithFallback(file: File): Promise<Blob> {
  const tryCompress = async (options: {
    maxSizeMB: number;
    maxWidthOrHeight: number;
    initialQuality: number;
  }): Promise<Blob> => {
    try {
      return await imageCompression(file, {
        ...options,
        useWebWorker: true,
        fileType: 'image/jpeg',
      });
    } catch {
      return await imageCompression(file, {
        ...options,
        useWebWorker: false,
        fileType: 'image/jpeg',
      });
    }
  };

  let blob = await tryCompress({
    maxSizeMB: 0.25,
    maxWidthOrHeight: 1280,
    initialQuality: 0.8,
  });

  if (blob.size > MAX_COMPRESSED_BYTES) {
    blob = await tryCompress({
      maxSizeMB: 0.2,
      maxWidthOrHeight: 1024,
      initialQuality: 0.65,
    });
  }

  return blob;
}

export function CameraCapture({
  photos,
  onChange,
  maxPhotos = 3,
  showTagSelector = true,
  emptyHint,
}: CameraCaptureProps) {
  const instanceId = useId();
  const cameraInputId = `${instanceId}-camera`;
  const galleryInputId = `${instanceId}-gallery`;
  const urlCacheRef = useRef<Map<string, string>>(new Map());
  const undoTimerRef = useRef<number | null>(null);

  const [selectedTag, setSelectedTag] = useState<PhotoTag>('EVIDENCE');
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [pendingUndo, setPendingUndo] = useState<{
    photo: CapturedPhotoItem;
    index: number;
  } | null>(null);
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);

  // Obtener o crear URL cacheada por ID para evitar parpadeo al editar notas/etiquetas (A-07)
  const getPreviewUrl = (photo: CapturedPhotoItem): string => {
    const cached = urlCacheRef.current.get(photo.id);
    if (cached) return cached;
    const created = URL.createObjectURL(photo.blob);
    urlCacheRef.current.set(photo.id, created);
    return created;
  };

  // Revocar únicamente URLs de fotos que ya no están activas ni en ventana de Deshacer
  useEffect(() => {
    const activeIds = new Set(photos.map((p) => p.id));
    if (pendingUndo) {
      activeIds.add(pendingUndo.photo.id);
    }
    for (const [id, url] of urlCacheRef.current.entries()) {
      if (!activeIds.has(id)) {
        URL.revokeObjectURL(url);
        urlCacheRef.current.delete(id);
      }
    }
  }, [photos, pendingUndo]);

  // Limpiar todo al desmontar
  useEffect(() => {
    const cache = urlCacheRef.current;
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, []);

  // Cerrar lightbox con Escape
  useEffect(() => {
    if (!lightboxPhotoId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhotoId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhotoId]);

  const handleFilesSelected = async (
    event: ChangeEvent<HTMLInputElement>,
    source: 'camera' | 'gallery'
  ) => {
    const fileList = event.target.files;
    const files = fileList ? Array.from(fileList) : [];
    event.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = maxPhotos - photos.length;
    if (remainingSlots <= 0) {
      setError(`Solo se permiten hasta ${maxPhotos} fotografías.`);
      return;
    }

    setError(null);
    setInfoNotice(null);

    const filesToProcess = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      setInfoNotice(
        `Se adjuntarán solo ${remainingSlots} fotografía${remainingSlots === 1 ? '' : 's'} (límite máximo de ${maxPhotos}).`
      );
    }

    setCompressing(true);
    const addedPhotos: CapturedPhotoItem[] = [];
    const errors: string[] = [];

    try {
      for (const file of filesToProcess) {
        if (!isValidImageFile(file)) {
          errors.push(
            `"${file.name}" no es un formato de imagen compatible (usa JPG, PNG o WebP).`
          );
          continue;
        }
        if (file.size > MAX_RAW_BYTES) {
          errors.push(
            `"${file.name}" supera el límite de 20 MB. Reduce la resolución o elige otra foto.`
          );
          continue;
        }

        try {
          const compressedBlob = await compressImageWithFallback(file);
          if (compressedBlob.size > MAX_COMPRESSED_BYTES) {
            errors.push(
              `"${file.name}" aún supera los 500 KB tras comprimir. Intenta tomarla con menor resolución.`
            );
            continue;
          }

          addedPhotos.push({
            id: crypto.randomUUID(),
            blob: compressedBlob,
            tag: selectedTag,
            caption: '',
            sizeKB: Math.max(1, Math.round(compressedBlob.size / 1024)),
          });
        } catch {
          errors.push(
            source === 'camera'
              ? 'No se pudo procesar la foto de la cámara. Si falló o se denegó el permiso, intenta adjuntarla con «Desde galería».'
              : `No se pudo comprimir "${file.name}". Intenta con otra imagen JPG o PNG.`
          );
        }
      }

      if (addedPhotos.length > 0) {
        onChange([...photos, ...addedPhotos]);
      }
      if (errors.length > 0) {
        setError(errors[0]);
      }
    } finally {
      setCompressing(false);
    }
  };

  const handleTagChange = (id: string, tag: PhotoTag) => {
    onChange(photos.map((p) => (p.id === id ? { ...p, tag } : p)));
  };

  const handleCaptionChange = (id: string, caption: string) => {
    onChange(photos.map((p) => (p.id === id ? { ...p, caption } : p)));
  };

  const handleRemove = (id: string) => {
    const index = photos.findIndex((p) => p.id === id);
    if (index < 0) return;
    const removed = photos[index];

    if (lightboxPhotoId === id) {
      setLightboxPhotoId(null);
    }

    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }

    setPendingUndo({ photo: removed, index });
    onChange(photos.filter((p) => p.id !== id));

    undoTimerRef.current = window.setTimeout(() => {
      setPendingUndo(null);
      undoTimerRef.current = null;
    }, UNDO_TIMEOUT_MS);
  };

  const handleUndoDelete = useCallback(() => {
    if (!pendingUndo) return;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }

    const { photo, index } = pendingUndo;
    setPendingUndo(null);

    if (photos.length >= maxPhotos) {
      setError(`No se pudo restaurar porque ya alcanzaste el límite de ${maxPhotos} fotos.`);
      return;
    }

    const next = [...photos];
    const safeIndex = Math.min(index, next.length);
    next.splice(safeIndex, 0, photo);
    onChange(next);
  }, [maxPhotos, onChange, pendingUndo, photos]);

  const canAddMore = photos.length < maxPhotos;
  const remainingSlots = maxPhotos - photos.length;
  const lightboxPhoto = lightboxPhotoId
    ? photos.find((p) => p.id === lightboxPhotoId) ?? null
    : null;
  const lightboxUrl = lightboxPhoto ? getPreviewUrl(lightboxPhoto) : null;

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Camera className="h-4 w-4 text-accent" />
          <span className="text-sm font-medium text-ink">
            Evidencia fotográfica
          </span>
          <span className="measured rounded border border-rule bg-paper-3 px-2 py-0.5 text-xs font-medium text-ink-2">
            {photos.length}/{maxPhotos}
          </span>
        </div>
        <span className="measured inline-flex items-center gap-1 text-xs text-muted">
          <Sparkles className="h-3.5 w-3.5 text-cool" />
          Compresión auto ≤ 250 KB
        </span>
      </div>

      {canAddMore && (
        <div className="space-y-3 rounded-card border border-rule bg-paper-3 p-3.5">
          {showTagSelector && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted">
                Etiqueta para captura:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {PHOTO_TAGS.map((tag) => {
                  const active = selectedTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSelectedTag(tag)}
                      aria-pressed={active}
                      className={`min-h-[44px] whitespace-nowrap rounded-pill border px-3 py-2 text-xs font-medium transition-colors duration-micro sm:min-h-[32px] sm:py-1 ${
                        active
                          ? 'border-accent bg-accent text-accent-ink'
                          : 'border-rule-2 bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
                      }`}
                    >
                      {PHOTO_TAG_LABELS[tag]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="relative">
              <input
                id={cameraInputId}
                type="file"
                accept="image/*"
                capture="environment"
                disabled={compressing}
                onChange={(e) => void handleFilesSelected(e, 'camera')}
                className="peer sr-only"
              />
              <label
                htmlFor={cameraInputId}
                aria-disabled={compressing}
                className={`flex min-h-[48px] w-full cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-pill border border-dashed border-rule-2 bg-paper-2 px-4 py-3 text-sm font-medium text-ink transition-colors duration-micro hover:border-accent hover:bg-accent-soft hover:text-accent peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-focus ${
                  compressing ? 'pointer-events-none cursor-not-allowed opacity-60' : ''
                }`}
              >
                {compressing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                    <span>Comprimiendo…</span>
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4 text-accent" />
                    <span>Tomar foto</span>
                  </>
                )}
              </label>
            </div>

            <div className="relative">
              <input
                id={galleryInputId}
                type="file"
                accept="image/*"
                multiple
                disabled={compressing}
                onChange={(e) => void handleFilesSelected(e, 'gallery')}
                className="peer sr-only"
              />
              <label
                htmlFor={galleryInputId}
                aria-disabled={compressing}
                className={`flex min-h-[48px] w-full cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-pill border border-rule-2 bg-paper-2 px-4 py-3 text-sm font-medium text-ink transition-colors duration-micro hover:border-cool hover:bg-cool-soft hover:text-cool peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-focus ${
                  compressing ? 'pointer-events-none cursor-not-allowed opacity-60' : ''
                }`}
              >
                <ImageIcon className="h-4 w-4 text-cool" />
                <span>
                  Desde galería{' '}
                  {remainingSlots > 1 ? `(hasta ${remainingSlots})` : ''}
                </span>
              </label>
            </div>
          </div>
        </div>
      )}

      {infoNotice && (
        <p
          role="status"
          className="rounded-pill border border-cool/40 bg-cool-soft px-3.5 py-2 text-xs font-medium text-cool"
        >
          {infoNotice}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-pill border border-bad/40 bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
        >
          <span>{error}</span>
          {canAddMore && !compressing && (
            <label
              htmlFor={galleryInputId}
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-pill border border-bad/40 bg-paper-2 px-3 py-2 text-xs font-medium text-bad hover:bg-paper-3 sm:min-h-[32px] sm:py-1"
            >
              Abrir galería
            </label>
          )}
        </div>
      )}

      {/* Toast inline con Deshacer (5 s) al eliminar una fotografía */}
      {pendingUndo && (
        <div
          role="status"
          className="relative z-toast flex items-center justify-between gap-3 rounded-pill border border-rule-2 bg-paper-3 px-3.5 py-2.5 text-xs text-ink"
        >
          <span className="font-medium">
            {showTagSelector
              ? `Fotografía eliminada (${PHOTO_TAG_LABELS[pendingUndo.photo.tag]}).`
              : 'Fotografía eliminada.'}
          </span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-pill border border-accent bg-accent px-3 py-2 text-xs font-medium text-accent-ink transition-opacity duration-micro hover:opacity-90 sm:min-h-[32px] sm:py-1"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Deshacer</span>
          </button>
        </div>
      )}

      {photos.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {photos.map((photo, index) => {
            const previewUrl = getPreviewUrl(photo);
            return (
              <div
                key={photo.id}
                className="min-w-0 overflow-hidden rounded-card border border-rule bg-paper-2"
              >
                <div className="relative aspect-[4/3] bg-paper-3">
                  <button
                    type="button"
                    onClick={() => setLightboxPhotoId(photo.id)}
                    aria-label={`Ampliar evidencia ${index + 1}`}
                    className="group relative block h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
                  >
                    <img
                      src={previewUrl}
                      alt={`Evidencia ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded border border-rule bg-paper-2 px-1.5 py-0.5 text-[11px] font-medium text-ink opacity-90 transition-opacity duration-micro group-hover:opacity-100">
                      <Maximize2 className="h-3 w-3" />
                      Ver
                    </span>
                  </button>

                  <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1.5">
                    {showTagSelector && (
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-medium ${TAG_PILL_STYLES[photo.tag]}`}
                      >
                        {PHOTO_TAG_LABELS[photo.tag]}
                      </span>
                    )}
                    <span className="measured rounded border border-rule bg-paper-2 px-1.5 py-0.5 text-[11px] font-medium text-ink">
                      {photo.sizeKB} KB
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemove(photo.id)}
                    aria-label="Eliminar fotografía"
                    title="Eliminar fotografía"
                    className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-pill border border-bad/40 bg-paper-2 text-bad transition-colors duration-micro hover:bg-bad hover:text-bad-ink sm:h-8 sm:w-8"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-2 p-2.5">
                  {showTagSelector && (
                    <select
                      value={photo.tag}
                      onChange={(e) => handleTagChange(photo.id, e.target.value as PhotoTag)}
                      aria-label="Etiqueta de fotografía"
                      className="field-input sm:min-h-0 sm:py-1.5 sm:text-xs"
                    >
                      {PHOTO_TAGS.map((tag) => (
                        <option key={tag} value={tag}>
                          {PHOTO_TAG_LABELS[tag]}
                        </option>
                      ))}
                    </select>
                  )}

                  <input
                    type="text"
                    value={photo.caption}
                    onChange={(e) => handleCaptionChange(photo.id, e.target.value)}
                    placeholder="Nota breve (opcional)"
                    maxLength={200}
                    className="field-input sm:min-h-0 sm:py-1.5 sm:text-xs"
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex items-center gap-2.5 rounded-pill border border-rule bg-paper-3 px-3.5 py-3 text-xs text-muted">
          <ImagePlus className="h-4 w-4 shrink-0 text-muted" />
          <span>
            {emptyHint ??
              `Agrega de 1 a ${maxPhotos} fotos (Antes, Después o Evidencia) para respaldar el servicio.`}
          </span>
        </div>
      )}

      {/* Vista previa ampliada (Lightbox) */}
      {lightboxPhoto && lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa de fotografía"
          onClick={() => setLightboxPhotoId(null)}
          className="fixed inset-0 z-modal flex items-center justify-center bg-ink/80 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-card border border-rule-2 bg-paper-2 text-ink"
          >
            <div className="flex items-center justify-between gap-2 border-b border-rule px-4 py-3">
              <div className="flex items-center gap-2">
                {showTagSelector && (
                  <span
                    className={`rounded border px-2 py-0.5 text-xs font-medium ${TAG_PILL_STYLES[lightboxPhoto.tag]}`}
                  >
                    {PHOTO_TAG_LABELS[lightboxPhoto.tag]}
                  </span>
                )}
                <span className="measured text-xs text-muted">
                  {lightboxPhoto.sizeKB} KB
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhotoId(null)}
                aria-label="Cerrar vista previa"
                className="flex h-11 w-11 items-center justify-center rounded-pill text-muted hover:bg-paper-3 hover:text-ink sm:h-9 sm:w-9"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-auto bg-paper-3 p-3">
              <img
                src={lightboxUrl}
                alt={lightboxPhoto.caption || 'Vista previa de evidencia'}
                className="max-h-[70dvh] w-auto max-w-full rounded object-contain"
              />
            </div>

            {lightboxPhoto.caption.trim() && (
              <div className="border-t border-rule px-4 py-2.5 text-xs text-ink-2">
                {lightboxPhoto.caption}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
