import { db, type LocalServiceAssignment } from '../db/indexedDb';

interface MarkInProgressOptions {
  isOnline: boolean;
  syncSingleAssignment: (assignmentId: string) => Promise<unknown>;
}

/**
 * Marca una asignación PENDING como IN_PROGRESS de forma offline-first en Dexie
 * y dispara su sincronización en segundo plano si existe conexión.
 */
export async function markAssignmentInProgressOfflineFirst(
  assignment: LocalServiceAssignment,
  options: MarkInProgressOptions
): Promise<LocalServiceAssignment> {
  if (assignment.status !== 'PENDING') {
    return assignment;
  }

  const nowIso = new Date().toISOString();
  await db.serviceAssignments.update(assignment.id, {
    status: 'IN_PROGRESS',
    pendingStatus: 'IN_PROGRESS',
    syncStatus: 'PENDING',
    syncError: null,
    updatedAt: nowIso,
  });

  const updated: LocalServiceAssignment = {
    ...assignment,
    status: 'IN_PROGRESS',
    pendingStatus: 'IN_PROGRESS',
    syncStatus: 'PENDING',
    syncError: null,
    updatedAt: nowIso,
  };

  if (options.isOnline) {
    void options.syncSingleAssignment(assignment.id).catch(() => {
      // El error queda reflejado en syncStatus: 'ERROR' y syncError dentro de Dexie
    });
  }

  return updated;
}
