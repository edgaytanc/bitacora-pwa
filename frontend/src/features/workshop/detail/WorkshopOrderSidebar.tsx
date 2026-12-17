import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Barcode,
  Check,
  Clock,
  Copy,
  Download,
  Flame,
  History,
  Loader2,
  Printer,
  RefreshCw,
} from 'lucide-react';
import {
  WORKSHOP_ALL_STATUSES,
  WORKSHOP_STATUS_LABELS,
  type WorkshopOrderDetail,
  type WorkshopStatus,
} from '../../../types/workshop';
import {
  formatQuetzales,
  formatWorkshopDate,
  getWorkshopStatusBadgeClasses,
} from '../utils';

interface WorkshopOrderSidebarProps {
  order: WorkshopOrderDetail;
  canModify: boolean;
  isOnline: boolean;
  changingStatus: boolean;
  loadingPdf: boolean;
  onRequestStatusChange: (nextStatus: WorkshopStatus, notes: string) => Promise<void>;
  onOpenDeliveryFlow: () => void;
  onPrintPdf: () => void;
  onDownloadPdf: () => void;
}

export function WorkshopOrderSidebar({
  order,
  canModify,
  isOnline,
  changingStatus,
  loadingPdf,
  onRequestStatusChange,
  onOpenDeliveryFlow,
  onPrintPdf,
  onDownloadPdf,
}: WorkshopOrderSidebarProps) {
  const [selectedStatus, setSelectedStatus] = useState<WorkshopStatus>(order.status);
  const [statusNotes, setStatusNotes] = useState('');
  const [copiedBarcode, setCopiedBarcode] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedStatus(order.status);
    setStatusNotes('');
  }, [order.id, order.status]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyBarcode = async () => {
    try {
      await navigator.clipboard.writeText(order.barcode_value);
      setCopiedBarcode(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedBarcode(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      // Silencioso si clipboard no está disponible
    }
  };

  const handleStatusSubmit = async () => {
    if (selectedStatus === order.status) return;
    if (selectedStatus === 'DELIVERED') {
      onOpenDeliveryFlow();
      return;
    }
    await onRequestStatusChange(selectedStatus, statusNotes.trim());
    setStatusNotes('');
  };

  const hasStatusChanged = selectedStatus !== order.status;

  return (
    <aside className="space-y-4 lg:col-span-4">
      {/* 1. Boleta PDF y Selector de Estado */}
      <div className="surface-card space-y-4 p-5">
        <div className="space-y-2">
          <button
            type="button"
            onClick={onPrintPdf}
            disabled={loadingPdf || !isOnline}
            className="btn-primary min-h-[44px] w-full justify-center text-sm"
          >
            {loadingPdf ? (
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <Printer className="h-4 w-4" />
            )}
            <span>{loadingPdf ? 'Generando boleta…' : 'Imprimir Boleta (PDF)'}</span>
          </button>

          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={loadingPdf || !isOnline}
            className="btn-secondary min-h-[40px] w-full justify-center text-xs sm:min-h-[36px]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Descargar archivo PDF</span>
          </button>
        </div>

        <div className="space-y-2.5 border-t border-rule pt-4">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="sidebar-order-status"
              className="text-xs font-medium text-muted"
            >
              Estado actual de la orden
            </label>
            <span
              className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${getWorkshopStatusBadgeClasses(order.status)}`}
            >
              {WORKSHOP_STATUS_LABELS[order.status]}
            </span>
          </div>

          {canModify ? (
            <div className="space-y-2.5">
              <select
                id="sidebar-order-status"
                value={selectedStatus}
                disabled={changingStatus || !isOnline}
                onChange={(e) => setSelectedStatus(e.target.value as WorkshopStatus)}
                className="field-input"
              >
                {WORKSHOP_ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {WORKSHOP_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>

              {hasStatusChanged && selectedStatus !== 'DELIVERED' && (
                <input
                  type="text"
                  value={statusNotes}
                  onChange={(e) => setStatusNotes(e.target.value)}
                  placeholder="Nota opcional del cambio de estado…"
                  maxLength={240}
                  className="field-input text-xs"
                />
              )}

              {hasStatusChanged && (
                <button
                  type="button"
                  onClick={() => void handleStatusSubmit()}
                  disabled={changingStatus || !isOnline}
                  className="btn-secondary min-h-[40px] w-full justify-center border-accent/50 text-xs font-medium text-accent hover:bg-accent-soft sm:min-h-[36px]"
                >
                  {changingStatus ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {selectedStatus === 'DELIVERED'
                      ? 'Continuar a firma de entrega'
                      : `Cambiar a «${WORKSHOP_STATUS_LABELS[selectedStatus]}»`}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <p className="rounded-pill border border-rule bg-paper-3 px-3 py-2 text-xs text-muted">
              Solo lectura para tu usuario en esta orden.
            </p>
          )}
        </div>
      </div>

      {/* 2. Resumen Financiero y Urgencia */}
      <div className="surface-card space-y-3.5 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="max-w-none text-sm font-medium text-ink">Resumen Financiero</h2>
          {order.is_urgent ? (
            <span className="inline-flex items-center gap-1 rounded border border-bad/40 bg-bad-soft px-2 py-0.5 text-[11px] font-medium text-bad">
              <Flame className="h-3 w-3" />
              Celeridad
            </span>
          ) : (
            <span className="rounded border border-rule bg-paper-3 px-2 py-0.5 text-[11px] font-medium text-muted">
              Prioridad normal
            </span>
          )}
        </div>

        <div className="rounded-card border border-rule bg-paper-3 p-3.5 text-right">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
            Total cotizado / trabajos
          </p>
          <p className="measured mt-0.5 text-2xl font-semibold text-ink">
            {formatQuetzales(order.total_amount)}
          </p>
          <p className="measured mt-0.5 text-xs text-muted">
            {order.items.length} {order.items.length === 1 ? 'ítem' : 'ítems'} registrados
          </p>
        </div>

        <dl className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 border-b border-rule pb-2">
            <dt className="text-muted">Fecha de ingreso</dt>
            <dd className="measured font-medium text-ink">
              {formatWorkshopDate(order.created_at)}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-2 border-b border-rule pb-2">
            <dt className="text-muted">Fecha de entrega</dt>
            <dd className="measured font-medium text-ink">
              {order.delivered_at ? formatWorkshopDate(order.delivered_at) : 'Pendiente'}
            </dd>
          </div>

          <div className="flex items-center justify-between gap-2 border-b border-rule pb-2">
            <dt className="text-muted">Registrada por</dt>
            <dd className="text-right font-medium text-ink">
              {order.created_by_name || '—'}
            </dd>
          </div>

          <div className="space-y-1.5 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <dt className="inline-flex items-center gap-1 text-muted">
                <Barcode className="h-3.5 w-3.5" />
                <span>Código de barras</span>
              </dt>
              <button
                type="button"
                onClick={() => void handleCopyBarcode()}
                className={`inline-flex min-h-[28px] items-center gap-1 rounded-pill border px-2 py-0.5 text-[11px] font-medium transition-colors duration-micro ${
                  copiedBarcode
                    ? 'border-ok/40 bg-ok-soft text-ok'
                    : 'border-rule bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
                }`}
              >
                {copiedBarcode ? (
                  <>
                    <Check className="h-3 w-3" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
            <dd className="measured rounded-pill border border-rule bg-paper-3 px-3 py-1.5 text-center text-xs font-medium tracking-wider text-ink">
              {order.barcode_value}
            </dd>
          </div>
        </dl>
      </div>

      {/* 3. Línea de tiempo del historial de cambios de estado */}
      <div className="surface-card space-y-3.5 p-5">
        <h2 className="flex max-w-none items-center gap-2 text-sm font-medium text-ink">
          <History className="h-4 w-4 text-cool" />
          <span>Historial de Estados</span>
          <span className="measured text-xs text-muted">
            ({order.status_history.length})
          </span>
        </h2>

        <ol className="relative space-y-3.5 border-l border-rule pl-4">
          {order.status_history.map((entry) => (
            <li key={entry.id} className="relative space-y-1 text-xs">
              <span
                aria-hidden="true"
                className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-paper-2 bg-accent"
              />

              <div className="flex flex-wrap items-center gap-1.5">
                {entry.from_status && (
                  <>
                    <span className="rounded border border-rule bg-paper-3 px-1.5 py-0.5 text-[10px] font-medium text-muted">
                      {WORKSHOP_STATUS_LABELS[entry.from_status] ?? entry.from_status}
                    </span>
                    <ArrowRight className="h-3 w-3 text-muted" />
                  </>
                )}
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${getWorkshopStatusBadgeClasses(entry.to_status)}`}
                >
                  {WORKSHOP_STATUS_LABELS[entry.to_status] ?? entry.to_status}
                </span>
              </div>

              {entry.notes && (
                <p className="whitespace-pre-wrap text-ink-2">{entry.notes}</p>
              )}

              <p className="measured flex items-center gap-1.5 text-[11px] text-muted">
                <Clock className="h-3 w-3 shrink-0" />
                <span>{formatWorkshopDate(entry.changed_at)}</span>
                {entry.changed_by_name && (
                  <>
                    <span>·</span>
                    <span className="truncate">{entry.changed_by_name}</span>
                  </>
                )}
              </p>
            </li>
          ))}

          {/* Evento base de creación de orden */}
          <li className="relative space-y-1 text-xs">
            <span
              aria-hidden="true"
              className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-paper-2 bg-muted"
            />
            <div className="flex items-center gap-1.5">
              <span className="rounded border border-rule bg-paper-3 px-1.5 py-0.5 text-[10px] font-medium text-ink-2">
                Orden creada
              </span>
            </div>
            <p className="measured flex items-center gap-1.5 text-[11px] text-muted">
              <Clock className="h-3 w-3 shrink-0" />
              <span>{formatWorkshopDate(order.created_at)}</span>
              {order.created_by_name && (
                <>
                  <span>·</span>
                  <span className="truncate">{order.created_by_name}</span>
                </>
              )}
            </p>
          </li>
        </ol>
      </div>
    </aside>
  );
}
