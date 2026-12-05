import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import imageCompression from 'browser-image-compression';
import { Camera, ImagePlus, Loader2, Sparkles, Trash2 } from 'lucide-react';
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
}

const PHOTO_TAGS: PhotoTag[] = ['BEFORE', 'AFTER', 'EVIDENCE'];

const TAG_PILL_STYLES: Record<PhotoTag, string> = {
  BEFORE: 'border-accent/40 bg-accent-soft text-accent',
  AFTER: 'border-ok/40 bg-ok-soft text-ok',
  EVIDENCE: 'border-cool/40 bg-cool-soft text-cool',
};

export function CameraCapture({ photos, onChange, maxPhotos = 3 }: CameraCaptureProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedTag, setSelectedTag] = useState<PhotoTag>('EVIDENCE');
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previews = useMemo(
    () => photos.map((photo) => ({ id: photo.id, url: URL.createObjectURL(photo.blob) })),
    [photos]
  );

  useEffect(() => {
    return () => {
      previews.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [previews]);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (photos.length >= maxPhotos) {
      setError(`Solo se permiten hasta ${maxPhotos} fotografías por bitácora.`);
      return;
    }

    setError(null);
    setCompressing(true);

    try {
      let compressedBlob: Blob;
      try {
        compressedBlob = await imageCompression(file, {
          maxSizeMB: 0.25,
          maxWidthOrHeight: 1280,
          useWebWorker: true,
          fileType: 'image/jpeg',
          initialQuality: 0.8,
        });
      } catch {
        compressedBlob = await imageCompression(file, {
          maxSizeMB: 0.25,
          maxWidthOrHeight: 1280,
          useWebWorker: false,
          fileType: 'image/jpeg',
          initialQuality: 0.8,
        });
      }

      const newPhoto: CapturedPhotoItem = {
        id: crypto.randomUUID(),
        blob: compressedBlob,
        tag: selectedTag,
        caption: '',
        sizeKB: Math.max(1, Math.round(compressedBlob.size / 1024)),
      };

      onChange([...photos, newPhoto]);
    } catch {
      setError('No se pudo comprimir la fotografía. Intenta capturarla de nuevo.');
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
    onChange(photos.filter((p) => p.id !== id));
  };

  const canAddMore = photos.length < maxPhotos;

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Camera className="h-4 w-4 text-accent" />
          <label className="text-sm font-medium text-ink">
            Evidencia fotográfica
          </label>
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
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-muted">
              Etiqueta para captura:
            </span>
            {PHOTO_TAGS.map((tag) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(tag)}
                  aria-pressed={active}
                  className={`whitespace-nowrap rounded-pill border px-2.5 py-1 text-xs font-medium transition-colors duration-micro ${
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

          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={compressing}
            onClick={() => inputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-pill border border-dashed border-rule-2 bg-paper-2 px-4 py-3.5 text-sm font-medium text-ink transition-colors duration-micro hover:border-accent hover:bg-accent-soft hover:text-accent disabled:cursor-not-allowed disabled:opacity-60"
          >
            {compressing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                <span>Comprimiendo imagen…</span>
              </>
            ) : (
              <>
                <Camera className="h-4 w-4 text-accent" />
                <span>Tomar o adjuntar fotografía</span>
              </>
            )}
          </button>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-pill border border-bad/40 bg-bad-soft px-3.5 py-2.5 text-xs font-medium text-bad"
        >
          {error}
        </p>
      )}

      {photos.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {photos.map((photo, index) => {
            const previewUrl = previews[index]?.url;
            return (
              <div
                key={photo.id}
                className="min-w-0 overflow-hidden rounded-card border border-rule bg-paper-2"
              >
                <div className="relative aspect-[4/3] bg-paper-3">
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt={`Evidencia ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <div className="absolute left-2 top-2 flex items-center gap-1.5">
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-medium ${TAG_PILL_STYLES[photo.tag]}`}
                    >
                      {PHOTO_TAG_LABELS[photo.tag]}
                    </span>
                    <span className="measured rounded border border-rule bg-paper-2 px-1.5 py-0.5 text-[11px] font-medium text-ink">
                      {photo.sizeKB} KB
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(photo.id)}
                    aria-label="Eliminar fotografía"
                    title="Eliminar fotografía"
                    className="absolute right-2 top-2 rounded-pill border border-bad/40 bg-paper-2 p-1.5 text-bad transition-colors duration-micro hover:bg-bad hover:text-accent-ink"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-2 p-2.5">
                  <select
                    value={photo.tag}
                    onChange={(e) => handleTagChange(photo.id, e.target.value as PhotoTag)}
                    aria-label="Etiqueta de fotografía"
                    className="field-input min-h-0 py-1.5 text-xs"
                  >
                    {PHOTO_TAGS.map((tag) => (
                      <option key={tag} value={tag}>
                        {PHOTO_TAG_LABELS[tag]}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={photo.caption}
                    onChange={(e) => handleCaptionChange(photo.id, e.target.value)}
                    placeholder="Nota breve (opcional)"
                    maxLength={200}
                    className="field-input min-h-0 py-1.5 text-xs"
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex items-center gap-2.5 rounded-pill border border-rule bg-paper-3 px-3.5 py-3 text-xs text-muted">
          <ImagePlus className="h-4 w-4 shrink-0 text-muted" />
          <span>Agrega de 1 a {maxPhotos} fotos (Antes, Después o Evidencia) para respaldar el servicio.</span>
        </div>
      )}
    </div>
  );
}
