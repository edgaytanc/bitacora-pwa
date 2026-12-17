import type { DragEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  Building2,
  Cpu,
  Flame,
  GripVertical,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  Plug,
  User,
} from 'lucide-react';
import {
  WORKSHOP_KANBAN_COLUMNS,
  WORKSHOP_STATUS_LABELS,
  type WorkshopOrder,
  type WorkshopStatus,
} from '../../types/workshop';
import {
  formatOrderCode,
  formatQuetzales,
  formatWorkshopDate,
} from './utils';

interface WorkshopOrderCardProps {
  order: WorkshopOrder;
  canModify: boolean;
  isOnline: boolean;
  isUpdating: boolean;
  isDragging: boolean;
  onDragStart: (event: DragEvent<HTMLElement>, orderId: string) => void;
  onDragEnd: () => void;
  onStatusChange: (orderId: string, nextStatus: WorkshopStatus) => void;
}

export function WorkshopOrderCard({
  order,
  canModify,
  isOnline,
  isUpdating,
  isDragging,
  onDragStart,
  onDragEnd,
  onStatusChange,
}: WorkshopOrderCardProps) {
  const canInteract = canModify && isOnline && !isUpdating;
  const hasAccessories = order.has_charger || order.has_bag || order.requires_backup;

  return (
    <article
      draggable={canInteract}
      onDragStart={(e) => {
        if (!canInteract) {
          e.preventDefault();
          return;
        }
        onDragStart(e, order.id);
      }}
      onDragEnd={onDragEnd}
      aria-busy={isUpdating}
      className={`group rounded-card border bg-paper-2 p-3 text-ink transition-colors duration-micro ${
        isDragging
          ? 'border-dashed border-accent opacity-50'
          : order.is_urgent
            ? 'border-bad/45 hover:border-bad/75'
            : 'border-rule hover:border-rule-2'
      } ${canInteract ? 'cursor-grab active:cursor-grabbing' : ''}`}
    >
      {/* Fila superior: Código #A1001 + Urgencia + Drag handle */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Link
            to={`/workshop/${order.id}`}
            draggable={false}
            className="measured inline-flex items-center rounded border border-rule-2 bg-paper-3 px-2 py-0.5 text-xs font-medium text-ink transition-colors duration-micro hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {formatOrderCode(order.order_number)}
          </Link>

          {order.is_urgent && (
            <span className="inline-flex items-center gap-1 rounded border border-bad/40 bg-bad-soft px-1.5 py-0.5 text-[11px] font-medium text-bad">
              <Flame className="h-3 w-3 shrink-0" />
              Urgente
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1 text-muted">
          {isUpdating ? (
            <Loader2
              aria-label="Actualizando estado"
              className="h-3.5 w-3.5 animate-spin text-accent motion-reduce:animate-none"
            />
          ) : canInteract ? (
            <GripVertical
              aria-hidden="true"
              className="h-4 w-4 text-muted/70 transition-colors duration-micro group-hover:text-ink-2"
            />
          ) : null}
        </div>
      </div>

      {/* Miniatura de cover_photo (sin data-slot para conservar color real; sin hover zoom) */}
      {order.cover_photo && (
        <Link
          to={`/workshop/${order.id}`}
          draggable={false}
          className="mt-2.5 block overflow-hidden rounded-pill border border-rule bg-paper-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <img
            src={order.cover_photo}
            alt={`Foto de ingreso ${formatOrderCode(order.order_number)}`}
            loading="lazy"
            className="h-28 w-full object-cover"
          />
        </Link>
      )}

      {/* Cliente y Equipo */}
      <div className="mt-2.5 space-y-1.5">
        <Link
          to={`/workshop/${order.id}`}
          draggable={false}
          className="block min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <p className="flex items-center gap-1.5 truncate text-sm font-medium text-ink group-hover:text-accent">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-muted" />
            <span className="truncate">{order.client_name}</span>
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs font-medium text-ink-2">
            <Cpu className="h-3.5 w-3.5 shrink-0 text-muted" />
            <span className="truncate">{order.device_model}</span>
          </p>
        </Link>

        {order.serial_number && (
          <p className="measured truncate text-[11px] text-muted">
            S/N: <span className="text-ink-2">{order.serial_number}</span>
          </p>
        )}

        {hasAccessories && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {order.has_charger && (
              <span className="inline-flex items-center gap-1 rounded border border-rule bg-paper-3 px-1.5 py-0.5 text-[10px] font-medium text-muted">
                <Plug className="h-2.5 w-2.5" />
                Cargador
              </span>
            )}
            {order.has_bag && (
              <span className="inline-flex items-center gap-1 rounded border border-rule bg-paper-3 px-1.5 py-0.5 text-[10px] font-medium text-muted">
                <Briefcase className="h-2.5 w-2.5" />
                Maletín
              </span>
            )}
            {order.requires_backup && (
              <span className="inline-flex items-center gap-1 rounded border border-cool/35 bg-cool-soft px-1.5 py-0.5 text-[10px] font-medium text-cool">
                <HardDrive className="h-2.5 w-2.5" />
                Backup
              </span>
            )}
          </div>
        )}
      </div>

      {/* Selector rápido de estado */}
      <div
        className="mt-2.5"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <label htmlFor={`card-status-${order.id}`} className="visually-hidden">
          Cambiar estado de orden {formatOrderCode(order.order_number)}
        </label>
        <select
          id={`card-status-${order.id}`}
          value={order.status}
          disabled={!canInteract}
          onChange={(e) => onStatusChange(order.id, e.target.value as WorkshopStatus)}
          className="field-input min-h-[36px] py-1 text-xs sm:min-h-[32px]"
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
      </div>

      {/* Pie: Técnico asignado + Importe en Quetzales */}
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-rule pt-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-xs text-muted">
          <User className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {order.assigned_technician_name || 'Sin asignar'}
          </span>
        </span>

        <span className="measured shrink-0 text-xs font-medium text-ink">
          {formatQuetzales(order.total_amount)}
        </span>
      </div>

      {/* Metadato sutil: fecha ingreso + contador fotos si no hay cover */}
      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted">
        <span className="measured truncate">{formatWorkshopDate(order.created_at)}</span>
        {order.photos_count > 0 && (
          <span className="measured inline-flex shrink-0 items-center gap-1">
            <ImageIcon className="h-3 w-3" />
            {order.photos_count}
          </span>
        )}
      </div>
    </article>
  );
}
