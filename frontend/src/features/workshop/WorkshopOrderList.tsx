import { Link } from 'react-router-dom';
import {
  Briefcase,
  Building2,
  ChevronRight,
  Cpu,
  Flame,
  HardDrive,
  Loader2,
  Lock,
  Plug,
  User,
  Wrench,
} from 'lucide-react';
import {
  WORKSHOP_KANBAN_COLUMNS,
  WORKSHOP_STATUS_LABELS,
  type WorkshopOrder,
  type WorkshopStatus,
} from '../../types/workshop';
import {
  canModifyWorkshopOrder,
  formatOrderCode,
  formatQuetzales,
  formatWorkshopDate,
  getWorkshopStatusBadgeClasses,
} from './utils';

interface WorkshopOrderListProps {
  orders: WorkshopOrder[];
  currentUserId: string | undefined;
  isAdmin: boolean;
  isReception?: boolean;
  isOnline: boolean;
  updatingOrderIds: Set<string>;
  recentlyUpdatedOrderId: string | null;
  onChangeOrderStatus: (orderId: string, targetStatus: WorkshopStatus) => void;
}

export function WorkshopOrderList({
  orders,
  currentUserId,
  isAdmin,
  isReception = false,
  isOnline,
  updatingOrderIds,
  recentlyUpdatedOrderId,
  onChangeOrderStatus,
}: WorkshopOrderListProps) {
  return (
    <section aria-label="Listado de órdenes de taller" className="surface-card overflow-hidden">
      <div className="hidden items-center justify-between border-b border-rule bg-paper-3 px-4 py-2.5 text-xs font-medium text-muted lg:flex">
        <span>Orden · Cliente · Equipo</span>
        <div className="flex items-center gap-6 pr-8">
          <span className="w-36">Estado</span>
          <span className="w-28 text-right">Importe</span>
        </div>
      </div>

      <div className="divide-y divide-rule">
        {orders.map((order) => {
          const canModify = canModifyWorkshopOrder(order, currentUserId, isAdmin, isReception);
          const isUpdating = updatingOrderIds.has(order.id);
          const isRecentlyUpdated = recentlyUpdatedOrderId === order.id;
          const canInteract = canModify && isOnline && !isUpdating;

          return (
            <article
              key={order.id}
              aria-busy={isUpdating}
              className={`flex flex-col gap-3 p-3.5 transition-colors duration-short sm:p-4 lg:flex-row lg:items-center lg:justify-between ${
                isRecentlyUpdated ? 'bg-ok-soft/30' : 'hover:bg-paper-3/35'
              }`}
            >
              {/* Izquierda: Thumbnail + Info */}
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <Link
                  to={`/workshop/${order.id}`}
                  className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-pill border border-rule bg-paper-3 text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  {order.cover_photo ? (
                    <img
                      src={order.cover_photo}
                      alt={`Ingreso ${formatOrderCode(order.order_number)}`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Wrench className="h-4 w-4" />
                  )}
                </Link>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      to={`/workshop/${order.id}`}
                      className="measured inline-flex items-center rounded border border-rule-2 bg-paper-3 px-2 py-0.5 text-xs font-medium text-ink transition-colors duration-micro hover:border-accent hover:text-accent"
                    >
                      {formatOrderCode(order.order_number)}
                    </Link>

                    <span
                      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${getWorkshopStatusBadgeClasses(order.status)}`}
                    >
                      {WORKSHOP_STATUS_LABELS[order.status]}
                    </span>

                    {order.is_urgent && (
                      <span className="inline-flex items-center gap-1 rounded border border-bad/40 bg-bad-soft px-1.5 py-0.5 text-[11px] font-medium text-bad">
                        <Flame className="h-3 w-3 shrink-0" />
                        Urgente
                      </span>
                    )}
                  </div>

                  <Link to={`/workshop/${order.id}`} className="block min-w-0">
                    <p className="flex items-center gap-1.5 truncate text-sm font-medium text-ink hover:text-accent">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-muted" />
                      <span className="truncate">{order.client_name}</span>
                    </p>
                  </Link>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <span className="inline-flex min-w-0 items-center gap-1 text-ink-2">
                      <Cpu className="h-3.5 w-3.5 shrink-0 text-muted" />
                      <span className="truncate">{order.device_model}</span>
                    </span>
                    {order.serial_number && (
                      <span className="measured truncate">S/N: {order.serial_number}</span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3.5 w-3.5 shrink-0" />
                      <span>{order.assigned_technician_name || 'Sin asignar'}</span>
                    </span>
                    <span className="measured">{formatWorkshopDate(order.created_at)}</span>
                  </div>

                  {(order.has_charger || order.has_bag || order.requires_backup) && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      {order.has_charger && (
                        <span className="inline-flex items-center gap-1 rounded border border-rule bg-paper-3 px-1.5 py-0.5 text-[11px] font-medium text-ink-2">
                          <Plug className="h-3 w-3 text-muted" />
                          Cargador
                        </span>
                      )}
                      {order.has_bag && (
                        <span className="inline-flex items-center gap-1 rounded border border-rule bg-paper-3 px-1.5 py-0.5 text-[11px] font-medium text-ink-2">
                          <Briefcase className="h-3 w-3 text-muted" />
                          Maletín
                        </span>
                      )}
                      {order.requires_backup && (
                        <span className="inline-flex items-center gap-1 rounded border border-cool/35 bg-cool-soft px-1.5 py-0.5 text-[11px] font-medium text-cool">
                          <HardDrive className="h-3 w-3" />
                          Backup
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Derecha: Estado rápido + Importe + Detalle */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-rule pt-2.5 lg:shrink-0 lg:justify-end lg:gap-4 lg:border-t-0 lg:pt-0">
                <div className="flex min-w-[160px] flex-1 items-center gap-2 lg:w-40 lg:flex-none">
                  <label htmlFor={`list-status-${order.id}`} className="visually-hidden">
                    Estado de orden {formatOrderCode(order.order_number)}
                  </label>
                  <select
                    id={`list-status-${order.id}`}
                    value={order.status}
                    disabled={!canInteract}
                    title={
                      !canModify && isOnline
                        ? 'Orden asignada a otro técnico (solo lectura)'
                        : 'Cambiar estado de la orden'
                    }
                    onChange={(e) =>
                      onChangeOrderStatus(order.id, e.target.value as WorkshopStatus)
                    }
                    className="field-input py-1.5 text-base sm:min-h-[34px] sm:text-xs"
                  >
                    {WORKSHOP_KANBAN_COLUMNS.map((col) => (
                      <option key={col.status} value={col.status}>
                        {col.label}
                      </option>
                    ))}
                    {order.status === 'CANCELLED' && (
                      <option value="CANCELLED">{WORKSHOP_STATUS_LABELS.CANCELLED}</option>
                    )}
                  </select>
                  {isUpdating ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent motion-reduce:animate-none" />
                  ) : !canModify && isOnline ? (
                    <span title="Solo lectura" className="text-muted">
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-label="Solo lectura" />
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-3">
                  <span className="measured min-w-[5.5rem] text-right text-sm font-medium text-ink">
                    {formatQuetzales(order.total_amount)}
                  </span>

                  <Link
                    to={`/workshop/${order.id}`}
                    aria-label={`Ver detalle de orden ${formatOrderCode(order.order_number)}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-pill border border-rule-2 bg-paper-2 text-muted transition-colors duration-micro hover:border-accent hover:text-accent sm:h-8 sm:w-8"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
