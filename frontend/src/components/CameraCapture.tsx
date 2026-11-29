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
  BEFORE:
    'bg-amber-500/15 text-amber-800 ring-amber-500/30 dark:text-amber-300',
  AFTER:
    'bg-emerald-500/15 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300',
  EVIDENCE:
    'bg-cyan-500/15 text-cyan-700 ring-cyan-500/30 dark:text-cyan-300',
};

export function CameraCapture({ photos, onChange, maxPhotos = 3 }: CameraCaptureProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedTag, setSelectedTag] = useState<PhotoTag>('EVIDENCE');
  const [compressing, setCompressing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Generar y liberar ObjectURLs de forma segura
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
    // Resetear input para permitir capturar otra foto inmediatamente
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
        // Fallback sin WebWorker si el navegador restringe workers en contexto local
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
          <Camera className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <label className="text-sm font-bold text-slate-900 dark:text-white">
            Evidencia fotográfica
          </label>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {photos.length}/{maxPhotos}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
          <Sparkles className="h-3.5 w-3.5 text-cyan-500" />
          Compresión auto ≤ 250 KB
        </span>
      </div>

      {/* Selector de etiqueta y botón de captura */}
      {canAddMore && (
        <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-slate-600 dark:text-slate-400">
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
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm dark:bg-indigo-500'
                      : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'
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
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-indigo-400/70 bg-white px-4 py-4 text-sm font-semibold text-indigo-700 transition-all hover:border-indigo-500 hover:bg-indigo-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 active:scale-[0.99] disabled:opacity-60 dark:border-indigo-500/50 dark:bg-slate-900 dark:text-indigo-300 dark:hover:border-indigo-400 dark:hover:bg-indigo-500/10"
          >
            {compressing ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Comprimiendo imagen para modo offline...</span>
              </>
            ) : (
              <>
                <Camera className="h-5 w-5" />
                <span>Tomar o adjuntar fotografía</span>
              </>
            )}
          </button>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30"
        >
          {error}
        </p>
      )}

      {/* Previsualización de fotos capturadas */}
      {photos.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {photos.map((photo, index) => {
            const previewUrl = previews[index]?.url;
            return (
              <div
                key={photo.id}
                className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-colors dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="relative aspect-[4/3] bg-slate-950">
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt={`Evidencia ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <div className="absolute left-2 top-2 flex items-center gap-1.5">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold backdrop-blur-sm ring-1 ${TAG_PILL_STYLES[photo.tag]} bg-white/90 dark:bg-slate-950/85`}
                    >
                      {PHOTO_TAG_LABELS[photo.tag]}
                    </span>
                    <span className="rounded-md bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-semibold text-slate-100 backdrop-blur-sm">
                      {photo.sizeKB} KB
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(photo.id)}
                    aria-label="Eliminar fotografía"
                    title="Eliminar fotografía"
                    className="absolute right-2 top-2 rounded-lg bg-rose-600/90 p-1.5 text-white shadow-sm backdrop-blur-sm transition hover:bg-rose-700 active:scale-95"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-2 p-2.5">
                  <select
                    value={photo.tag}
                    onChange={(e) => handleTagChange(photo.id, e.target.value as PhotoTag)}
                    aria-label="Etiqueta de fotografía"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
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
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/70 bg-slate-50 px-3.5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
          <ImagePlus className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
          <span>Agrega de 1 a {maxPhotos} fotos (Antes, Después o Evidencia) para respaldar el servicio.</span>
        </div>
      )}
    </div>
  );
}
