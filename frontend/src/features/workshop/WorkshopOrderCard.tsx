import type { DragEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Cpu,
  Flame,
  GripVertical,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  Lock,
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
  isRecentlyUpdated?: boolean;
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
  isRecentlyUpdated = false,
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
      className={`min-w-0 rounded-card border p-3 text-ink transition-colors duration-short xl:p-2.5 ${
        isDragging
          ? 'border-dashed border-accent bg-paper-2 opacity-50'
          : isRecentlyUpdated
            ? 'border-ok bg-ok-soft/30'
            : order.is_urgent
              ? 'border-bad/45 bg-paper-2 hover:border-bad/75'
              : 'border-rule bg-paper-2 hover:border-rule-2'
      } ${canInteract ? 'cursor-grab active:cursor-grabbing' : ''}`}
    >
      {/* Fila superior: Código #A1001 + Urgencia + Indicador drag/estado */}
      <div className="flex min-w-0 items-center justify-between gap-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          <Link
            to={`/workshop/${order.id}`}
            draggable={false}
            className="measured inline-flex max-w-full items-center truncate rounded border border-rule-2 bg-paper-3 px-2 py-0.5 text-xs font-medium text-ink transition-colors duration-micro hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus xl:px-1.5 xl:text-[11px]"
          >
            {formatOrderCode(order.order_number)}
          </Link>

          {order.is_urgent && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded border border-bad/40 bg-bad-soft px-1.5 py-0.5 text-[11px] font-medium leading-tight text-bad xl:text-[10px]">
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
              className="h-3.5 w-3.5 text-muted/75"
            />
          ) : !canModify && isOnline ? (
            <span
              title="Orden asignada a otro técnico (solo lectura)"
              className="inline-flex items-center text-muted"
            >
              <Lock className="h-3.5 w-3.5" aria-label="Solo lectura" />
            </span>
          ) : null}
        </div>
      </div>

      {/* Miniatura de portada compacta (sin hover zoom) */}
      {order.cover_photo && (
        <Link
          to={`/workshop/${order.id}`}
          draggable={false}
          className="relative mt-2 block overflow-hidden rounded-pill border border-rule bg-paper-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <img
            src={order.cover_photo}
            alt={`Foto de ingreso ${formatOrderCode(order.order_number)}`}
            loading="lazy"
            className="h-24 w-full object-cover xl:h-20"
          />
          {order.photos_count > 1 && (
            <span className="measured pointer-events-none absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded border border-rule-2 bg-paper-2/95 px-1.5 py-0.5 text-[11px] font-medium text-ink">
              <ImageIcon className="h-3 w-3 shrink-0 text-muted" />
              {order.photos_count}
            </span>
          )}
        </Link>
      )}

      {/* Cliente, Equipo y S/N (hover acotado únicamente al enlace navegable) */}
      <div className="mt-2 min-w-0 space-y-1.5">
        <Link
          to={`/workshop/${order.id}`}
          draggable={false}
          className="group/link block min-w-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <p className="flex min-w-0 items-center gap-1.5 text-sm font-medium leading-snug text-ink transition-colors duration-micro group-hover/link:text-accent xl:text-[13px]">
            <Building2 className="h-3.5 w-3.5 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate" title={order.client_name}>
              {order.client_name}
            </span>
          </p>
          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs font-medium leading-snug text-ink-2">
            <Cpu className="h-3.5 w-3.5 shrink-0 text-muted" />
            <span className="min-w-0 flex-1 truncate" title={order.device_model}>
              {order.device_model}
            </span>
          </p>
        </Link>

        {order.serial_number && (
          <p
            className="measured min-w-0 truncate text-[11px] leading-tight text-muted"
            title={`S/N: ${order.serial_number}`}
          >
            S/N: <span className="text-ink-2">{order.serial_number}</span>
          </p>
        )}

        {hasAccessories && (
          <div className="flex min-w-0 flex-wrap items-center gap-1 pt-0.5">
            {order.has_charger && (
              <span className="inline-flex max-w-full items-center gap-1 rounded border border-rule bg-paper-3 px-1.5 py-0.5 text-[11px] font-medium leading-tight text-ink-2">
                <Plug className="h-3 w-3 shrink-0 text-muted" />
                <span>Cargador</span>
              </span>
            )}
            {order.has_bag && (
              <span className="inline-flex max-w-full items-center gap-1 rounded border border-rule bg-paper-3 px-1.5 py-0.5 text-[11px] font-medium leading-tight text-ink-2">
                <Briefcase className="h-3 w-3 shrink-0 text-muted" />
                <span>Maletín</span>
              </span>
            )}
            {order.requires_backup && (
              <span className="inline-flex max-w-full items-center gap-1 rounded border border-cool/35 bg-cool-soft px-1.5 py-0.5 text-[11px] font-medium leading-tight text-cool">
                <HardDrive className="h-3 w-3 shrink-0" />
                <span>Backup</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Selector rápido de estado (alternativa táctil sin depender de Drag & Drop, 16px móvil anti-zoom) */}
      <div
        className="mt-2 min-w-0"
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
          title={
            !canModify && isOnline
              ? 'Orden asignada a otro técnico (solo lectura)'
              : 'Mover estado de la orden'
          }
          onChange={(e) => onStatusChange(order.id, e.target.value as WorkshopStatus)}
          className="field-input min-h-[44px] w-full min-w-0 max-w-full truncate py-1.5 text-base sm:min-h-[34px] sm:py-1 sm:text-xs xl:min-h-[32px] xl:px-2 xl:text-[11px]"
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

      {/* Pie compacto: Técnico + Importe y fecha */}
      <div className="mt-2 min-w-0 space-y-1.5 border-t border-rule pt-2">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span
            className="flex min-w-0 max-w-full flex-1 basis-[76px] items-center gap-1 text-xs text-ink-2 xl:text-[11px]"
            title={order.assigned_technician_name || 'Sin asignar'}
          >
            <User className="h-3.5 w-3.5 shrink-0 text-muted xl:h-3 xl:w-3" />
            <span className="min-w-0 flex-1 truncate">
              {order.assigned_technician_name || 'Sin asignar'}
            </span>
          </span>

          <span className="measured ml-auto shrink-0 text-xs font-medium text-ink xl:text-[11px]">
            {formatQuetzales(order.total_amount)}
          </span>
        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-muted">
          <span className="measured min-w-0 truncate">{formatWorkshopDate(order.created_at)}</span>
          {!order.cover_photo && order.photos_count > 0 && (
            <span className="measured inline-flex shrink-0 items-center gap-1">
              <ImageIcon className="h-3 w-3 shrink-0" />
              {order.photos_count}
            </span>
          )}
        </div>

        <div
          className="pt-1"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <Link
            to={`/workshop/${order.id}`}
            draggable={false}
            title="Abrir orden / Cotizar"
            className="flex min-h-[44px] w-full min-w-0 items-center justify-between gap-1.5 rounded-pill border border-rule-2 bg-paper-3 px-2.5 py-1.5 text-xs font-medium text-ink transition-colors duration-micro hover:border-accent hover:bg-accent-soft hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus sm:min-h-[34px] xl:min-h-[32px] xl:px-2 xl:text-[11px]"
          >
            <span className="min-w-0 truncate">Abrir orden / Cotizar</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </div>
    </article>
  );
}
