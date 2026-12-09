import { useNavigate } from 'react-router-dom';
import type { DashboardKpis, FilterTab } from './types';

interface DashboardKpiStripProps {
  isAdmin: boolean;
  isLoading: boolean;
  kpis: DashboardKpis;
  pendingCount: number;
  errorCount: number;
  localPendingLogsCount: number;
  localErrorLogsCount: number;
  draftsCount: number;
  activeAssignmentsCount: number;
  overdueAssignmentsCount: number;
  todayAssignmentsCount: number;
  urgentAssignmentsCount: number;
  activeFilter: FilterTab;
  isTodayDateFilterActive: boolean;
  onToggleTodayFilter: () => void;
  onToggleStatusFilter: (tab: FilterTab) => void;
  onOpenSyncDrawer: () => void;
}

export function DashboardKpiStrip({
  isAdmin,
  isLoading,
  kpis,
  pendingCount,
  errorCount,
  localPendingLogsCount,
  localErrorLogsCount,
  draftsCount,
  activeAssignmentsCount,
  overdueAssignmentsCount,
  todayAssignmentsCount,
  urgentAssignmentsCount,
  activeFilter,
  isTodayDateFilterActive,
  onToggleTodayFilter,
  onToggleStatusFilter,
  onOpenSyncDrawer,
}: DashboardKpiStripProps) {
  const navigate = useNavigate();

  const handleAdminQueueClick = () => {
    if (localErrorLogsCount > 0) {
      onToggleStatusFilter('ERROR');
      return;
    }
    if (localPendingLogsCount > 0) {
      onToggleStatusFilter('PENDING');
      return;
    }
    onOpenSyncDrawer();
  };

  const handleTechnicianQueueClick = () => {
    if (localErrorLogsCount > 0) {
      onToggleStatusFilter('ERROR');
      return;
    }
    if (localPendingLogsCount > 0) {
      onToggleStatusFilter('PENDING');
      return;
    }
    if (pendingCount > 0) {
      onOpenSyncDrawer();
      return;
    }
    if (draftsCount > 0) {
      const target = document.getElementById('dashboard-drafts');
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    onOpenSyncDrawer();
  };

  const baseButtonClasses =
    'min-w-0 text-left transition-colors duration-micro hover:bg-paper-3/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus';

  const activeButtonClasses = 'bg-accent-soft/45 ring-1 ring-inset ring-accent';

  if (!isAdmin) {
    const queueAndDraftsTotal = pendingCount + draftsCount;
    const isQueueActive = activeFilter === 'PENDING' || activeFilter === 'ERROR';
    const isUnsignedActive = activeFilter === 'UNSIGNED';

    return (
      <section aria-label="Resumen operativo en campo" className="panels grid-cols-3">
        <button
          type="button"
          onClick={() => navigate('/assignments')}
          aria-label="Ir a mis asignaciones"
          className={`${baseButtonClasses} p-3 sm:p-4`}
        >
          <p className="truncate text-xs text-muted">Asignaciones</p>
          <p
            className={`measured mt-1 text-xl font-medium sm:text-2xl ${
              overdueAssignmentsCount > 0
                ? 'text-bad'
                : todayAssignmentsCount > 0
                  ? 'text-cool'
                  : 'text-ink'
            }`}
          >
            {urgentAssignmentsCount > 0 ? urgentAssignmentsCount : activeAssignmentsCount}
          </p>
          <p className="mt-1 truncate text-xs text-muted">
            {overdueAssignmentsCount > 0 ? (
              <>
                <span className="measured text-bad">{overdueAssignmentsCount}</span> vencida
                {overdueAssignmentsCount === 1 ? '' : 's'}
              </>
            ) : todayAssignmentsCount > 0 ? (
              <>
                <span className="measured text-cool">{todayAssignmentsCount}</span> hoy
              </>
            ) : activeAssignmentsCount > 0 ? (
              <>
                <span className="measured text-ink-2">{activeAssignmentsCount}</span> activa
                {activeAssignmentsCount === 1 ? '' : 's'}
              </>
            ) : (
              'Sin pendientes'
            )}
          </p>
        </button>

        <button
          type="button"
          aria-pressed={isQueueActive}
          onClick={handleTechnicianQueueClick}
          className={`${baseButtonClasses} p-3 sm:p-4 ${isQueueActive ? activeButtonClasses : ''}`}
        >
          <p className="truncate text-xs text-muted">Cola / Borradores</p>
          <p
            className={`measured mt-1 text-xl font-medium sm:text-2xl ${
              errorCount > 0
                ? 'text-bad'
                : queueAndDraftsTotal > 0
                  ? 'text-accent'
                  : 'text-ok'
            }`}
          >
            {queueAndDraftsTotal}
          </p>
          <p className="mt-1 truncate text-xs text-muted">
            {errorCount > 0 ? (
              <>
                <span className="measured text-bad">{errorCount}</span> con error
              </>
            ) : pendingCount > 0 ? (
              'Guardadas en este dispositivo'
            ) : draftsCount > 0 ? (
              <>
                <span className="measured text-accent">{draftsCount}</span> borrador
                {draftsCount === 1 ? '' : 'es'}
              </>
            ) : (
              'Cola limpia'
            )}
          </p>
        </button>

        <button
          type="button"
          aria-pressed={isUnsignedActive}
          onClick={() => onToggleStatusFilter('UNSIGNED')}
          className={`${baseButtonClasses} p-3 sm:p-4 ${isUnsignedActive ? activeButtonClasses : ''}`}
        >
          <p className="truncate text-xs text-muted">Sin firma</p>
          <p
            className={`measured mt-1 text-xl font-medium sm:text-2xl ${
              !isLoading && kpis.unsigned > 0 ? 'text-accent' : 'text-ink'
            }`}
          >
            {isLoading ? '—' : kpis.unsigned}
          </p>
          <p className="mt-1 truncate text-xs text-muted">
            {isLoading ? 'Calculando…' : kpis.unsigned > 0 ? 'Por firmar' : 'Todas firmadas'}
          </p>
        </button>
      </section>
    );
  }

  const isUnsignedActive = activeFilter === 'UNSIGNED';
  const isSignedActive = activeFilter === 'SIGNED';
  const isQueueActive = activeFilter === 'PENDING' || activeFilter === 'ERROR';

  return (
    <section aria-label="Indicadores clave" className="panels grid-cols-2 lg:grid-cols-4">
      <button
        type="button"
        aria-pressed={isTodayDateFilterActive}
        onClick={onToggleTodayFilter}
        className={`${baseButtonClasses} p-4 ${isTodayDateFilterActive ? activeButtonClasses : ''}`}
      >
        <p className="text-xs text-muted">Visitas de hoy / mes</p>
        <p className="measured mt-1.5 text-2xl font-medium text-ink">
          {isLoading ? '—' : kpis.todayCount}
        </p>
        <p className="mt-1 text-xs text-muted">
          <span className="measured text-ink-2">{kpis.monthCount}</span> este mes · Checklist{' '}
          <span className="measured text-ink-2">{kpis.checklistCompletion}%</span>
        </p>
      </button>

      <button
        type="button"
        aria-pressed={isUnsignedActive}
        onClick={() => onToggleStatusFilter('UNSIGNED')}
        className={`${baseButtonClasses} p-4 ${isUnsignedActive ? activeButtonClasses : ''}`}
      >
        <p className="text-xs text-muted">Pendientes de firma</p>
        <p
          className={`measured mt-1.5 text-2xl font-medium ${
            !isLoading && kpis.unsigned > 0 ? 'text-accent' : 'text-ink'
          }`}
        >
          {isLoading ? '—' : kpis.unsigned}
        </p>
        <p className="mt-1 text-xs text-muted">
          {isLoading
            ? 'Calculando…'
            : kpis.unsigned > 0
              ? 'Requieren firma o cierre'
              : 'Todas con firma'}
        </p>
      </button>

      <button
        type="button"
        aria-pressed={isSignedActive}
        onClick={() => onToggleStatusFilter('SIGNED')}
        className={`${baseButtonClasses} p-4 ${isSignedActive ? activeButtonClasses : ''}`}
      >
        <p className="text-xs text-muted">Firmadas / Cerradas</p>
        <p className="measured mt-1.5 text-2xl font-medium text-ink">
          {isLoading ? '—' : kpis.signedOrClosed}
        </p>
        <p className="mt-1 text-xs text-muted">
          <span className="measured text-ok">{kpis.signedRate}%</span> conformidad · Sync{' '}
          <span className="measured text-cool">
            {isLoading || kpis.syncRate === null ? '—' : `${kpis.syncRate}%`}
          </span>
        </p>
      </button>

      <button
        type="button"
        aria-pressed={isQueueActive}
        onClick={handleAdminQueueClick}
        className={`${baseButtonClasses} p-4 ${isQueueActive ? activeButtonClasses : ''}`}
      >
        <p className="text-xs text-muted">Cola local / Errores</p>
        <p
          className={`measured mt-1.5 text-2xl font-medium ${
            errorCount > 0 ? 'text-bad' : pendingCount > 0 ? 'text-accent' : 'text-ok'
          }`}
        >
          {pendingCount}
        </p>
        <p className="mt-1 text-xs text-muted">
          {errorCount > 0 ? (
            <>
              <span className="measured text-bad">{errorCount}</span> con error de envío
            </>
          ) : pendingCount > 0 ? (
            'Guardadas en este dispositivo'
          ) : (
            'Cola limpia'
          )}
        </p>
      </button>
    </section>
  );
}
