import { Camera } from 'lucide-react';
import type { DisplayPhotoItem } from '../../hooks/useLogDetail';
import { PHOTO_TAG_LABELS } from '../../types';

interface LogPhotoGalleryProps {
  photos: DisplayPhotoItem[];
  onSelectPhoto: (index: number, triggerEl: HTMLButtonElement) => void;
}

export function LogPhotoGallery({ photos, onSelectPhoto }: LogPhotoGalleryProps) {
  if (photos.length === 0) return null;

  return (
    <div className="space-y-3 border-t border-rule pt-5">
      <h2 className="flex max-w-none items-center gap-1.5 text-sm font-medium text-ink">
        <Camera className="h-4 w-4 text-accent" />
        <span>Evidencia fotográfica</span>
        <span className="measured text-xs text-muted">({photos.length})</span>
      </h2>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        {photos.map((photo, index) => (
          <figure
            key={photo.id}
            className="overflow-hidden rounded-pill bg-paper-3 ring-1 ring-rule transition-colors duration-micro hover:ring-rule-2"
          >
            <button
              type="button"
              onClick={(e) => onSelectPhoto(index, e.currentTarget)}
              aria-label={`Ampliar foto ${index + 1} de ${photos.length}: ${
                photo.caption || PHOTO_TAG_LABELS[photo.tag]
              }`}
              className="relative block aspect-[4/3] w-full overflow-hidden bg-paper-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <img
                src={photo.url}
                alt={photo.caption || PHOTO_TAG_LABELS[photo.tag]}
                className="h-full w-full object-cover"
              />
              <span className="absolute left-2 top-2 rounded border border-rule bg-paper-2/95 px-2 py-0.5 text-xs font-medium text-ink">
                {PHOTO_TAG_LABELS[photo.tag]}
              </span>
              {photo.uploaded === false && (
                <span className="absolute right-2 top-2 rounded border border-accent/40 bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                  Local
                </span>
              )}
            </button>
            {photo.caption && (
              <figcaption className="line-clamp-2 border-t border-rule bg-paper-2 p-2.5 text-xs text-ink-2">
                {photo.caption}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
    </div>
  );
}
