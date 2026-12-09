import {
  AlertTriangle,
  ClipboardCheck,
  CloudOff,
  Plus,
  RefreshCw,
  RotateCcw,
  SearchX,
  X,
} from 'lucide-react';
import { useAssignments } from '../hooks/useAssignments';
import { AssignmentsKpiStrip } from '../components/assignments/AssignmentsKpiStrip';
import { AssignmentsFilterBar } from '../components/assignments/AssignmentsFilterBar';
import { AssignmentsSkeleton } from '../components/assignments/AssignmentsSkeleton';
import { AssignmentCard } from '../components/assignments/AssignmentCard';
import { AssignmentFormModal } from '../components/assignments/AssignmentFormModal';
import { CancelAssignmentModal } from '../components/assignments/CancelAssignmentModal';

export function AssignmentsPage() {
  const {
    user,
    isAdmin,
    isOnline,
    isLoading,
    refreshing,
    loadError,
    usersError,
    loadingUsers,
    now,
    clients,
    activeClients,
    orgUsers,
    activeTechnicians,
    techFilterOptions,
    allAssignments,
    filteredAssignments,
    draftsByAssignmentId,
    counts,
    filterTabs,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    dateWindowFilter,
    setDateWindowFilter,
    serviceTypeFilter,
    setServiceTypeFilter,
    techFilter,
    setTechFilter,
    clientFilter,
    setClientFilter,
    hasActiveFilters,
    clearFilters,
    activeKpi,
    handleKpiClick,
    feedback,
    setFeedback,
    busyId,
    handleRefresh,
    handleRetryUsers,
    handleUpdateStatusOfflineFirst,
    handleRetrySyncAssignment,
    handleStartServiceLog,
    formModalOpen,
    editingAssignment,
    openCreateModal,
    openEditModal,
    closeFormModal,
    handleAssignmentSaved,
    cancelTarget,
    cancellingTarget,
    cancelError,
    handleRequestCancelAssignment,
    handleCloseCancelModal,
    handleConfirmCancelAssignment,
  } = useAssignments();

  // Mostrar skeleton tanto al hidratar Dexie como durante la primera carga sin caché (C-04)
  const showInitialSkeleton = isLoading || (allAssignments.length === 0 && refreshing);
  const showNetworkError = !showInitialSkeleton && Boolean(loadError) && allAssignments.length === 0;
  const showFilteredEmpty =
    !showInitialSkeleton && !showNetworkError && allAssignments.length > 0 && filteredAssignments.length === 0;
  const showTrueEmpty =
    !showInitialSkeleton && !showNetworkError && allAssignments.length === 0;

  return (
    <div className="space-y-6">
      {/* Encabezado (max-w-none evita el recorte artificial 20ch de base.css, A-06) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="max-w-none text-2xl font-medium tracking-[-0.03em] text-ink">
            {isAdmin ? 'Asignación de Servicios' : 'Mis Asignaciones'}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {isAdmin
              ? 'Despacha y da seguimiento a órdenes de servicio por técnico, cliente y fecha.'
              : 'Agenda de servicios asignados a ti. Disponible offline en caché local.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={!isOnline || refreshing}
            className="btn-secondary"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
            />
            <span>Actualizar</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              disabled={!isOnline}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              <span>Asignar Servicio</span>
            </button>
          )}
        </div>
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2.5 rounded-card border border-accent bg-accent-soft px-4 py-3 text-xs font-medium text-ink">
          <CloudOff className="h-4 w-4 shrink-0 text-accent" />
          <span>
            {isAdmin
              ? 'Modo sin conexión: puedes consultar las asignaciones cacheadas. Conéctate para crear o reasignar servicios.'
              : 'Modo sin conexión: puedes consultar qué atender, dónde ir e iniciar tu bitácora sin señal.'}
          </span>
        </div>
      )}

      {/* Banner no bloqueante de error cuando sí existen asignaciones en caché local (C-04) */}
      {loadError && allAssignments.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-bad bg-bad-soft px-4 py-3 text-xs font-medium text-bad"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Mostrando datos en caché local. Error al actualizar desde el servidor: {loadError}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={!isOnline || refreshing}
            className="btn-secondary text-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
            />
            <span>Reintentar</span>
          </button>
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-card border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-ok bg-ok-soft text-ok'
              : feedback.type === 'info'
                ? 'border-cool bg-cool-soft text-cool'
                : 'border-bad bg-bad-soft text-bad'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-current transition-colors duration-micro hover:bg-paper-3 sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          </button>
        </div>
      )}

      {/* KPIs clicables diferenciados por rol (M-01) */}
      <AssignmentsKpiStrip
        isAdmin={isAdmin}
        isLoading={showInitialSkeleton}
        counts={counts}
        activeKpi={activeKpi}
        onSelectKpi={handleKpiClick}
      />

      {/* Buscador y filtros por estado, ventana de fecha, tipo, técnico y cliente (A-02) */}
      <AssignmentsFilterBar
        isAdmin={isAdmin}
        isOnline={isOnline}
        search={search}
        onSearchChange={setSearch}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        filterTabs={filterTabs}
        dateWindowFilter={dateWindowFilter}
        onDateWindowFilterChange={setDateWindowFilter}
        overdueCount={counts.overdue}
        todayCount={counts.today}
        serviceTypeFilter={serviceTypeFilter}
        onServiceTypeFilterChange={setServiceTypeFilter}
        techFilter={techFilter}
        onTechFilterChange={setTechFilter}
        techFilterOptions={techFilterOptions}
        clientFilter={clientFilter}
        onClientFilterChange={setClientFilter}
        clients={clients}
        usersError={usersError}
        loadingUsers={loadingUsers}
        onRetryUsers={() => void handleRetryUsers()}
        filteredCount={filteredAssignments.length}
        totalCount={allAssignments.length}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearFilters}
      />

      {/* Estados diferenciados: skeleton sin CLS / error de red / vacío real / vacío filtrado / agenda */}
      {showInitialSkeleton ? (
        <AssignmentsSkeleton />
      ) : showNetworkError ? (
        <div role="alert" className="surface-card border-bad/50 px-6 py-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill border border-bad/40 bg-bad-soft text-bad">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
            No se pudieron cargar las asignaciones
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
            {loadError}
          </p>
          {!isOnline && (
            <p className="mx-auto mt-2 max-w-md text-xs font-medium text-accent">
              Actualmente estás sin conexión. Recupera la señal para descargar tu agenda.
            </p>
          )}
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={!isOnline || refreshing}
              className="btn-primary"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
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
            Sin asignaciones para los filtros actuales
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
            Ninguna de las{' '}
            <span className="measured font-medium text-ink-2">{allAssignments.length}</span>{' '}
            {allAssignments.length === 1 ? 'asignación registrada' : 'asignaciones registradas'}{' '}
            coincide con la búsqueda o filtros seleccionados.
          </p>
          <div className="mt-4 flex justify-center">
            <button type="button" onClick={clearFilters} className="btn-primary">
              <RotateCcw className="h-4 w-4" />
              <span>Limpiar filtros</span>
            </button>
          </div>
        </div>
      ) : showTrueEmpty ? (
        <div className="surface-card border-dashed px-6 py-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-pill bg-paper-3 text-muted">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <h2 className="mx-auto mt-3 max-w-none text-base font-medium text-ink">
            {isAdmin
              ? 'Aún no hay servicios asignados'
              : 'No tienes servicios asignados por el momento'}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
            {isAdmin
              ? 'Crea una asignación indicando cliente, técnico, qué atender y dónde.'
              : 'Cuando un administrador te asigne un servicio, aparecerá aquí incluso sin conexión.'}
          </p>
          {isAdmin && isOnline && (
            <div className="mt-4 flex justify-center">
              <button type="button" onClick={openCreateModal} className="btn-primary">
                <Plus className="h-4 w-4" />
                <span>Asignar primer servicio</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <section className="surface-card overflow-hidden">
          <div className="hidden items-center justify-between border-b border-rule bg-paper-3 px-5 py-2.5 text-xs font-medium text-muted lg:flex">
            <span>Agenda de servicio y detalles de despacho</span>
            <span>Acciones</span>
          </div>

          <div className="divide-y divide-rule">
            {filteredAssignments.map((item) => (
              <AssignmentCard
                key={item.id}
                item={item}
                isAdmin={isAdmin}
                isOnline={isOnline}
                currentUserId={user?.id}
                isBusy={busyId === item.id}
                draft={draftsByAssignmentId.get(item.id)}
                now={now}
                onStartServiceLog={(target) => void handleStartServiceLog(target)}
                onMarkInProgress={(target) =>
                  void handleUpdateStatusOfflineFirst(target, 'IN_PROGRESS')
                }
                onRetrySync={(target) => void handleRetrySyncAssignment(target)}
                onEdit={openEditModal}
                onRequestCancel={handleRequestCancelAssignment}
              />
            ))}
          </div>
        </section>
      )}

      {/* Modal de confirmación de cancelación (C-02) */}
      <CancelAssignmentModal
        assignment={cancelTarget}
        isOnline={isOnline}
        isCancelling={cancellingTarget}
        error={cancelError}
        onClose={handleCloseCancelModal}
        onConfirm={() => void handleConfirmCancelAssignment()}
      />

      {/* Modal Crear / Editar Asignación (A-05, C-01, C-02, C-05, A-06, B-01) */}
      {isAdmin && (
        <AssignmentFormModal
          open={formModalOpen}
          editing={editingAssignment}
          isOnline={isOnline}
          clients={clients}
          activeClients={activeClients}
          orgUsers={orgUsers}
          activeTechnicians={activeTechnicians}
          usersError={usersError}
          loadingUsers={loadingUsers}
          onRetryUsers={() => void handleRetryUsers()}
          onClose={closeFormModal}
          onSaved={handleAssignmentSaved}
        />
      )}
    </div>
  );
}
