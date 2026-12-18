import { AlertTriangle, CloudOff, RefreshCw, X } from 'lucide-react';
import { ClientFormModal } from '../components/ClientFormModal';
import { useAuth } from '../context/AuthContext';
import { ClientsDirectory } from '../features/clients/ClientsDirectory';
import { ClientsEmptyOrErrorState } from '../features/clients/ClientsEmptyOrErrorState';
import { ClientsFiltersBar } from '../features/clients/ClientsFiltersBar';
import { ClientsHeader } from '../features/clients/ClientsHeader';
import { ClientsKpiStrip } from '../features/clients/ClientsKpiStrip';
import { ClientsSkeleton } from '../features/clients/ClientsSkeleton';
import { ToggleClientStatusModal } from '../features/clients/ToggleClientStatusModal';
import { useClientsManagement } from '../features/clients/useClientsManagement';

export function ClientsPage() {
  const { isAdmin } = useAuth();
  const vm = useClientsManagement();

  return (
    <div className="space-y-6">
      <ClientsHeader
        isAdmin={isAdmin}
        isOnline={vm.isOnline}
        refreshing={vm.refreshing}
        onRefresh={() => void vm.handleRefresh()}
        onCreate={vm.openCreateModal}
      />

      {!vm.isOnline && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-card border border-accent/50 bg-accent-soft px-4 py-3 text-xs font-medium text-ink"
        >
          <CloudOff className="h-4 w-4 shrink-0 text-accent" />
          <span>
            {isAdmin
              ? 'Modo sin conexión: puedes consultar y buscar clientes desde caché local. Conéctate para crear, editar o cambiar el estado de clientes.'
              : 'Modo sin conexión: puedes consultar y buscar clientes activos desde caché local. Conéctate para registrar o actualizar clientes.'}
          </span>
        </div>
      )}

      {vm.loadError && vm.allClients.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-card border border-bad/40 bg-bad-soft px-4 py-3 text-xs font-medium text-bad"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{vm.loadError}</span>
          </span>
          <button
            type="button"
            onClick={() => void vm.handleRefresh()}
            disabled={!vm.isOnline || vm.refreshing}
            className="btn-secondary min-h-[44px] whitespace-nowrap px-3 py-1 text-xs sm:min-h-[36px]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Reintentar</span>
          </button>
        </div>
      )}

      {vm.feedback && (
        <div
          role={vm.feedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-card border px-4 py-2.5 text-xs font-medium ${
            vm.feedback.type === 'ok'
              ? 'border-ok bg-ok-soft text-ok'
              : 'border-bad bg-bad-soft text-bad'
          }`}
        >
          <span>{vm.feedback.text}</span>
          <button
            type="button"
            onClick={() => vm.setFeedback(null)}
            aria-label="Cerrar aviso"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill transition-colors duration-micro hover:bg-paper-3 sm:h-9 sm:w-9"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <ClientsKpiStrip
        isAdmin={isAdmin}
        isLoading={vm.isInitialLoading}
        counts={vm.counts}
        statusFilter={vm.statusFilter}
        onSelectStatus={vm.handleSelectStatusKpi}
      />

      <ClientsFiltersBar
        isAdmin={isAdmin}
        search={vm.search}
        onSearchChange={vm.setSearch}
        statusFilter={vm.statusFilter}
        onStatusFilterChange={vm.setStatusFilter}
        counts={vm.counts}
        filteredCount={vm.filteredClients.length}
        hasActiveFilters={vm.hasActiveFilters}
        onClearFilters={vm.clearFilters}
      />

      {vm.isInitialLoading ? (
        <ClientsSkeleton />
      ) : vm.hasBlockingError || vm.isOfflineWithoutCache || vm.filteredClients.length === 0 ? (
        <ClientsEmptyOrErrorState
          isAdmin={isAdmin}
          loadError={vm.loadError}
          isOnline={vm.isOnline}
          totalClients={vm.allClients.length}
          hasActiveFilters={vm.hasActiveFilters}
          search={vm.search}
          statusFilter={vm.statusFilter}
          onRetry={() => void vm.handleRefresh()}
          onClearFilters={vm.clearFilters}
          onCreate={vm.openCreateModal}
        />
      ) : (
        <ClientsDirectory
          clients={vm.filteredClients}
          isOnline={vm.isOnline}
          isRefreshing={vm.refreshing}
          togglingId={vm.togglingId}
          lastCacheUpdatedAt={vm.lastCacheUpdatedAt}
          canToggleStatus={isAdmin}
          onEdit={vm.openEditModal}
          onToggleStatus={vm.openToggleModal}
        />
      )}

      <ClientFormModal
        open={vm.modalOpen}
        initialClient={vm.editingClient}
        onClose={() => vm.setModalOpen(false)}
        onSaved={vm.handleClientSaved}
      />

      {isAdmin && (
        <ToggleClientStatusModal
          client={vm.toggleTarget}
          isOnline={vm.isOnline}
          isSubmitting={Boolean(vm.togglingId)}
          error={vm.toggleError}
          onClose={vm.closeToggleModal}
          onConfirm={() => void vm.handleConfirmToggleActive()}
        />
      )}
    </div>
  );
}
