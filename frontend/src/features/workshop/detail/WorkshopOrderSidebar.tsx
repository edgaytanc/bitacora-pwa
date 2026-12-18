import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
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
import { copyTextWithFallback } from '../../../utils/clipboard';

interface WorkshopOrderSidebarProps {
  order: WorkshopOrderDetail;
  canModify: boolean;
  isAdmin: boolean;
  isOnline: boolean;
  changingStatus: boolean;
  showDeliveryPanel: boolean;
  pdfLoadingMode: 'print' | 'download' | null;
  onRequestStatusChange: (nextStatus: WorkshopStatus, notes: string) => Promise<void>;
  onOpenDeliveryFlow: () => void;
  onPrintPdf: () => void;
  onDownloadPdf: () => void;
}

export function WorkshopOrderSidebar({
  order,
  canModify,
  isAdmin,
  isOnline,
  changingStatus,
  showDeliveryPanel,
  pdfLoadingMode,
  onRequestStatusChange,
  onOpenDeliveryFlow,
  onPrintPdf,
  onDownloadPdf,
}: WorkshopOrderSidebarProps) {
  const [selectedStatus, setSelectedStatus] = useState<WorkshopStatus>(order.status);
  const [statusNotes, setStatusNotes] = useState('');
  const [confirmCancelStatus, setConfirmCancelStatus] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const copyTimerRef = useRef<number | null>(null);
  const prevShowDeliveryRef = useRef<boolean>(showDeliveryPanel);

  useEffect(() => {
    setSelectedStatus(order.status);
    setStatusNotes('');
    setConfirmCancelStatus(false);
  }, [order.id, order.status]);

  // Al cancelar el panel de firma de entrega, devolver el dropdown al estado real (HIGH-13)
  useEffect(() => {
    const wasOpen = prevShowDeliveryRef.current;
    prevShowDeliveryRef.current = showDeliveryPanel;
    if (wasOpen && !showDeliveryPanel && order.status !== 'DELIVERED') {
      setSelectedStatus((prev) => (prev === 'DELIVERED' ? order.status : prev));
    }
  }, [showDeliveryPanel, order.status]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyBarcode = async () => {
    const ok = await copyTextWithFallback(order.barcode_value);
    setCopyStatus(ok ? 'copied' : 'error');
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyStatus('idle');
      copyTimerRef.current = null;
    }, 2200);
  };

  const isTerminalOrder = order.status === 'DELIVERED' || order.status === 'CANCELLED';
  const canChangeStatus = canModify && (!isTerminalOrder || isAdmin);
  const availableStatuses: WorkshopStatus[] = isTerminalOrder
    ? WORKSHOP_ALL_STATUSES.filter(
        (st) => st === order.status || (st !== 'DELIVERED' && st !== 'CANCELLED')
      )
    : WORKSHOP_ALL_STATUSES;
  const requiresReopenNotes = isTerminalOrder && selectedStatus !== order.status;

  const handleStatusSubmit = async () => {
    if (selectedStatus === order.status) return;
    if (requiresReopenNotes && !statusNotes.trim()) return;
    if (selectedStatus === 'DELIVERED') {
      onOpenDeliveryFlow();
      return;
    }
    if (selectedStatus === 'CANCELLED' && !confirmCancelStatus) {
      setConfirmCancelStatus(true);
      return;
    }
    setConfirmCancelStatus(false);
    await onRequestStatusChange(selectedStatus, statusNotes.trim());
    setStatusNotes('');
  };

  const hasStatusChanged = selectedStatus !== order.status;
  const isPdfBusy = pdfLoadingMode !== null;

  return (
    <aside className="space-y-4 lg:col-span-4">
      {/* 1. Boleta PDF y Selector de Estado */}
      <div className="surface-card space-y-4 p-5">
        <div className="space-y-2">
          <button
            type="button"
            onClick={onPrintPdf}
            disabled={isPdfBusy || !isOnline}
            className="btn-primary min-h-[44px] w-full justify-center text-sm"
          >
            {pdfLoadingMode === 'print' ? (
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <Printer className="h-4 w-4" />
            )}
            <span>
              {pdfLoadingMode === 'print' ? 'Generando boleta…' : 'Imprimir Boleta (PDF)'}
            </span>
          </button>

          <button
            type="button"
            onClick={onDownloadPdf}
            disabled={isPdfBusy || !isOnline}
            className="btn-secondary min-h-[44px] w-full justify-center text-xs sm:min-h-[36px]"
          >
            {pdfLoadingMode === 'download' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>
              {pdfLoadingMode === 'download' ? 'Descargando PDF…' : 'Descargar archivo PDF'}
            </span>
          </button>
        </div>

        <div className="space-y-2.5 border-t border-rule pt-4">
          <label
            htmlFor="sidebar-order-status"
            className="block text-xs font-medium text-muted"
          >
            Estado de la orden
          </label>

          {canChangeStatus ? (
            <div className="space-y-2.5">
              <select
                id="sidebar-order-status"
                value={selectedStatus}
                disabled={changingStatus || !isOnline}
                onChange={(e) => {
                  setSelectedStatus(e.target.value as WorkshopStatus);
                  setConfirmCancelStatus(false);
                }}
                className="field-input"
              >
                {availableStatuses.map((st) => (
                  <option key={st} value={st}>
                    {WORKSHOP_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>

              {hasStatusChanged && selectedStatus !== 'DELIVERED' && (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={statusNotes}
                    onChange={(e) => setStatusNotes(e.target.value)}
                    placeholder={
                      requiresReopenNotes
                        ? 'Motivo de reapertura (obligatorio)…'
                        : selectedStatus === 'CANCELLED'
                          ? 'Motivo de cancelación (recomendado)…'
                          : 'Nota opcional del cambio de estado…'
                    }
                    maxLength={240}
                    className="field-input sm:text-xs"
                  />
                  {requiresReopenNotes && order.status === 'DELIVERED' && (
                    <p className="text-[11px] text-accent">
                      Al reabrir una orden entregada, se limpiará la fecha y firma de entrega previa.
                    </p>
                  )}
                </div>
              )}

              {/* Confirmación destructiva explícita para CANCELLED (C-05) */}
              {hasStatusChanged && selectedStatus === 'CANCELLED' && confirmCancelStatus ? (
                <div
                  role="alert"
                  className="space-y-2.5 rounded-card border border-bad/45 bg-bad-soft p-3 text-xs"
                >
                  <div className="flex items-start gap-2 font-medium text-bad">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      ¿Confirmas cancelar esta orden? Quedará oculta del flujo activo del tablero Kanban.
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={changingStatus}
                      onClick={() => {
                        setConfirmCancelStatus(false);
                        setSelectedStatus(order.status);
                      }}
                      className="btn-secondary min-h-[44px] px-3 py-1 text-xs sm:min-h-[32px]"
                    >
                      Mantener
                    </button>
                    <button
                      type="button"
                      disabled={changingStatus || !isOnline}
                      onClick={() => void handleStatusSubmit()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-bad bg-bad px-3 py-1 text-xs font-medium text-bad-ink transition-colors duration-micro hover:opacity-90 disabled:opacity-50 sm:min-h-[32px]"
                    >
                      {changingStatus && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                      )}
                      <span>Confirmar cancelación</span>
                    </button>
                  </div>
                </div>
              ) : hasStatusChanged ? (
                <button
                  type="button"
                  onClick={() => void handleStatusSubmit()}
                  disabled={
                    changingStatus ||
                    !isOnline ||
                    (requiresReopenNotes && !statusNotes.trim())
                  }
                  className={
                    selectedStatus === 'CANCELLED'
                      ? 'btn-danger min-h-[44px] w-full justify-center text-xs sm:min-h-[36px]'
                      : 'btn-secondary min-h-[44px] w-full justify-center border-accent/50 text-xs font-medium text-accent hover:bg-accent-soft sm:min-h-[36px]'
                  }
                >
                  {changingStatus ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {selectedStatus === 'DELIVERED'
                      ? 'Continuar a firma de entrega'
                      : selectedStatus === 'CANCELLED'
                        ? 'Cancelar orden…'
                        : requiresReopenNotes
                          ? `Reabrir como «${WORKSHOP_STATUS_LABELS[selectedStatus]}»`
                          : `Cambiar a «${WORKSHOP_STATUS_LABELS[selectedStatus]}»`}
                  </span>
                </button>
              ) : null}
            </div>
          ) : (
            <p className="rounded-pill border border-rule bg-paper-3 px-3 py-2 text-xs text-muted">
              {isTerminalOrder && canModify
                ? `Orden ${order.status === 'DELIVERED' ? 'entregada' : 'cancelada'}. Solo un administrador puede reabrirla.`
                : 'Solo lectura para tu usuario en esta orden.'}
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
                className={`inline-flex min-h-[44px] items-center gap-1 rounded-pill border px-3 py-1 text-xs font-medium transition-colors duration-micro sm:min-h-[28px] sm:px-2 sm:py-0.5 sm:text-[11px] ${
                  copyStatus === 'copied'
                    ? 'border-ok/40 bg-ok-soft text-ok'
                    : copyStatus === 'error'
                      ? 'border-bad/40 bg-bad-soft text-bad'
                      : 'border-rule bg-paper-2 text-ink-2 hover:bg-paper-3 hover:text-ink'
                }`}
              >
                {copyStatus === 'copied' ? (
                  <>
                    <Check className="h-3 w-3" />
                    <span>Copiado</span>
                  </>
                ) : copyStatus === 'error' ? (
                  <>
                    <AlertTriangle className="h-3 w-3" />
                    <span>No disponible</span>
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
                    <span className="rounded border border-rule bg-paper-3 px-1.5 py-0.5 text-[11px] font-medium text-muted">
                      {WORKSHOP_STATUS_LABELS[entry.from_status] ?? entry.from_status}
                    </span>
                    <ArrowRight className="h-3 w-3 text-muted" />
                  </>
                )}
                <span
                  className={`rounded border px-1.5 py-0.5 text-[11px] font-medium ${getWorkshopStatusBadgeClasses(entry.to_status)}`}
                >
                  {WORKSHOP_STATUS_LABELS[entry.to_status] ?? entry.to_status}
                </span>
              </div>

              {entry.notes && (
                <p className="whitespace-pre-wrap text-ink-2">{entry.notes}</p>
              )}

              <p className="flex items-center gap-1.5 text-[11px] text-muted">
                <Clock className="h-3 w-3 shrink-0" />
                <span className="measured">{formatWorkshopDate(entry.changed_at)}</span>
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
              <span className="rounded border border-rule bg-paper-3 px-1.5 py-0.5 text-[11px] font-medium text-ink-2">
                Orden creada
              </span>
            </div>
            <p className="flex items-center gap-1.5 text-[11px] text-muted">
              <Clock className="h-3 w-3 shrink-0" />
              <span className="measured">{formatWorkshopDate(order.created_at)}</span>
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
