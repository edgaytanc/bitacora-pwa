import { AlertTriangle, CloudOff, RefreshCw, X } from 'lucide-react';
import { ResetPasswordModal } from '../features/users/ResetPasswordModal';
import { ToggleUserStatusModal } from '../features/users/ToggleUserStatusModal';
import { useUsersManagement } from '../features/users/useUsersManagement';
import { UserFormModal } from '../features/users/UserFormModal';
import { UsersDirectory } from '../features/users/UsersDirectory';
import { UsersEmptyOrErrorState } from '../features/users/UsersEmptyOrErrorState';
import { UsersFiltersBar } from '../features/users/UsersFiltersBar';
import { UsersHeader } from '../features/users/UsersHeader';
import { UsersKpiStrip } from '../features/users/UsersKpiStrip';
import { UsersSkeleton } from '../features/users/UsersSkeleton';

export function UsersPage() {
  const vm = useUsersManagement();

  return (
    <div className="space-y-6">
      <UsersHeader
        isOnline={vm.isOnline}
        loading={vm.loading}
        onRefresh={vm.handleManualRefresh}
        onCreate={vm.openCreateModal}
      />

      {!vm.isOnline && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-card border border-accent/50 bg-accent-soft px-4 py-3 text-xs font-medium text-ink"
        >
          <CloudOff className="h-4 w-4 shrink-0 text-accent" />
          <span>
            La administración de usuarios y contraseñas requiere conexión a internet.
          </span>
        </div>
      )}

      {vm.loadError && vm.users.length > 0 && (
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
            onClick={vm.handleManualRefresh}
            disabled={!vm.isOnline || vm.loading}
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

      <UsersKpiStrip
        loading={vm.isInitialLoading}
        counts={vm.counts}
        roleFilter={vm.roleFilter}
        statusFilter={vm.statusFilter}
        onSelectAll={vm.handleSelectAllKpi}
        onToggleRole={vm.handleToggleRoleKpi}
        onToggleActive={vm.handleToggleActiveKpi}
      />

      <UsersFiltersBar
        search={vm.search}
        onSearchChange={vm.setSearch}
        roleFilter={vm.roleFilter}
        onRoleFilterChange={vm.setRoleFilter}
        statusFilter={vm.statusFilter}
        onStatusFilterChange={vm.setStatusFilter}
        counts={vm.counts}
        filteredCount={vm.filteredUsers.length}
        hasActiveFilters={vm.hasActiveFilters}
        onClearFilters={vm.clearFilters}
      />

      {vm.isInitialLoading ? (
        <UsersSkeleton />
      ) : vm.hasBlockingError || vm.isOfflineWithoutData || vm.filteredUsers.length === 0 ? (
        <UsersEmptyOrErrorState
          loadError={vm.loadError}
          isOnline={vm.isOnline}
          totalUsers={vm.users.length}
          hasActiveFilters={vm.hasActiveFilters}
          search={vm.search}
          roleFilter={vm.roleFilter}
          statusFilter={vm.statusFilter}
          onRetry={vm.handleManualRefresh}
          onClearFilters={vm.clearFilters}
          onCreate={vm.openCreateModal}
        />
      ) : (
        <UsersDirectory
          users={vm.filteredUsers}
          currentUserId={vm.currentUser?.id}
          isOnline={vm.isOnline}
          isRefreshing={vm.isRefreshing}
          togglingId={vm.togglingId}
          onEdit={vm.openEditModal}
          onResetPassword={vm.openResetModal}
          onToggleStatus={vm.openToggleModal}
        />
      )}

      <UserFormModal
        open={vm.formModalOpen}
        editingUser={vm.editingUser}
        currentUserId={vm.currentUser?.id}
        isOnline={vm.isOnline}
        onClose={() => vm.setFormModalOpen(false)}
        onSaved={vm.handleUserSaved}
      />

      <ResetPasswordModal
        target={vm.resetTarget}
        isOnline={vm.isOnline}
        onClose={() => vm.setResetTarget(null)}
        onResetDone={vm.handleResetDone}
      />

      <ToggleUserStatusModal
        target={vm.toggleTarget}
        isOnline={vm.isOnline}
        isSubmitting={Boolean(vm.togglingId)}
        error={vm.toggleError}
        onClose={vm.closeToggleModal}
        onConfirm={() => void vm.handleConfirmToggleActive()}
      />
    </div>
  );
}
