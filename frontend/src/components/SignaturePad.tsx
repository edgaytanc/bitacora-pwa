import { useCallback, useEffect, useRef, useState } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { CheckCircle2, Eraser, PenTool } from 'lucide-react';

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

  // Ajustar ancho del canvas al contenedor sin perder nitidez ni desalinear el toque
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
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <PenTool className="h-4 w-4 text-blue-600" />
          <span className="text-sm font-semibold text-slate-900">Firma de conformidad del cliente</span>
        </div>
        {hasStroke && signatureBlob && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Capturada
          </span>
        )}
      </div>

      {/* Nombre de quien firma */}
      <div>
        <label
          htmlFor="signed-by-name"
          className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600"
        >
          Nombre completo de quien recibe / firma
        </label>
        <input
          id="signed-by-name"
          type="text"
          value={signedByName}
          onChange={(e) => onSignedByNameChange(e.target.value)}
          placeholder="Ej. Ing. Laura Méndez"
          maxLength={150}
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        />
      </div>

      {/* Área táctil del canvas */}
      <div className="space-y-2">
        <div
          ref={containerRef}
          className="relative overflow-hidden rounded-xl border-2 border-slate-300 bg-white shadow-inner touch-none"
        >
          <SignatureCanvas
            ref={sigRef}
            penColor="#0f172a"
            minWidth={1.8}
            maxWidth={3.2}
            onEnd={exportSignatureBlob}
            canvasProps={{
              width: canvasWidth,
              height: 190,
              className: 'block w-full cursor-crosshair touch-none',
              'aria-label': 'Lienzo de firma táctil',
            }}
          />
          {!hasStroke && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="text-sm font-medium text-slate-300">Firme aquí con el dedo</span>
            </div>
          )}
          <div className="pointer-events-none absolute bottom-5 left-6 right-6 border-b border-dashed border-slate-300" />
        </div>

        <div className="flex items-center justify-between">
          <p className="text-xs text-slate-500">
            {hasStroke
              ? 'La firma se guardará en PNG al registrar la bitácora.'
              : 'Opcional: puedes guardar sin firma y recabarla después.'}
          </p>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95"
          >
            <Eraser className="h-3.5 w-3.5" />
            Limpiar
          </button>
        </div>
      </div>
    </div>
  );
}
