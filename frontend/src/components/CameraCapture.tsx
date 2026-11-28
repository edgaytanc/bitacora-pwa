import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import imageCompression from 'browser-image-compression';
import { Camera, Loader2, Trash2, ImagePlus } from 'lucide-react';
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
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-sm font-semibold text-slate-900">
          Evidencia fotográfica ({photos.length}/{maxPhotos})
        </label>
        <span className="text-xs text-slate-500">Compresión auto ≤ 250 KB</span>
      </div>

      {/* Selector de etiqueta por defecto para la próxima captura */}
      {canAddMore && (
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-slate-600">Etiqueta:</span>
            {PHOTO_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  selectedTag === tag
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100'
                }`}
              >
                {PHOTO_TAG_LABELS[tag]}
              </button>
            ))}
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
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-blue-400 bg-white px-4 py-3.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-50 active:scale-[0.99] disabled:opacity-60"
          >
            {compressing ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Comprimiendo imagen...</span>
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
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 ring-1 ring-red-200">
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
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="relative aspect-[4/3] bg-slate-900">
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt={`Evidencia ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                  )}
                  <span className="absolute left-2 top-2 rounded-md bg-slate-900/80 px-2 py-0.5 text-[11px] font-semibold text-white">
                    {photo.sizeKB} KB
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemove(photo.id)}
                    aria-label="Eliminar fotografía"
                    className="absolute right-2 top-2 rounded-lg bg-red-600/90 p-1.5 text-white shadow hover:bg-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-2 p-2.5">
                  <select
                    value={photo.tag}
                    onChange={(e) => handleTagChange(photo.id, e.target.value as PhotoTag)}
                    aria-label="Etiqueta de fotografía"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none"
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
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2.5 text-xs text-slate-600">
          <ImagePlus className="h-4 w-4 shrink-0 text-slate-400" />
          <span>Agrega de 1 a {maxPhotos} fotos para respaldar el servicio realizado.</span>
        </div>
      )}
    </div>
  );
}
