import { DashboardEmptyOrErrorState } from '../features/dashboard/DashboardEmptyOrErrorState';
import { DashboardFiltersBar } from '../features/dashboard/DashboardFiltersBar';
import { DashboardHeader } from '../features/dashboard/DashboardHeader';
import { DashboardKpiStrip } from '../features/dashboard/DashboardKpiStrip';
import { DashboardSkeleton } from '../features/dashboard/DashboardSkeleton';
import { DraftsBanner } from '../features/dashboard/DraftsBanner';
import { NextAssignmentCard } from '../features/dashboard/NextAssignmentCard';
import { ServiceLogList } from '../features/dashboard/ServiceLogList';
import { ServiceLogTimeline } from '../features/dashboard/ServiceLogTimeline';
import { SyncQueueAlert } from '../features/dashboard/SyncQueueAlert';
import { TechnicianActivityPanel } from '../features/dashboard/TechnicianActivityPanel';
import { WorkshopSummaryWidget } from '../features/dashboard/WorkshopSummaryWidget';
import { useDashboardData } from '../features/dashboard/useDashboardData';

export function DashboardPage() {
  const d = useDashboardData();

  return (
    <div className="space-y-5">
      <DashboardHeader
        isAdmin={d.isAdmin}
        lastSyncedAt={d.lastSyncedAt}
        lastSyncMessage={d.lastSyncMessage}
      />

      <SyncQueueAlert
        isOnline={d.isOnline}
        isSyncing={d.isSyncing}
        pendingCount={d.pendingCount}
        errorCount={d.errorCount}
        pendingLogsCount={d.pendingLogsCount}
        pendingAssignmentsCount={d.pendingAssignmentsCount}
        errorLogsCount={d.errorLogsCount}
        errorAssignmentsCount={d.errorAssignmentsCount}
        lastPullError={d.lastPullError}
        allLogsCount={d.allLogs.length}
        onSyncNow={d.syncNow}
      />

      {!d.isAdmin && (
        <NextAssignmentCard
          nextAssignment={d.nextAssignment}
          activeAssignmentsCount={d.activeAssignmentsCount}
        />
      )}

      <DraftsBanner drafts={d.drafts} assignmentTitleById={d.assignmentTitleById} />

      {d.isInitialLoading ? (
        <DashboardSkeleton variant="kpis" isAdmin={d.isAdmin} />
      ) : (
        <DashboardKpiStrip
          isAdmin={d.isAdmin}
          isLoading={d.isLoading}
          kpis={d.kpis}
          pendingCount={d.pendingCount}
          errorCount={d.errorCount}
          localPendingLogsCount={d.localPendingLogsCount}
          localErrorLogsCount={d.localErrorLogsCount}
          draftsCount={d.drafts.length}
          activeAssignmentsCount={d.activeAssignmentsCount}
          overdueAssignmentsCount={d.overdueAssignmentsCount}
          todayAssignmentsCount={d.todayAssignmentsCount}
          urgentAssignmentsCount={d.urgentAssignmentsCount}
          activeFilter={d.filter}
          isTodayDateFilterActive={d.isTodayDateFilterActive}
          onToggleTodayFilter={d.toggleTodayFilter}
          onToggleStatusFilter={d.toggleStatusFilter}
          onOpenSyncDrawer={d.openSyncDrawer}
        />
      )}

      <WorkshopSummaryWidget isAdmin={d.isAdmin} isOnline={d.isOnline} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className={`min-w-0 space-y-4 ${d.isAdmin ? 'xl:col-span-8' : 'xl:col-span-12'}`}>
          <DashboardFiltersBar
            isAdmin={d.isAdmin}
            search={d.search}
            onSearchChange={d.setSearch}
            viewMode={d.viewMode}
            onViewModeChange={d.setViewMode}
            filter={d.filter}
            filterOptions={d.filterOptions}
            onFilterChange={d.setFilter}
            serviceTypeFilter={d.serviceTypeFilter}
            onServiceTypeChange={d.setServiceTypeFilter}
            selectedTechnicianName={d.selectedTechnicianName}
            onClearTechnicianFilter={() => d.setTechnicianFilter(null)}
            clients={d.clients}
            clientFilter={d.clientFilter}
            onClientFilterChange={d.setClientFilter}
            dateFrom={d.dateFrom}
            onDateFromChange={d.setDateFrom}
            dateTo={d.dateTo}
            onDateToChange={d.setDateTo}
            isDateRangeInvalid={d.isDateRangeInvalid}
            activeSecondaryFiltersCount={d.activeSecondaryFiltersCount}
          />

          {d.isInitialLoading ? (
            <DashboardSkeleton variant="list" isAdmin={d.isAdmin} />
          ) : d.lastPullError && d.allLogs.length === 0 ? (
            <DashboardEmptyOrErrorState
              mode="network-error"
              isOnline={d.isOnline}
              isSyncing={d.isSyncing}
              errorMessage={d.lastPullError}
              hasActiveFilters={d.hasActiveFilters}
              onRetry={d.syncNow}
              onClearFilters={d.clearAllFilters}
            />
          ) : d.filteredLogs.length === 0 ? (
            <DashboardEmptyOrErrorState
              mode={d.allLogs.length === 0 ? 'empty' : 'filtered-empty'}
              isOnline={d.isOnline}
              isSyncing={d.isSyncing}
              isDateRangeInvalid={d.isDateRangeInvalid}
              hasActiveFilters={d.hasActiveFilters}
              onRetry={d.syncNow}
              onClearFilters={d.clearAllFilters}
            />
          ) : d.viewMode === 'list' ? (
            <ServiceLogList
              logs={d.filteredLogs}
              allLogsCount={d.allLogs.length}
              isAdmin={d.isAdmin}
              isOnline={d.isOnline}
              isSyncing={d.isSyncing}
              isLogsCacheTruncated={d.isLogsCacheTruncated}
              totalRemoteLogsCount={d.totalRemoteLogsCount}
              hasActiveFilters={d.hasActiveFilters}
              onClearFilters={d.clearAllFilters}
              retryingLogId={d.retryingLogId}
              onRetrySingleLog={d.handleRetrySingleLog}
            />
          ) : (
            <ServiceLogTimeline
              groups={d.timelineGroups}
              filteredCount={d.filteredLogs.length}
              allLogsCount={d.allLogs.length}
              isAdmin={d.isAdmin}
              isOnline={d.isOnline}
              isSyncing={d.isSyncing}
              isLogsCacheTruncated={d.isLogsCacheTruncated}
              totalRemoteLogsCount={d.totalRemoteLogsCount}
              hasActiveFilters={d.hasActiveFilters}
              onClearFilters={d.clearAllFilters}
              retryingLogId={d.retryingLogId}
              onRetrySingleLog={d.handleRetrySingleLog}
            />
          )}
        </section>

        {d.isAdmin && (
          <TechnicianActivityPanel
            technicians={d.technicians}
            technicianFilter={d.technicianFilter}
            isOnline={d.isOnline}
            onSelectTechnician={d.setTechnicianFilter}
          />
        )}
      </div>
    </div>
  );
}
