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
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PenTool className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            Firma de conformidad del cliente
          </span>
        </div>
        {hasStroke && signatureBlob && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Firma capturada
          </span>
        )}
      </div>

      {/* Nombre de quien firma */}
      <div>
        <label
          htmlFor="signed-by-name"
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
        >
          Nombre completo de quien recibe / firma
        </label>
        <div className="relative">
          <UserCheck className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            id="signed-by-name"
            type="text"
            value={signedByName}
            onChange={(e) => onSignedByNameChange(e.target.value)}
            placeholder="Ej. Ing. Laura Méndez"
            maxLength={150}
            className="field-input pl-10"
          />
        </div>
      </div>

      {/* Área táctil del canvas (superficie blanca de alto contraste para exportación PNG nítida) */}
      <div className="space-y-2">
        <div
          ref={containerRef}
          className="relative overflow-hidden rounded-2xl border-2 border-slate-300 bg-white shadow-inner touch-none transition-colors focus-within:border-indigo-500 dark:border-slate-700"
        >
          <SignatureCanvas
            ref={sigRef}
            penColor="#0f172a"
            minWidth={1.8}
            maxWidth={3.2}
            onEnd={exportSignatureBlob}
            canvasProps={{
              width: canvasWidth,
              height: 196,
              className: 'block w-full cursor-crosshair touch-none',
              'aria-label': 'Lienzo de firma táctil',
            }}
          />
          {!hasStroke && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1">
              <span className="text-sm font-semibold text-slate-300">
                Firme aquí con el dedo o stylus
              </span>
            </div>
          )}
          <div className="pointer-events-none absolute bottom-6 left-6 right-6 border-b border-dashed border-slate-300" />
          <span className="pointer-events-none absolute bottom-1.5 right-4 text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Conformidad
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {hasStroke
              ? 'La firma se guardará en PNG al registrar la bitácora.'
              : 'Opcional: puedes guardar sin firma y recabarla después.'}
          </p>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Eraser className="h-3.5 w-3.5" />
            Limpiar
          </button>
        </div>
      </div>
    </div>
  );
}
