import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Info,
  Plus,
  RefreshCw,
  RotateCcw,
  SearchX,
  Wrench,
  X,
} from 'lucide-react';
import { NewWorkshopOrderModal } from '../features/workshop/NewWorkshopOrderModal';
import { WorkshopDeliveryConfirmModal } from '../features/workshop/WorkshopDeliveryConfirmModal';
import { WorkshopFiltersBar } from '../features/workshop/WorkshopFiltersBar';
import { WorkshopKanbanBoard } from '../features/workshop/WorkshopKanbanBoard';
import { WorkshopKpiStrip } from '../features/workshop/WorkshopKpiStrip';
import { WorkshopOrderList } from '../features/workshop/WorkshopOrderList';
import { WorkshopSkeleton } from '../features/workshop/WorkshopSkeleton';
import { useWorkshopBoard } from '../features/workshop/useWorkshopBoard';

export function WorkshopBoardPage() {
  const navigate = useNavigate();
  const wb = useWorkshopBoard();

  const showInitialSkeleton = wb.isLoading;
  const showOfflineEmpty =
    !showInitialSkeleton && !wb.isOnline && wb.orders.length === 0;
  const showNetworkError =
    !showInitialSkeleton && !showOfflineEmpty && Boolean(wb.loadError) && wb.orders.length === 0;
  const showFilteredEmpty =
    !showInitialSkeleton &&
    !showOfflineEmpty &&
    !showNetworkError &&
    wb.orders.length > 0 &&
    wb.filteredOrders.length === 0;
  const showTrueEmpty =
    !showInitialSkeleton && !showOfflineEmpty && !showNetworkError && wb.orders.length === 0;

  return (
    <div className="w-full min-w-0 space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="max-w-none text-2xl font-medium tracking-[-0.03em] text-ink">
            Taller Interno
          </h1>
          <p className="mt-1 text-sm text-muted">
            Tablero de recepción, diagnóstico, cotización y entrega de equipos en taller.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void wb.handleRefresh()}
            disabled={!wb.isOnline || wb.refreshing}
            className="btn-secondary"
          >
            <RefreshCw
              className={`h-4 w-4 ${wb.refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
            />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={() => wb.setNewOrderModalOpen(true)}
            disabled={!wb.isOnline}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            <span>Nueva Orden</span>
          </button>
        </div>
      </div>

      {/* Aviso offline */}
      {!wb.isOnline && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-card border border-accent bg-accent-soft px-4 py-3 text-xs font-medium text-ink"
        >
          <CloudOff className="h-4 w-4 shrink-0 text-accent" />
          <span>
            Sin conexión a internet. Conéctate para registrar nuevas órdenes o mover tarjetas en el tablero de taller.
          </span>
        </div>
      )}

      {/* Aviso de truncado cuando el servidor supera el límite de paginación local */}
      {wb.ordersTruncated && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-card border border-cool/40 bg-cool-soft px-4 py-2.5 text-xs font-medium text-cool"
        >
          <Info className="h-4 w-4 shrink-0" />
          <span>
            Mostrando las primeras{' '}
            <strong className="measured">{wb.orders.length}</strong> de{' '}
            <strong className="measured">{wb.totalServerCount}</strong> órdenes registradas.
            Usa la búsqueda o filtros para localizar órdenes más antiguas.
          </span>
        </div>
      )}

      {/* Error no bloqueante cuando ya existen órdenes cargadas */}
      {wb.loadError && wb.orders.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-bad bg-bad-soft px-4 py-3 text-xs font-medium text-bad"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Error al actualizar el tablero: {wb.loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void wb.handleRefresh()}
            disabled={!wb.isOnline || wb.refreshing}
            className="btn-secondary text-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${wb.refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
            />
            <span>Reintentar</span>
          </button>
        </div>
      )}

      {/* Feedback de acciones (creación, cambio de estado, rollback) */}
      {wb.feedback && (
        <div
          role={wb.feedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2.5 rounded-card border px-4 py-2.5 text-xs font-medium ${
            wb.feedback.type === 'ok'
              ? 'border-ok/40 bg-ok-soft text-ok'
              : wb.feedback.type === 'info'
                ? 'border-cool/40 bg-cool-soft text-cool'
                : 'border-bad/40 bg-bad-soft text-bad'
          }`}
        >
          <div className="flex items-center gap-2">
            {wb.feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : wb.feedback.type === 'info' ? (
              <Info className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{wb.feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => wb.setFeedback(null)}
            aria-label="Cerrar aviso"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-current transition-colors duration-micro hover:bg-paper-3 sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      {showInitialSkeleton ? (
        <WorkshopSkeleton variant="kpis" />
      ) : (
        <WorkshopKpiStrip
          isLoading={showInitialSkeleton}
          counts={wb.kpiCounts}
          activeStatus={wb.statusFilter}
          onSelectStatus={wb.handleToggleKpiStatus}
        />
      )}

      {/* Barra de Filtros */}
      <WorkshopFiltersBar
        search={wb.search}
        onSearchChange={wb.setSearch}
        technicianFilter={wb.technicianFilter}
        onTechnicianFilterChange={wb.setTechnicianFilter}
        technicianOptions={wb.technicianOptions}
        urgentOnly={wb.urgentOnly}
        onUrgentOnlyChange={wb.setUrgentOnly}
        urgentActiveCount={wb.kpiCounts.urgentCount}
        statusFilter={wb.statusFilter}
        onStatusFilterChange={wb.handleStatusFilterChange}
        onClearStatusFilter={() => wb.handleStatusFilterChange(null)}
        viewMode={wb.viewMode}
        onViewModeChange={wb.setViewMode}
        filteredCount={wb.filteredOrders.length}
        totalCount={wb.orders.length}
        hiddenCancelledInKanbanCount={wb.hiddenCancelledInKanbanCount}
        hasActiveFilters={wb.hasActiveFilters}
        onClearFilters={wb.clearFilters}
      />

      {/* Cuerpo principal: Skeleton / Offline / Error / Vacío / Kanban / Lista */}
      {showInitialSkeleton ? (
        <WorkshopSkeleton variant="board" viewMode={wb.viewMode} />
      ) : showOfflineEmpty ? (
        <div
          role="status"
          className="surface-card border-dashed border-accent/50 px-6 py-12 text-center"
        >
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-accent/40 bg-accent-soft text-accent">
            <CloudOff className="h-5 w-5" />
          </div>
          <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
            Sin conexión a internet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
            El tablero de Taller Interno requiere conexión con el servidor. Las órdenes se
            cargarán automáticamente en cuanto recuperes señal.
          </p>
        </div>
      ) : showNetworkError ? (
        <div role="alert" className="surface-card border-bad/50 px-6 py-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-bad/40 bg-bad-soft text-bad">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
            No se pudieron cargar las órdenes de taller
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
            {wb.loadError}
          </p>
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => void wb.handleRefresh()}
              disabled={!wb.isOnline || wb.refreshing}
              className="btn-primary"
            >
              <RefreshCw
                className={`h-4 w-4 ${wb.refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
              />
              <span>Reintentar</span>
            </button>
          </div>
        </div>
      ) : showFilteredEmpty ? (
        <div className="surface-card border-dashed px-6 py-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-rule bg-paper-3 text-muted">
            <SearchX className="h-5 w-5" />
          </div>
          <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
            Sin órdenes para los filtros actuales
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
            Ninguna de las{' '}
            <span className="measured font-medium text-ink-2">{wb.orders.length}</span>{' '}
            {wb.orders.length === 1 ? 'orden registrada' : 'órdenes registradas'} coincide con tu búsqueda o filtros.
          </p>
          <div className="mt-4 flex justify-center">
            <button type="button" onClick={wb.clearFilters} className="btn-primary">
              <RotateCcw className="h-4 w-4" />
              <span>Limpiar filtros</span>
            </button>
          </div>
        </div>
      ) : showTrueEmpty ? (
        <div className="surface-card border-dashed px-6 py-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-rule bg-paper-3 text-muted">
            <Wrench className="h-5 w-5" />
          </div>
          <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
            Aún no hay órdenes de taller registradas
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
            Registra la recepción de un equipo con sus accesorios, evidencia fotográfica y firma del cliente.
          </p>
          {wb.isOnline && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => wb.setNewOrderModalOpen(true)}
                className="btn-primary"
              >
                <Plus className="h-4 w-4" />
                <span>Registrar primera orden</span>
              </button>
            </div>
          )}
        </div>
      ) : wb.viewMode === 'kanban' ? (
        <WorkshopKanbanBoard
          orders={wb.filteredOrders}
          currentUserId={wb.user?.id}
          isAdmin={wb.isAdmin}
          isReception={wb.isReception}
          isOnline={wb.isOnline}
          activeStatusFilter={wb.statusFilter}
          updatingOrderIds={wb.updatingOrderIds}
          recentlyUpdatedOrderId={wb.recentlyUpdatedOrderId}
          onChangeOrderStatus={(orderId, status) =>
            void wb.handleChangeOrderStatus(orderId, status)
          }
          onSwitchToList={() => wb.setViewMode('list')}
        />
      ) : (
        <WorkshopOrderList
          orders={wb.filteredOrders}
          currentUserId={wb.user?.id}
          isAdmin={wb.isAdmin}
          isReception={wb.isReception}
          isOnline={wb.isOnline}
          updatingOrderIds={wb.updatingOrderIds}
          recentlyUpdatedOrderId={wb.recentlyUpdatedOrderId}
          onChangeOrderStatus={(orderId, status) =>
            void wb.handleChangeOrderStatus(orderId, status)
          }
        />
      )}

      {/* Modal de recepción de nueva orden */}
      <NewWorkshopOrderModal
        open={wb.newOrderModalOpen}
        isAdmin={wb.isAdmin}
        isReception={wb.isReception}
        isOnline={wb.isOnline}
        clients={wb.activeClients}
        assignableTechnicians={wb.assignableTechnicians}
        defaultTechnicianId={wb.user?.role === 'TECHNICIAN' ? wb.user.id : ''}
        onClose={() => wb.setNewOrderModalOpen(false)}
        onClientCreated={wb.handleClientCreated}
        onCreated={wb.handleOrderCreated}
      />

      {/* Modal de confirmación al intentar marcar Entregado desde el tablero */}
      <WorkshopDeliveryConfirmModal
        order={wb.pendingDeliveryOrder}
        isSubmitting={
          Boolean(
            wb.pendingDeliveryOrder &&
              wb.updatingOrderIds.has(wb.pendingDeliveryOrder.id)
          )
        }
        onCancel={wb.cancelDeliveryPrompt}
        onGoToSignDelivery={(orderId) => {
          wb.cancelDeliveryPrompt();
          navigate(`/workshop/${orderId}?deliver=1`);
        }}
        onConfirmWithoutSignature={(orderId) =>
          void wb.confirmDeliveryWithoutSignature(orderId)
        }
      />
    </div>
  );
}
