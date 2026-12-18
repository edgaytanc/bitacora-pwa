import { ClientBreakdownSection } from '../features/reports/ClientBreakdownSection';
import { ReportsEmptyOrErrorState } from '../features/reports/ReportsEmptyOrErrorState';
import { ReportsFiltersBar } from '../features/reports/ReportsFiltersBar';
import { ReportsHeader } from '../features/reports/ReportsHeader';
import { ReportsKpiStrip } from '../features/reports/ReportsKpiStrip';
import { ReportsScopeSummary } from '../features/reports/ReportsScopeSummary';
import { ReportsSkeleton } from '../features/reports/ReportsSkeleton';
import { ReportsStatusBanners } from '../features/reports/ReportsStatusBanners';
import { ServiceTypeBreakdown } from '../features/reports/ServiceTypeBreakdown';
import { StatusBreakdownBar } from '../features/reports/StatusBreakdownBar';
import { TechnicianBreakdownSection } from '../features/reports/TechnicianBreakdownSection';
import { useExecutiveExport } from '../features/reports/useExecutiveExport';
import { useExecutiveReport } from '../features/reports/useExecutiveReport';

export function ExecutiveReportsPage() {
  const r = useExecutiveReport();
  const totalLogs = r.activeData?.summary.total_logs ?? 0;

  const { exporting, exportFeedback, clearExportFeedback, handleExport } = useExecutiveExport({
    isOnline: r.isOnline,
    isDateRangeInvalid: r.isDateRangeInvalid,
    totalLogs,
    filters: r.filters,
  });

  const showEmptyState = Boolean(r.activeData) && !r.isDateRangeInvalid && totalLogs === 0;

  return (
    <div className="space-y-6">
      <ReportsHeader
        organizationName={r.organizationName}
        isOnline={r.isOnline}
        loading={r.loading}
        exporting={exporting}
        isDateRangeInvalid={r.isDateRangeInvalid}
        totalLogs={totalLogs}
        onRefresh={r.handleRefresh}
        onExport={(format) => void handleExport(format)}
      />

      <ReportsStatusBanners
        isOfflineMode={r.isOfflineMode}
        isOnline={r.isOnline}
        isLogsCacheTruncated={r.isLogsCacheTruncated}
        localLogsCount={r.localLogsCount}
        totalRemoteLogsCount={r.totalRemoteLogsCount}
        hasNonBlockingError={r.hasNonBlockingError}
        useLocalFallbackOnError={r.useLocalFallbackOnError}
        loadError={r.loadError}
        lastGeneratedAt={r.activeData?.generated_at}
        loading={r.loading}
        isDateRangeInvalid={r.isDateRangeInvalid}
        exportFeedback={exportFeedback}
        onRetry={r.handleRefresh}
        onDismissExportFeedback={clearExportFeedback}
      />

      <ReportsFiltersBar
        filters={r.filters}
        hasActiveFilters={r.hasActiveFilters}
        isDateRangeInvalid={r.isDateRangeInvalid}
        isOnline={r.isOnline}
        datePresets={r.datePresets}
        activePreset={r.activePreset}
        technicianOptions={r.technicianOptions}
        techniciansError={r.techniciansError}
        clientOptions={r.clientOptions}
        onFilterChange={r.setFilterField}
        onApplyDatePreset={r.applyDatePreset}
        onSwapDateRange={r.swapDateRange}
        onClearDateRange={r.clearDateRange}
        onClearFilters={r.clearFilters}
        onRetryTechnicians={() => void r.loadTechnicians()}
      />

      {r.isInitialLoading ? (
        <ReportsSkeleton />
      ) : r.hasBlockingError ? (
        <ReportsEmptyOrErrorState
          mode="error"
          errorMessage={r.loadError}
          localLogsCount={r.localLogsCount}
          loading={r.loading}
          onRetry={r.handleRefresh}
          onUseLocalFallback={r.enableLocalFallback}
        />
      ) : r.activeData ? (
        <>
          <ReportsScopeSummary
            periodLabel={r.periodLabel}
            generatedAt={r.activeData.generated_at}
            dataSource={r.dataSource}
            isRefreshing={r.isRefreshing}
            scopeChips={r.scopeChips}
            onRemoveFilter={r.removeScopeFilter}
            onClearAll={r.clearFilters}
          />

          <div
            className={`space-y-6 transition-opacity duration-short ${
              r.isRefreshing ? 'opacity-60' : ''
            }`}
          >
            <ReportsKpiStrip
              summary={r.activeData.summary}
              pendingCount={r.pendingCount}
              errorCount={r.errorCount}
              onOpenSyncDrawer={r.openSyncDrawer}
            />

            {showEmptyState ? (
              <ReportsEmptyOrErrorState
                mode={r.hasActiveFilters ? 'filtered-empty' : 'empty'}
                scopeChips={r.scopeChips}
                onClearFilters={r.clearFilters}
              />
            ) : (
              <>
                <StatusBreakdownBar
                  rows={r.activeData.by_status}
                  totalLogs={r.activeData.summary.total_logs}
                  activeStatus={r.filters.status}
                  onToggleStatus={(status) => r.toggleFilterField('status', status)}
                />

                <ServiceTypeBreakdown
                  rows={r.activeData.by_service_type}
                  totalLogs={r.activeData.summary.total_logs}
                  filters={r.filters}
                  onToggleServiceType={(serviceType) =>
                    r.toggleFilterField('service_type', serviceType)
                  }
                />

                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                  <TechnicianBreakdownSection
                    rows={r.activeData.by_technician}
                    filters={r.filters}
                    onToggleTechnician={(technicianId) =>
                      r.toggleFilterField('technician', technicianId)
                    }
                  />

                  <ClientBreakdownSection
                    rows={r.activeData.by_client}
                    filters={r.filters}
                    onToggleClient={(clientId) => r.toggleFilterField('client', clientId)}
                  />
                </div>
              </>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
