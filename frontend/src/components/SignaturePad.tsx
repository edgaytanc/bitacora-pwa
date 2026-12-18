import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type RefObject,
} from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { CheckCircle2, Eraser, PenTool, RotateCcw, UserCheck } from 'lucide-react';

const CANVAS_CSS_HEIGHT = 196;
const DEFAULT_SIGNATURE_INK = 'oklch(19% 0.010 250)';

type SignatureData = ReturnType<SignatureCanvas['toData']>;

function resolveSignatureInkColor(): string {
  if (typeof window === 'undefined') return DEFAULT_SIGNATURE_INK;
  const tokenValue = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue('--color-signature-ink')
    .trim();
  return tokenValue || DEFAULT_SIGNATURE_INK;
}

function scaleSignatureData(
  data: SignatureData,
  scaleX: number,
  scaleY: number
): SignatureData {
  if (!Array.isArray(data) || data.length === 0) return data;
  return data.map((group) => {
    if (Array.isArray(group)) {
      return group.map((pt) => ({
        ...pt,
        x: pt.x * scaleX,
        y: pt.y * scaleY,
      }));
    }
    if (group && typeof group === 'object' && 'points' in group) {
      const pointGroup = group as {
        points: Array<{ x: number; y: number; [k: string]: unknown }>;
      };
      return {
        ...pointGroup,
        points: pointGroup.points.map((pt) => ({
          ...pt,
          x: pt.x * scaleX,
          y: pt.y * scaleY,
        })),
      };
    }
    return group;
  }) as SignatureData;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  const parts = dataUrl.split(',');
  if (parts.length < 2) return null;
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(parts[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function canvasToBlobAsync(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
            return;
          }
          try {
            resolve(dataUrlToBlob(canvas.toDataURL('image/png')));
          } catch {
            resolve(null);
          }
        },
        'image/png',
        1.0
      );
    } else {
      try {
        resolve(dataUrlToBlob(canvas.toDataURL('image/png')));
      } catch {
        resolve(null);
      }
    }
  });
}

export interface SignaturePadHandle {
  flushSignature: () => Promise<Blob | null>;
  clear: () => void;
}

interface SignaturePadProps {
  signedByName: string;
  onSignedByNameChange: (name: string) => void;
  signatureBlob: Blob | null;
  onSignatureChange: (blob: Blob | null) => void;
  nameError?: string;
  signatureError?: string;
  helperText?: string;
  nameInputRef?: RefObject<HTMLInputElement>;
}

export const SignaturePad = forwardRef<SignaturePadHandle, SignaturePadProps>(
  function SignaturePad(
    {
      signedByName,
      onSignedByNameChange,
      signatureBlob,
      onSignatureChange,
      nameError,
      signatureError,
      helperText,
      nameInputRef,
    },
    ref
  ) {
    const instanceId = useId();
    const nameInputId = `${instanceId}-signed-by-name`;
    const nameErrorId = `${instanceId}-signed-by-name-error`;

    const sigRef = useRef<SignatureCanvas | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const strokesRef = useRef<SignatureData>([]);
    const canvasCssSizeRef = useRef<{ width: number; height: number }>({
      width: 0,
      height: CANVAS_CSS_HEIGHT,
    });
    const exportSeqRef = useRef(0);

    const [penColor, setPenColor] = useState<string>(() => resolveSignatureInkColor());

    // Si ya existe un signatureBlob al montar (ej. regreso de Paso 1/2 o borrador recuperado),
    // mostrar la vista previa PNG en lugar de un canvas vacío.
    const [showSavedPreview, setShowSavedPreview] = useState<boolean>(() =>
      Boolean(signatureBlob)
    );
    const [hasStroke, setHasStroke] = useState<boolean>(() => Boolean(signatureBlob));

    useEffect(() => {
      setPenColor(resolveSignatureInkColor());
    }, []);

    // Sincronizar si el padre restaura un borrador de forma asíncrona tras el montaje
    useEffect(() => {
      if (signatureBlob && strokesRef.current.length === 0) {
        setShowSavedPreview(true);
        setHasStroke(true);
      } else if (!signatureBlob && showSavedPreview) {
        setShowSavedPreview(false);
        setHasStroke(false);
      }
    }, [signatureBlob, showSavedPreview]);

    const [previewUrl, setPreviewUrl] = useState<string | null>(null);

    useEffect(() => {
      if (!showSavedPreview || !signatureBlob) {
        setPreviewUrl(null);
        return;
      }
      const objectUrl = URL.createObjectURL(signatureBlob);
      setPreviewUrl(objectUrl);
      return () => {
        URL.revokeObjectURL(objectUrl);
      };
    }, [showSavedPreview, signatureBlob]);

    const resizeCanvasPreservingStrokes = useCallback(() => {
      const container = containerRef.current;
      const pad = sigRef.current;
      if (!container || !pad) return;

      const canvas = pad.getCanvas();
      if (!canvas) return;

      const nextWidth = Math.max(240, Math.floor(container.clientWidth));
      const nextHeight = CANVAS_CSS_HEIGHT;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const prevWidth = canvasCssSizeRef.current.width;
      const prevHeight = canvasCssSizeRef.current.height;

      const targetPixelWidth = Math.round(nextWidth * dpr);
      const targetPixelHeight = Math.round(nextHeight * dpr);

      if (
        canvas.width === targetPixelWidth &&
        canvas.height === targetPixelHeight &&
        prevWidth === nextWidth
      ) {
        return;
      }

      // Capturar los trazos actuales antes de redimensionar el buffer del canvas
      const currentData = !pad.isEmpty() ? pad.toData() : strokesRef.current;
      if (Array.isArray(currentData) && currentData.length > 0) {
        strokesRef.current = currentData;
      }

      canvas.width = targetPixelWidth;
      canvas.height = targetPixelHeight;
      canvas.style.width = `${nextWidth}px`;
      canvas.style.height = `${nextHeight}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      const saved = strokesRef.current;
      if (Array.isArray(saved) && saved.length > 0) {
        const scaleX = prevWidth > 0 ? nextWidth / prevWidth : 1;
        const scaleY = prevHeight > 0 ? nextHeight / prevHeight : 1;
        const scaled =
          Math.abs(scaleX - 1) > 0.001 || Math.abs(scaleY - 1) > 0.001
            ? scaleSignatureData(saved, scaleX, scaleY)
            : saved;
        pad.clear();
        pad.fromData(scaled);
        strokesRef.current = scaled;
        setHasStroke(true);
      }

      canvasCssSizeRef.current = { width: nextWidth, height: nextHeight };
    }, []);

    useEffect(() => {
      if (showSavedPreview) return;
      const el = containerRef.current;
      if (!el) return;

      const rafId = window.requestAnimationFrame(() => {
        resizeCanvasPreservingStrokes();
      });

      const observer = new ResizeObserver(() => {
        resizeCanvasPreservingStrokes();
      });
      observer.observe(el);

      return () => {
        window.cancelAnimationFrame(rafId);
        observer.disconnect();
      };
    }, [showSavedPreview, resizeCanvasPreservingStrokes]);

    const exportSignatureBlob = useCallback(async (): Promise<Blob | null> => {
      if (showSavedPreview) {
        return signatureBlob;
      }

      const pad = sigRef.current;
      if (!pad || pad.isEmpty()) {
        strokesRef.current = [];
        setHasStroke(false);
        onSignatureChange(null);
        return null;
      }

      strokesRef.current = pad.toData();
      setHasStroke(true);

      const seq = ++exportSeqRef.current;
      const trimmedCanvas = pad.getTrimmedCanvas();
      const blob = await canvasToBlobAsync(trimmedCanvas);

      if (seq === exportSeqRef.current) {
        onSignatureChange(blob);
      }
      return blob;
    }, [onSignatureChange, showSavedPreview, signatureBlob]);

    const handleClear = useCallback(() => {
      exportSeqRef.current += 1;
      strokesRef.current = [];
      if (showSavedPreview) {
        // El canvas aún no está montado; al desmontar preview el ResizeObserver inicializará su ancho
        canvasCssSizeRef.current = { width: 0, height: CANVAS_CSS_HEIGHT };
      } else {
        // Mantener el ancho CSS real del contenedor para preservar scaleX al rotar pantalla (MED-12)
        const currentWidth = containerRef.current
          ? Math.max(240, Math.floor(containerRef.current.clientWidth))
          : canvasCssSizeRef.current.width;
        canvasCssSizeRef.current = { width: currentWidth, height: CANVAS_CSS_HEIGHT };
      }
      sigRef.current?.clear();
      setShowSavedPreview(false);
      setHasStroke(false);
      onSignatureChange(null);
    }, [onSignatureChange, showSavedPreview]);

    useImperativeHandle(
      ref,
      () => ({
        flushSignature: async () => {
          return exportSignatureBlob();
        },
        clear: () => {
          handleClear();
        },
      }),
      [exportSignatureBlob, handleClear]
    );

    return (
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PenTool className="h-4 w-4 text-accent" />
            <span className="text-sm font-medium text-ink">
              Firma de conformidad del cliente
            </span>
          </div>
          {hasStroke && (signatureBlob || !showSavedPreview) && (
            <span className="inline-flex items-center gap-1 rounded border border-ok/30 bg-ok-soft px-2 py-0.5 text-xs font-medium text-ok">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Firma capturada
            </span>
          )}
        </div>

        <div>
          <label
            htmlFor={nameInputId}
            className="mb-1.5 block text-xs font-medium text-muted"
          >
            Nombre completo de quien recibe o firma
          </label>
          <div className="relative">
            <UserCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              ref={nameInputRef}
              id={nameInputId}
              type="text"
              value={signedByName}
              onChange={(e) => onSignedByNameChange(e.target.value)}
              placeholder="Ej. Ing. Laura Méndez"
              maxLength={150}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? nameErrorId : undefined}
              className={`field-input pl-9 ${nameError ? 'border-bad focus-visible:border-bad' : ''}`}
            />
          </div>
          {nameError && (
            <p
              id={nameErrorId}
              role="alert"
              className="mt-1.5 text-xs font-medium text-bad"
            >
              {nameError}
            </p>
          )}
        </div>

        {/* Área táctil del canvas con tokens invariantes de alto contraste en claro y oscuro */}
        <div className="space-y-2">
          <div
            ref={containerRef}
            className={`relative overflow-hidden rounded-card border bg-signature-canvas touch-none transition-colors duration-micro focus-within:border-accent ${
              signatureError ? 'border-bad' : 'border-rule-2'
            }`}
            style={{ minHeight: `${CANVAS_CSS_HEIGHT}px` }}
          >
            {showSavedPreview && previewUrl ? (
              <div
                className="flex items-center justify-center px-4 py-3"
                style={{ height: `${CANVAS_CSS_HEIGHT}px` }}
              >
                <img
                  src={previewUrl}
                  alt="Firma de conformidad capturada"
                  className="max-h-[156px] max-w-full object-contain"
                />
              </div>
            ) : (
              <SignatureCanvas
                ref={sigRef}
                clearOnResize={false}
                penColor={penColor}
                minWidth={1.8}
                maxWidth={3.2}
                onEnd={() => {
                  void exportSignatureBlob();
                }}
                canvasProps={{
                  className: 'block w-full cursor-crosshair touch-none bg-signature-canvas',
                  style: { height: `${CANVAS_CSS_HEIGHT}px` },
                  'aria-label': 'Lienzo de firma táctil',
                }}
              />
            )}

            {!hasStroke && !showSavedPreview && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1">
                <span className="text-sm font-medium text-signature-muted">
                  Firme aquí con el dedo o stylus
                </span>
              </div>
            )}
            <div className="pointer-events-none absolute bottom-6 left-6 right-6 border-b border-dashed border-signature-rule" />
            <span className="pointer-events-none absolute bottom-1.5 right-4 text-xs font-medium text-signature-muted">
              Conformidad
            </span>
          </div>

          {signatureError && (
            <p role="alert" className="text-xs font-medium text-bad">
              {signatureError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">
              {helperText
                ? helperText
                : hasStroke
                  ? 'La firma se guardará en PNG al registrar la bitácora.'
                  : 'Opcional: puedes guardar sin firma y recabarla después.'}
            </p>
            <div className="flex items-center gap-2">
              {showSavedPreview ? (
                <button
                  type="button"
                  onClick={handleClear}
                  className="btn-secondary min-h-[44px] px-3 py-2 text-xs sm:min-h-[34px] sm:py-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Volver a firmar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleClear}
                  className="btn-secondary min-h-[44px] px-3 py-2 text-xs sm:min-h-[34px] sm:py-1.5"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Limpiar
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }
);
