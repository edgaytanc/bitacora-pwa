import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Loader2,
  PenTool,
  Plug,
  X,
} from 'lucide-react';
import {
  SignaturePad,
  type SignaturePadHandle,
} from '../../../components/SignaturePad';
import type { WorkshopOrderDetail } from '../../../types/workshop';
import { blobToDataUrl, formatQuetzales, formatWorkshopDate } from '../utils';

interface WorkshopSignaturesSectionProps {
  order: WorkshopOrderDetail;
  canModify: boolean;
  isOnline: boolean;
  showDeliveryPanel: boolean;
  isSubmittingDelivery: boolean;
  sectionRef: RefObject<HTMLDivElement>;
  onOpenDeliveryPanel: () => void;
  onCancelDeliveryPanel: () => void;
  onConfirmDelivery: (payload: {
    delivered_to_name: string;
    delivery_signature: string | null;
    notes: string;
  }) => Promise<boolean>;
}

export function WorkshopSignaturesSection({
  order,
  canModify,
  isOnline,
  showDeliveryPanel,
  isSubmittingDelivery,
  sectionRef,
  onOpenDeliveryPanel,
  onCancelDeliveryPanel,
  onConfirmDelivery,
}: WorkshopSignaturesSectionProps) {
  const signPadRef = useRef<SignaturePadHandle | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const [deliveredToName, setDeliveredToName] = useState('');
  const [signatureBlob, setSignatureBlob] = useState<Blob | null>(null);
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [signatureError, setSignatureError] = useState<string | null>(null);

  useEffect(() => {
    if (showDeliveryPanel) {
      setDeliveredToName(
        order.delivered_to_name || order.client_contact_name || order.client_name || ''
      );
      setSignatureBlob(null);
      setDeliveryNotes('');
      setNameError(null);
      setSignatureError(null);
      const rafId = window.requestAnimationFrame(() => {
        sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        nameInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [
    showDeliveryPanel,
    order.id,
    order.delivered_to_name,
    order.client_contact_name,
    order.client_name,
    sectionRef,
  ]);

  const handleConfirm = async (allowWithoutSignature = false) => {
    if (isSubmittingDelivery) return;
    setNameError(null);
    setSignatureError(null);

    const trimmedName = deliveredToName.trim();
    const resolvedBlob = allowWithoutSignature
      ? null
      : signPadRef.current
        ? await signPadRef.current.flushSignature()
        : signatureBlob;

    let hasErr = false;
    if (!trimmedName) {
      setNameError('Ingresa el nombre completo de quien retira el equipo.');
      nameInputRef.current?.focus();
      hasErr = true;
    }
    if (!allowWithoutSignature && !resolvedBlob) {
      setSignatureError(
        'Traza la firma de entrega en el lienzo o elige «Entregar sin firma» si el retiro no requiere trazo digital.'
      );
      hasErr = true;
    }
    if (hasErr) return;

    let dataUrl: string | null = null;
    if (resolvedBlob) {
      try {
        dataUrl = await blobToDataUrl(resolvedBlob);
      } catch {
        setSignatureError('No se pudo procesar la imagen de la firma. Intenta trazarla nuevamente.');
        return;
      }
    }

    const ok = await onConfirmDelivery({
      delivered_to_name: trimmedName,
      delivery_signature: dataUrl,
      notes:
        deliveryNotes.trim() ||
        (dataUrl
          ? `Equipo entregado a ${trimmedName}.`
          : `Equipo entregado sin firma digital a ${trimmedName}.`),
    });
    if (ok) {
      setSignatureBlob(null);
      setDeliveryNotes('');
    }
  };

  const isDelivered = order.status === 'DELIVERED';
  const isCancelled = order.status === 'CANCELLED';
  const isTerminal = isDelivered || isCancelled;

  return (
    <section ref={sectionRef} className="space-y-4 border-t border-rule pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex max-w-none items-center gap-1.5 text-sm font-medium text-ink">
          <PenTool
            className={`h-4 w-4 ${order.delivery_signature ? 'text-ok' : 'text-accent'}`}
          />
          <span>Firmas de Ingreso y Entrega</span>
        </h2>

        {showDeliveryPanel && !isTerminal && (
          <button
            type="button"
            onClick={onCancelDeliveryPanel}
            disabled={isSubmittingDelivery}
            aria-label="Cerrar panel de firma de entrega"
            className="flex h-11 w-11 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Cuadrícula de firmas registradas (Ingreso + Entrega) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {/* Firma de ingreso */}
        <div className="overflow-hidden rounded-card border border-rule bg-paper-2">
          <div className="border-b border-rule bg-paper-3 px-3.5 py-2 text-xs font-medium text-ink-2">
            Firma de ingreso (Recepción)
          </div>
          {order.intake_signature ? (
            <div className="bg-signature-canvas p-4 text-center">
              <img
                src={order.intake_signature}
                alt="Firma de recepción del cliente"
                className="mx-auto max-h-28 w-auto object-contain"
              />
            </div>
          ) : (
            <div className="flex min-h-[112px] items-center justify-center px-4 py-6 text-center text-xs text-muted">
              Sin firma registrada al ingreso.
            </div>
          )}
          <div className="border-t border-rule px-3.5 py-2 text-center text-xs">
            <p className="font-medium text-ink">
              {order.intake_signed_by_name || order.client_contact_name || order.client_name}
            </p>
            <p className="measured text-[11px] text-muted">
              Ingreso: {formatWorkshopDate(order.created_at)}
            </p>
          </div>
        </div>

        {/* Firma de entrega */}
        <div className="overflow-hidden rounded-card border border-rule bg-paper-2">
          <div className="flex items-center justify-between border-b border-rule bg-paper-3 px-3.5 py-2 text-xs font-medium text-ink-2">
            <span>Firma de entrega</span>
            {isDelivered && (
              <span className="inline-flex items-center gap-1 rounded border border-ok/35 bg-ok-soft px-1.5 py-0.5 text-[10px] font-medium text-ok">
                <CheckCircle2 className="h-3 w-3" />
                Entregado
              </span>
            )}
          </div>
          {order.delivery_signature ? (
            <div className="bg-signature-canvas p-4 text-center">
              <img
                src={order.delivery_signature}
                alt="Firma de entrega del cliente"
                className="mx-auto max-h-28 w-auto object-contain"
              />
            </div>
          ) : (
            <div className="flex min-h-[112px] items-center justify-center px-4 py-6 text-center text-xs text-muted">
              {isDelivered
                ? 'Entregado sin trazo de firma digital.'
                : 'Pendiente de firma al momento de retirar el equipo.'}
            </div>
          )}
          <div className="border-t border-rule px-3.5 py-2 text-center text-xs">
            <p className="font-medium text-ink">
              {order.delivered_to_name || 'Pendiente de retiro'}
            </p>
            <p className="measured text-[11px] text-muted">
              {order.delivered_at
                ? `Entregado: ${formatWorkshopDate(order.delivered_at)}`
                : 'Fecha de entrega pendiente'}
            </p>
          </div>
        </div>
      </div>

      {isCancelled && (
        <div className="rounded-card border border-bad/35 bg-bad-soft/40 px-4 py-3 text-xs text-bad">
          Esta orden está cancelada. No es posible registrar firma ni entrega mientras permanezca en estado Cancelado.
        </div>
      )}

      {/* Panel de captura de firma de entrega (al pasar a DELIVERED) */}
      {!isTerminal && canModify && (
        showDeliveryPanel ? (
          <div className="space-y-4 rounded-card border border-ok/45 bg-paper-2 p-4 sm:p-5">
            <div className="space-y-2 border-b border-rule pb-3">
              <div>
                <p className="text-sm font-medium text-ink">
                  Registrar entrega del equipo y firma de conformidad
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  Verifica con el cliente el importe y accesorios a devolver antes de recabar su firma.
                </p>
              </div>

              {/* Resumen de verificación previa a entrega (M-07) */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-pill border border-rule bg-paper-3 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-muted">Total:</span>
                  <span className="measured font-semibold text-ink">
                    {formatQuetzales(order.total_amount)}
                  </span>
                  {order.has_charger && (
                    <span className="inline-flex items-center gap-1 rounded border border-rule-2 bg-paper-2 px-1.5 py-0.5 text-[11px] font-medium text-ink-2">
                      <Plug className="h-3 w-3 text-accent" />
                      Cargador
                    </span>
                  )}
                  {order.has_bag && (
                    <span className="inline-flex items-center gap-1 rounded border border-rule-2 bg-paper-2 px-1.5 py-0.5 text-[11px] font-medium text-ink-2">
                      <Briefcase className="h-3 w-3 text-accent" />
                      Maletín
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-pill border border-accent/40 bg-accent-soft px-3 py-2 text-xs text-ink">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                <span>
                  Al confirmar, la orden pasará a <strong>Listo / Entregado</strong>, se bloqueará la edición de ficha, fotos y repuestos, y la firma aparecerá en la boleta PDF.
                </span>
              </div>
            </div>

            <SignaturePad
              ref={signPadRef}
              signedByName={deliveredToName}
              onSignedByNameChange={(val) => {
                setDeliveredToName(val);
                if (nameError && val.trim()) setNameError(null);
              }}
              signatureBlob={signatureBlob}
              onSignatureChange={(blob) => {
                setSignatureBlob(blob);
                if (signatureError && blob) setSignatureError(null);
              }}
              nameError={nameError || undefined}
              signatureError={signatureError || undefined}
              nameInputRef={nameInputRef}
              helperText="Solicita al cliente o persona que retira el equipo que escriba su nombre y firme de conformidad."
            />

            <div>
              <label
                htmlFor="delivery-status-notes"
                className="mb-1 block text-xs font-medium text-muted"
              >
                Notas de entrega (opcional)
              </label>
              <textarea
                id="delivery-status-notes"
                rows={2}
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                placeholder="Ej. Equipo probado frente al cliente, se entrega con cargador original."
                className="field-input resize-y"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-rule pt-3">
              <button
                type="button"
                onClick={onCancelDeliveryPanel}
                disabled={isSubmittingDelivery}
                className="btn-secondary"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirm(true)}
                disabled={isSubmittingDelivery || !isOnline}
                className="btn-secondary border-rule-2 text-ink-2"
              >
                {isSubmittingDelivery ? (
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-ok" />
                )}
                <span>Entregar sin firma</span>
              </button>
              <button
                type="button"
                onClick={() => void handleConfirm(false)}
                disabled={isSubmittingDelivery || !isOnline}
                className="btn-primary"
              >
                {isSubmittingDelivery ? (
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>Confirmar entrega y firma</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-dashed border-ok/45 bg-paper-3 p-4">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-ink">
                ¿El cliente está retirando el equipo?
              </p>
              <p className="text-xs text-muted">
                Captura el nombre de quien retira y su firma para cerrar la orden como
                Entregada.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenDeliveryPanel}
              disabled={!isOnline || isSubmittingDelivery}
              className="btn-primary min-h-[42px] whitespace-nowrap sm:min-h-[38px]"
            >
              <PenTool className="h-4 w-4" />
              <span>Entregar y firmar</span>
            </button>
          </div>
        )
      )}
    </section>
  );
}
