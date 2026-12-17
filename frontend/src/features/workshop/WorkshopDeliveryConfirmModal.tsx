import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Loader2,
  PenTool,
  Plug,
  X,
} from 'lucide-react';
import type { WorkshopOrder } from '../../types/workshop';
import { formatOrderCode, formatQuetzales } from './utils';

interface WorkshopDeliveryConfirmModalProps {
  order: WorkshopOrder | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onGoToSignDelivery: (orderId: string) => void;
  onConfirmWithoutSignature: (orderId: string) => void;
}

export function WorkshopDeliveryConfirmModal({
  order,
  isSubmitting,
  onCancel,
  onGoToSignDelivery,
  onConfirmWithoutSignature,
}: WorkshopDeliveryConfirmModalProps) {
  const primaryButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!order) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const rafId = window.requestAnimationFrame(() => {
      primaryButtonRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
    };
  }, [order]);

  useEffect(() => {
    if (!order) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [order, isSubmitting, onCancel]);

  if (!order || typeof document === 'undefined') return null;

  const accessories: string[] = [];
  if (order.has_charger) accessories.push('Cargador');
  if (order.has_bag) accessories.push('Maletín');

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="workshop-delivery-confirm-title"
      onClick={() => {
        if (!isSubmitting) onCancel();
      }}
      className="fixed inset-0 z-modal flex items-end justify-center bg-ink/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-card border border-rule-2 bg-paper-2 p-5 text-ink sm:rounded-card"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border border-ok/40 bg-ok-soft text-ok">
              <PenTool className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="workshop-delivery-confirm-title"
                className="max-w-none text-base font-medium text-ink"
              >
                Confirmar entrega de equipo
              </h2>
              <p className="truncate text-xs text-muted">
                <span className="measured font-medium text-ink-2">
                  {formatOrderCode(order.order_number)}
                </span>{' '}
                · {order.client_name}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            aria-label="Cancelar confirmación de entrega"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted transition-colors duration-micro hover:bg-paper-3 hover:text-ink sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          {/* Resumen operativo rápido */}
          <div className="rounded-card border border-rule bg-paper-3 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Equipo</span>
              <span className="truncate font-medium text-ink">{order.device_model}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Total registrado</span>
              <span className="measured font-medium text-ink">
                {formatQuetzales(order.total_amount)}
              </span>
            </div>
            {accessories.length > 0 && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-muted">Devolver con</span>
                <div className="flex flex-wrap justify-end gap-1">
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
            )}
          </div>

          <div
            role="note"
            className="flex items-start gap-2 rounded-pill border border-accent/45 bg-accent-soft px-3.5 py-2.5 text-ink"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span className="leading-relaxed">
              Al pasar a <strong>Listo / Entregado</strong> se bloquea la edición de ficha,
              fotos y repuestos. Para incluir la firma del cliente en la boleta PDF, completa
              la entrega desde el detalle.
            </span>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2 border-t border-rule pt-4 safe-bottom">
          <button
            ref={primaryButtonRef}
            type="button"
            disabled={isSubmitting}
            onClick={() => onGoToSignDelivery(order.id)}
            className="btn-primary w-full justify-center"
          >
            <PenTool className="h-4 w-4" />
            <span>Ir al detalle para entregar y firmar</span>
          </button>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onCancel}
              className="btn-secondary flex-1 justify-center sm:flex-none"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onConfirmWithoutSignature(order.id)}
              className="btn-secondary flex-1 justify-center border-rule-2 text-ink-2 sm:flex-none"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-ok" />
              )}
              <span>Marcar entregado sin firma</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
