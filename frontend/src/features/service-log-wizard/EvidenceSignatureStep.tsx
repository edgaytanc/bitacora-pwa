import type { RefObject } from 'react';
import { CheckCircle2, Clock, CloudOff } from 'lucide-react';
import { CameraCapture, type CapturedPhotoItem } from '../../components/CameraCapture';
import { SignaturePad, type SignaturePadHandle } from '../../components/SignaturePad';
import { SERVICE_TYPE_LABELS, type ServiceType } from '../../types';

interface EvidenceSignatureStepProps {
  photos: CapturedPhotoItem[];
  onPhotosChange: (photos: CapturedPhotoItem[]) => void;
  signaturePadRef: RefObject<SignaturePadHandle>;
  signedByName: string;
  onSignedByNameChange: (name: string) => void;
  signatureBlob: Blob | null;
  onSignatureChange: (blob: Blob | null) => void;
  signedByNameError?: string;
  signedByNameRef: RefObject<HTMLInputElement>;
  clientName?: string;
  serviceType: ServiceType;
  checkedCount: number;
  checklistTotal: number;
  isOnline: boolean;
}

export function EvidenceSignatureStep({
  photos,
  onPhotosChange,
  signaturePadRef,
  signedByName,
  onSignedByNameChange,
  signatureBlob,
  onSignatureChange,
  signedByNameError,
  signedByNameRef,
  clientName,
  serviceType,
  checkedCount,
  checklistTotal,
  isOnline,
}: EvidenceSignatureStepProps) {
  const hasSignature = Boolean(signatureBlob);

  return (
    <section className="surface-card space-y-6 p-4 sm:p-6">
      <CameraCapture photos={photos} onChange={onPhotosChange} maxPhotos={3} />

      <div className="border-t border-rule pt-5">
        <SignaturePad
          ref={signaturePadRef}
          signedByName={signedByName}
          onSignedByNameChange={onSignedByNameChange}
          signatureBlob={signatureBlob}
          onSignatureChange={onSignatureChange}
          nameError={signedByNameError}
          nameInputRef={signedByNameRef}
        />
      </div>

      {/* Resumen previo al guardado con indicador explícito de firma (M-05) */}
      <div className="space-y-2.5 rounded-pill border border-rule bg-paper-3 p-3.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-2">
          <span>
            <span className="text-muted">Cliente:</span>{' '}
            <span className="font-medium text-ink">{clientName || '—'}</span>
          </span>
          <span>
            <span className="text-muted">Servicio:</span>{' '}
            <span className="font-medium text-ink">{SERVICE_TYPE_LABELS[serviceType]}</span>
          </span>
          <span>
            <span className="text-muted">Checklist:</span>{' '}
            <span className="measured font-medium text-ink">
              {checkedCount}/{checklistTotal}
            </span>
          </span>
          <span>
            <span className="text-muted">Fotos:</span>{' '}
            <span className="measured font-medium text-ink">{photos.length}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2">
          {hasSignature ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-ok">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>
                Firma: Capturada
                {signedByName.trim() ? ` (${signedByName.trim()})` : ''}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-medium text-accent">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>Sin firma — se guardará pendiente de firma</span>
            </span>
          )}

          {!isOnline && (
            <span className="inline-flex items-center gap-1 font-medium text-accent">
              <CloudOff className="h-3.5 w-3.5 shrink-0" />
              <span>Se guardará en cola offline</span>
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
