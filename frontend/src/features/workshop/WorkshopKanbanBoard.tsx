import { useMemo, useState, type DragEvent } from 'react';
import { Inbox } from 'lucide-react';
import {
  WORKSHOP_KANBAN_COLUMNS,
  type WorkshopKanbanStatus,
  type WorkshopOrder,
  type WorkshopStatus,
} from '../../types/workshop';
import { canModifyWorkshopOrder } from './utils';
import { WorkshopOrderCard } from './WorkshopOrderCard';

interface WorkshopKanbanBoardProps {
  orders: WorkshopOrder[];
  currentUserId: string | undefined;
  isAdmin: boolean;
  isOnline: boolean;
  activeStatusFilter: WorkshopStatus | null;
  updatingOrderIds: Set<string>;
  onChangeOrderStatus: (orderId: string, targetStatus: WorkshopStatus) => void;
}

export function WorkshopKanbanBoard({
  orders,
  currentUserId,
  isAdmin,
  isOnline,
  activeStatusFilter,
  updatingOrderIds,
  onChangeOrderStatus,
}: WorkshopKanbanBoardProps) {
  const [draggingOrderId, setDraggingOrderId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<WorkshopKanbanStatus | null>(null);

  const ordersByColumn = useMemo(() => {
    const grouped: Record<WorkshopKanbanStatus, WorkshopOrder[]> = {
      NEW: [],
      IN_PROGRESS: [],
      PENDING_APPROVAL: [],
      READY_FOR_DELIVERY: [],
      DELIVERED: [],
    };

    for (const order of orders) {
      if (order.status in grouped) {
        grouped[order.status as WorkshopKanbanStatus].push(order);
      }
    }

    return grouped;
  }, [orders]);

  const handleDragStart = (event: DragEvent<HTMLElement>, orderId: string) => {
    event.dataTransfer.setData('text/plain', orderId);
    event.dataTransfer.effectAllowed = 'move';
    setDraggingOrderId(orderId);
  };

  const handleDragEnd = () => {
    setDraggingOrderId(null);
    setDragOverColumn(null);
  };

  const handleColumnDragOver = (
    event: DragEvent<HTMLDivElement>,
    columnStatus: WorkshopKanbanStatus
  ) => {
    if (!isOnline) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== columnStatus) {
      setDragOverColumn(columnStatus);
    }
  };

  const handleColumnDragLeave = (
    event: DragEvent<HTMLDivElement>,
    columnStatus: WorkshopKanbanStatus
  ) => {
    const related = event.relatedTarget as Node | null;
    if (related && event.currentTarget.contains(related)) {
      return;
    }
    if (dragOverColumn === columnStatus) {
      setDragOverColumn(null);
    }
  };

  const handleColumnDrop = (
    event: DragEvent<HTMLDivElement>,
    columnStatus: WorkshopKanbanStatus
  ) => {
    event.preventDefault();
    const orderId = event.dataTransfer.getData('text/plain') || draggingOrderId;
    setDraggingOrderId(null);
    setDragOverColumn(null);

    if (!orderId) return;
    const droppedOrder = orders.find((o) => o.id === orderId);
    if (!droppedOrder || droppedOrder.status === columnStatus) return;

    onChangeOrderStatus(orderId, columnStatus);
  };

  return (
    <section aria-label="Tablero Kanban de taller" className="-mx-1 overflow-x-auto px-1 pb-2">
      <div className="flex min-w-max gap-3 lg:min-w-0">
        {WORKSHOP_KANBAN_COLUMNS.map((column) => {
          const columnOrders = ordersByColumn[column.status];
          const isDropTarget = dragOverColumn === column.status;
          const isDimmedByFilter =
            activeStatusFilter !== null && activeStatusFilter !== column.status;

          return (
            <div
              key={column.status}
              onDragOver={(e) => handleColumnDragOver(e, column.status)}
              onDragLeave={(e) => handleColumnDragLeave(e, column.status)}
              onDrop={(e) => handleColumnDrop(e, column.status)}
              className={`flex w-[268px] shrink-0 flex-col rounded-card border transition-colors duration-micro lg:w-auto lg:min-w-[216px] lg:flex-1 ${
                isDropTarget
                  ? 'border-accent bg-accent-soft/25'
                  : activeStatusFilter === column.status
                    ? 'border-accent/60 bg-paper-3/60'
                    : 'border-rule bg-paper-3/50'
              } ${isDimmedByFilter ? 'opacity-65' : ''}`}
            >
              {/* Encabezado de columna */}
              <div className="flex items-center justify-between gap-2 border-b border-rule px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 shrink-0 rounded-full ${column.dotClass}`}
                  />
                  <h2 className="max-w-none truncate text-xs font-medium tracking-normal text-ink">
                    {column.label}
                  </h2>
                </div>
                <span
                  className={`measured shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-medium ${column.badgeClass}`}
                >
                  {columnOrders.length}
                </span>
              </div>

              {/* Tarjetas de la columna */}
              <div className="flex flex-1 flex-col gap-2.5 p-2.5">
                {columnOrders.length > 0 ? (
                  columnOrders.map((order) => (
                    <WorkshopOrderCard
                      key={order.id}
                      order={order}
                      canModify={canModifyWorkshopOrder(order, currentUserId, isAdmin)}
                      isOnline={isOnline}
                      isUpdating={updatingOrderIds.has(order.id)}
                      isDragging={draggingOrderId === order.id}
                      onDragStart={handleDragStart}
                      onDragEnd={handleDragEnd}
                      onStatusChange={onChangeOrderStatus}
                    />
                  ))
                ) : (
                  <div
                    className={`flex flex-1 flex-col items-center justify-center rounded-pill border border-dashed px-3 py-8 text-center text-xs transition-colors duration-micro ${
                      isDropTarget
                        ? 'border-accent bg-accent-soft/30 text-accent'
                        : 'border-rule text-muted'
                    }`}
                  >
                    <Inbox className="mb-1.5 h-4 w-4 opacity-70" />
                    <span>{isDropTarget ? 'Soltar aquí' : 'Sin órdenes'}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
