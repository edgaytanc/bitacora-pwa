import { useCallback, useEffect, useRef, useState } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { CheckCircle2, Eraser, PenTool, UserCheck } from 'lucide-react';

interface SignaturePadProps {
  signedByName: string;
  onSignedByNameChange: (name: string) => void;
  signatureBlob: Blob | null;
  onSignatureChange: (blob: Blob | null) => void;
}

export function SignaturePad({
  signedByName,
  onSignedByNameChange,
  signatureBlob,
  onSignatureChange,
}: SignaturePadProps) {
  const sigRef = useRef<SignatureCanvas | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(320);
  const [hasStroke, setHasStroke] = useState(Boolean(signatureBlob));

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const nextWidth = Math.max(240, Math.floor(el.clientWidth));
      setCanvasWidth((prev) => (Math.abs(prev - nextWidth) > 4 ? nextWidth : prev));
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const exportSignatureBlob = useCallback(() => {
    const pad = sigRef.current;
    if (!pad || pad.isEmpty()) {
      setHasStroke(false);
      onSignatureChange(null);
      return;
    }

    setHasStroke(true);
    const canvas = pad.getTrimmedCanvas();
    canvas.toBlob(
      (blob) => {
        if (blob) {
          onSignatureChange(blob);
        }
      },
      'image/png',
      1.0
    );
  }, [onSignatureChange]);

  const handleClear = () => {
    sigRef.current?.clear();
    setHasStroke(false);
    onSignatureChange(null);
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PenTool className="h-4 w-4 text-accent" />
          <span className="text-sm font-medium text-ink">
            Firma de conformidad del cliente
          </span>
        </div>
        {hasStroke && signatureBlob && (
          <span className="inline-flex items-center gap-1 rounded border border-ok/30 bg-ok-soft px-2 py-0.5 text-xs font-medium text-ok">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Firma capturada
          </span>
        )}
      </div>

      <div>
        <label
          htmlFor="signed-by-name"
          className="mb-1.5 block text-xs font-medium text-muted"
        >
          Nombre completo de quien recibe o firma
        </label>
        <div className="relative">
          <UserCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            id="signed-by-name"
            type="text"
            value={signedByName}
            onChange={(e) => onSignedByNameChange(e.target.value)}
            placeholder="Ej. Ing. Laura Méndez"
            maxLength={150}
            className="field-input pl-9"
          />
        </div>
      </div>

      {/* Área táctil del canvas (superficie clara de alto contraste para exportación PNG nítida) */}
      <div className="space-y-2">
        <div
          ref={containerRef}
          className="relative overflow-hidden rounded-card border border-rule-2 bg-paper-2 touch-none transition-colors duration-micro focus-within:border-accent"
        >
          <SignatureCanvas
            ref={sigRef}
            penColor="#14181f"
            minWidth={1.8}
            maxWidth={3.2}
            onEnd={exportSignatureBlob}
            canvasProps={{
              width: canvasWidth,
              height: 196,
              className: 'block w-full cursor-crosshair touch-none bg-signature-canvas',
              'aria-label': 'Lienzo de firma táctil',
            }}
          />
          {!hasStroke && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1">
              <span className="text-sm font-medium text-muted">
                Firme aquí con el dedo o stylus
              </span>
            </div>
          )}
          <div className="pointer-events-none absolute bottom-6 left-6 right-6 border-b border-dashed border-rule-2" />
          <span className="pointer-events-none absolute bottom-1.5 right-4 text-xs text-muted">
            Conformidad
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-muted">
            {hasStroke
              ? 'La firma se guardará en PNG al registrar la bitácora.'
              : 'Opcional: puedes guardar sin firma y recabarla después.'}
          </p>
          <button
            type="button"
            onClick={handleClear}
            className="btn-secondary min-h-0 px-3 py-1.5 text-xs"
          >
            <Eraser className="h-3.5 w-3.5" />
            Limpiar
          </button>
        </div>
      </div>
    </div>
  );
}
