import type { LocalServiceAssignment } from '../db/indexedDb';
import type { AssignmentStatus } from '../types';

export type ScheduleUrgency = 'OVERDUE' | 'TODAY' | 'TOMORROW' | 'UPCOMING' | 'UNSCHEDULED';
export type DateWindowFilter = 'ALL' | 'OVERDUE' | 'TODAY' | 'WEEK' | 'UNSCHEDULED';

export interface ScheduleUrgencyInfo {
  level: ScheduleUrgency;
  label: string;
  shortLabel: string;
}

const LOCAL_DATETIME_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

export function formatScheduled(iso: string | null | undefined): string {
  if (!iso) return 'Sin fecha programada';
  try {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(parsed);
  } catch {
    return iso;
  }
}

export function formatLocalTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
}

export function toDateTimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Parsea un valor `datetime-local` (`YYYY-MM-DDTHH:mm`) estrictamente en hora local,
 * validando que corresponda a una fecha de calendario real.
 */
export function parseLocalDateTimeInput(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const match = LOCAL_DATETIME_REGEX.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  const parsed = new Date(year, month - 1, day, hour, minute, second, 0);
  if (Number.isNaN(parsed.getTime())) return null;

  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day ||
    parsed.getHours() !== hour ||
    parsed.getMinutes() !== minute ||
    parsed.getSeconds() !== second
  ) {
    return null;
  }

  return parsed;
}

export function toTimestampMs(iso: string | null | undefined): number {
  if (!iso) return Number.POSITIVE_INFINITY;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? Number.POSITIVE_INFINITY : ms;
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function endOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

function addLocalDays(date: Date, days: number): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + days,
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds()
  );
}

function formatOverdueRelative(diffMs: number): string {
  const minutes = Math.max(1, Math.floor(diffMs / 60_000));
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} h`;
  }
  const days = Math.floor(hours / 24);
  return `${days} d`;
}

export function isActiveAssignmentStatus(status: AssignmentStatus): boolean {
  return status === 'PENDING' || status === 'IN_PROGRESS';
}

export function isOverdueAssignment(
  item: Pick<LocalServiceAssignment, 'status' | 'scheduledFor'>,
  now = new Date()
): boolean {
  if (!isActiveAssignmentStatus(item.status) || !item.scheduledFor) return false;
  const ms = Date.parse(item.scheduledFor);
  return !Number.isNaN(ms) && ms < now.getTime();
}

export function isScheduledTodayLocal(
  item: Pick<LocalServiceAssignment, 'scheduledFor'>,
  now = new Date()
): boolean {
  if (!item.scheduledFor) return false;
  const ms = Date.parse(item.scheduledFor);
  if (Number.isNaN(ms)) return false;
  const start = startOfLocalDay(now).getTime();
  const end = endOfLocalDay(now).getTime();
  return ms >= start && ms <= end;
}

/**
 * Clasifica la urgencia temporal en zona horaria local para órdenes activas
 * (`PENDING` / `IN_PROGRESS`). Devuelve `null` para órdenes completadas o canceladas.
 */
export function getScheduleUrgency(
  item: Pick<LocalServiceAssignment, 'status' | 'scheduledFor'>,
  now = new Date()
): ScheduleUrgencyInfo | null {
  if (!isActiveAssignmentStatus(item.status)) {
    return null;
  }

  if (!item.scheduledFor) {
    return {
      level: 'UNSCHEDULED',
      label: 'Sin fecha',
      shortLabel: 'Sin fecha',
    };
  }

  const scheduled = new Date(item.scheduledFor);
  if (Number.isNaN(scheduled.getTime())) {
    return {
      level: 'UNSCHEDULED',
      label: 'Sin fecha',
      shortLabel: 'Sin fecha',
    };
  }

  const nowMs = now.getTime();
  const scheduledMs = scheduled.getTime();

  if (scheduledMs < nowMs) {
    return {
      level: 'OVERDUE',
      label: `Vencida · hace ${formatOverdueRelative(nowMs - scheduledMs)}`,
      shortLabel: 'Vencida',
    };
  }

  const todayStartMs = startOfLocalDay(now).getTime();
  const tomorrowStartMs = startOfLocalDay(addLocalDays(now, 1)).getTime();
  const dayAfterTomorrowStartMs = startOfLocalDay(addLocalDays(now, 2)).getTime();

  if (scheduledMs >= todayStartMs && scheduledMs < tomorrowStartMs) {
    return {
      level: 'TODAY',
      label: `Hoy · ${formatLocalTime(scheduled)}`,
      shortLabel: 'Hoy',
    };
  }

  if (scheduledMs >= tomorrowStartMs && scheduledMs < dayAfterTomorrowStartMs) {
    return {
      level: 'TOMORROW',
      label: `Mañana · ${formatLocalTime(scheduled)}`,
      shortLabel: 'Mañana',
    };
  }

  return {
    level: 'UPCOMING',
    label: formatScheduled(item.scheduledFor),
    shortLabel: 'Próxima',
  };
}

export function matchesDateWindow(
  item: Pick<LocalServiceAssignment, 'status' | 'scheduledFor'>,
  windowFilter: DateWindowFilter,
  now = new Date()
): boolean {
  if (windowFilter === 'ALL') return true;

  if (windowFilter === 'UNSCHEDULED') {
    return !item.scheduledFor || Number.isNaN(Date.parse(item.scheduledFor));
  }

  if (windowFilter === 'OVERDUE') {
    return isOverdueAssignment(item, now);
  }

  if (!item.scheduledFor) return false;
  const scheduledMs = Date.parse(item.scheduledFor);
  if (Number.isNaN(scheduledMs)) return false;

  const todayStartMs = startOfLocalDay(now).getTime();
  if (windowFilter === 'TODAY') {
    const todayEndMs = endOfLocalDay(now).getTime();
    return scheduledMs >= todayStartMs && scheduledMs <= todayEndMs;
  }

  if (windowFilter === 'WEEK') {
    const weekEndMs = endOfLocalDay(addLocalDays(now, 6)).getTime();
    return scheduledMs >= todayStartMs && scheduledMs <= weekEndMs;
  }

  return true;
}

function getPendingBucket(item: LocalServiceAssignment, nowMs: number, todayEndMs: number): number {
  const scheduledMs = toTimestampMs(item.scheduledFor);
  if (!Number.isFinite(scheduledMs)) return 3; // Sin fecha al final de PENDING
  if (scheduledMs < nowMs) return 0; // Vencidas primero
  if (scheduledMs <= todayEndMs) return 1; // Hoy
  return 2; // Futuras
}

/**
 * Ordenamiento numérico priorizado:
 * 1. `IN_PROGRESS` (programadas ascendentes, sin fecha al final)
 * 2. `PENDING` (vencidas → hoy → futuras ascendentes → sin fecha)
 * 3. `COMPLETED` (más recientes primero)
 * 4. `CANCELLED` (más recientes primero)
 */
export function compareAssignmentsPriority(
  a: LocalServiceAssignment,
  b: LocalServiceAssignment,
  now = new Date()
): number {
  const statusOrder: Record<AssignmentStatus, number> = {
    IN_PROGRESS: 0,
    PENDING: 1,
    COMPLETED: 2,
    CANCELLED: 3,
  };

  if (statusOrder[a.status] !== statusOrder[b.status]) {
    return statusOrder[a.status] - statusOrder[b.status];
  }

  const nowMs = now.getTime();
  const todayEndMs = endOfLocalDay(now).getTime();

  if (a.status === 'PENDING') {
    const aBucket = getPendingBucket(a, nowMs, todayEndMs);
    const bBucket = getPendingBucket(b, nowMs, todayEndMs);
    if (aBucket !== bBucket) {
      return aBucket - bBucket;
    }

    if (aBucket === 3) {
      const aCreated = toTimestampMs(a.createdAt);
      const bCreated = toTimestampMs(b.createdAt);
      if (aCreated !== bCreated) return aCreated - bCreated;
    } else {
      const aScheduled = toTimestampMs(a.scheduledFor);
      const bScheduled = toTimestampMs(b.scheduledFor);
      if (aScheduled !== bScheduled) return aScheduled - bScheduled;
    }
    return a.id.localeCompare(b.id);
  }

  if (a.status === 'IN_PROGRESS') {
    const aScheduled = toTimestampMs(a.scheduledFor);
    const bScheduled = toTimestampMs(b.scheduledFor);
    if (aScheduled !== bScheduled) {
      return aScheduled - bScheduled;
    }
    const aCreated = toTimestampMs(a.createdAt);
    const bCreated = toTimestampMs(b.createdAt);
    if (aCreated !== bCreated) return aCreated - bCreated;
    return a.id.localeCompare(b.id);
  }

  // COMPLETED y CANCELLED: más recientes primero
  const aRecent = toTimestampMs(a.updatedAt || a.createdAt);
  const bRecent = toTimestampMs(b.updatedAt || b.createdAt);
  const aSafe = Number.isFinite(aRecent) ? aRecent : 0;
  const bSafe = Number.isFinite(bRecent) ? bRecent : 0;
  if (aSafe !== bSafe) {
    return bSafe - aSafe;
  }
  return a.id.localeCompare(b.id);
}
