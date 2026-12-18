import type { UserRole } from '../../types';
import type { UserRoleFilter, UserStatusFilter, UsersCounts } from './useUsersManagement';

interface UsersKpiStripProps {
  loading: boolean;
  counts: UsersCounts;
  roleFilter: UserRoleFilter;
  statusFilter: UserStatusFilter;
  onSelectAll: () => void;
  onToggleRole: (role: UserRole) => void;
  onToggleActive: () => void;
}

export function UsersKpiStrip({
  loading,
  counts,
  roleFilter,
  statusFilter,
  onSelectAll,
  onToggleRole,
  onToggleActive,
}: UsersKpiStripProps) {
  const baseButtonClasses =
    'flex min-w-0 flex-col justify-between p-3 text-left transition-colors duration-micro hover:bg-paper-3/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus sm:p-4';
  const activeButtonClasses = 'bg-accent-soft/45 ring-1 ring-inset ring-accent';

  const isAllActive = roleFilter === 'ALL' && statusFilter === 'ALL';
  const isTechniciansActive = roleFilter === 'TECHNICIAN';
  const isReceptionActive = roleFilter === 'RECEPTION';
  const isAdminsActive = roleFilter === 'ADMIN';
  const isActiveStatusActive = statusFilter === 'ACTIVE';

  return (
    <section
      aria-label="Resumen de usuarios"
      className="panels grid-cols-2 sm:grid-cols-4 lg:grid-cols-5"
    >
      <button
        type="button"
        aria-pressed={isAllActive}
        onClick={onSelectAll}
        className={`col-span-2 sm:col-span-4 lg:col-span-1 ${baseButtonClasses} ${isAllActive ? activeButtonClasses : ''}`}
      >
        <p className="text-xs font-medium text-muted">Total usuarios</p>
        <p className="measured mt-1.5 text-2xl font-medium text-ink">
          {loading ? '—' : counts.total}
        </p>
      </button>

      <button
        type="button"
        aria-pressed={isTechniciansActive}
        onClick={() => onToggleRole('TECHNICIAN')}
        className={`${baseButtonClasses} ${isTechniciansActive ? activeButtonClasses : ''}`}
      >
        <p className="text-xs font-medium text-muted">Técnicos</p>
        <p className="measured mt-1.5 text-2xl font-medium text-cool">
          {loading ? '—' : counts.technicians}
        </p>
      </button>

      <button
        type="button"
        aria-pressed={isReceptionActive}
        onClick={() => onToggleRole('RECEPTION')}
        className={`${baseButtonClasses} ${isReceptionActive ? activeButtonClasses : ''}`}
      >
        <p className="text-xs font-medium text-muted">Recepción</p>
        <p className="measured mt-1.5 text-2xl font-medium text-ink">
          {loading ? '—' : counts.reception}
        </p>
      </button>

      <button
        type="button"
        aria-pressed={isAdminsActive}
        onClick={() => onToggleRole('ADMIN')}
        className={`${baseButtonClasses} ${isAdminsActive ? activeButtonClasses : ''}`}
      >
        <p className="text-xs font-medium text-muted">Administradores</p>
        <p className="measured mt-1.5 text-2xl font-medium text-accent">
          {loading ? '—' : counts.admins}
        </p>
      </button>

      <button
        type="button"
        aria-pressed={isActiveStatusActive}
        onClick={onToggleActive}
        className={`${baseButtonClasses} ${isActiveStatusActive ? activeButtonClasses : ''}`}
      >
        <p className="text-xs font-medium text-muted">Activos</p>
        <p className="measured mt-1.5 text-2xl font-medium text-ok">
          {loading ? '—' : counts.active}
        </p>
      </button>
    </section>
  );
}
