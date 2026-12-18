import { useMemo, useState, type DragEvent } from 'react';
import { Inbox, Info, List } from 'lucide-react';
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
  isReception?: boolean;
  isOnline: boolean;
  activeStatusFilter: WorkshopStatus | null;
  updatingOrderIds: Set<string>;
  recentlyUpdatedOrderId: string | null;
  onChangeOrderStatus: (orderId: string, targetStatus: WorkshopStatus) => void;
  onSwitchToList: () => void;
}

export function WorkshopKanbanBoard({
  orders,
  currentUserId,
  isAdmin,
  isReception = false,
  isOnline,
  activeStatusFilter,
  updatingOrderIds,
  recentlyUpdatedOrderId,
  onChangeOrderStatus,
  onSwitchToList,
}: WorkshopKanbanBoardProps) {
  const [draggingOrderId, setDraggingOrderId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<WorkshopKanbanStatus | null>(null);

  const { ordersByColumn, cancelledCount } = useMemo(() => {
    const grouped: Record<WorkshopKanbanStatus, WorkshopOrder[]> = {
      NEW: [],
      IN_PROGRESS: [],
      PENDING_APPROVAL: [],
      READY_FOR_DELIVERY: [],
      DELIVERED: [],
    };
    let cancelled = 0;

    for (const order of orders) {
      if (order.status === 'CANCELLED') {
        cancelled += 1;
      } else if (order.status in grouped) {
        grouped[order.status as WorkshopKanbanStatus].push(order);
      }
    }

    return { ordersByColumn: grouped, cancelledCount: cancelled };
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
    <div className="w-full min-w-0 space-y-3">
      {cancelledCount > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-card border border-rule bg-paper-2 px-4 py-2.5 text-xs text-ink-2"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Info className="h-4 w-4 shrink-0 text-muted" />
            <span>
              Hay <span className="measured font-medium text-ink">{cancelledCount}</span>{' '}
              {cancelledCount === 1
                ? 'orden cancelada oculta en vista Kanban.'
                : 'órdenes canceladas ocultas en vista Kanban.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onSwitchToList}
            className="btn-secondary min-h-[44px] px-3 py-1 text-xs sm:min-h-[32px]"
          >
            <List className="h-3.5 w-3.5" />
            <span>Ver en vista Lista</span>
          </button>
        </div>
      )}

      <section aria-label="Tablero Kanban de taller" className="w-full min-w-0">
        <div className="flex w-full snap-x snap-mandatory gap-3 overflow-x-auto pb-2 2xl:grid 2xl:grid-cols-5 2xl:snap-none 2xl:overflow-visible 2xl:pb-0">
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
                className={`flex w-[252px] min-w-[232px] shrink-0 snap-start flex-col rounded-card border transition-colors duration-micro 2xl:w-auto 2xl:min-w-0 2xl:shrink ${
                  isDropTarget
                    ? 'border-accent bg-accent-soft/25'
                    : activeStatusFilter === column.status
                      ? 'border-accent/60 bg-paper-3/60'
                      : 'border-rule bg-paper-3/50'
                } ${isDimmedByFilter ? 'opacity-65' : ''}`}
              >
                {/* Encabezado de columna */}
                <div className="flex min-w-0 items-center justify-between gap-2 border-b border-rule px-2.5 py-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${column.dotClass}`}
                    />
                    <h2
                      title={column.fullLabel}
                      className="max-w-none truncate text-xs font-medium tracking-normal text-ink"
                    >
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
                <div className="flex min-w-0 flex-1 flex-col gap-2 p-2">
                  {columnOrders.length > 0 ? (
                    columnOrders.map((order) => (
                      <WorkshopOrderCard
                        key={order.id}
                        order={order}
                        canModify={canModifyWorkshopOrder(
                          order,
                          currentUserId,
                          isAdmin,
                          isReception
                        )}
                        isOnline={isOnline}
                        isUpdating={updatingOrderIds.has(order.id)}
                        isRecentlyUpdated={recentlyUpdatedOrderId === order.id}
                        isDragging={draggingOrderId === order.id}
                        onDragStart={handleDragStart}
                        onDragEnd={handleDragEnd}
                        onStatusChange={onChangeOrderStatus}
                      />
                    ))
                  ) : (
                    <div
                      className={`flex min-h-[112px] flex-1 flex-col items-center justify-center rounded-pill border border-dashed px-2.5 py-6 text-center text-xs transition-colors duration-micro ${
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
    </div>
  );
}
