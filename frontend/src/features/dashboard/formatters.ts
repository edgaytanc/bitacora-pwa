import { toLocalDateKey } from '../../utils/dateLocal';

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatTimeOnly(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDateGroupHeader(dateKey: string): string {
  try {
    const today = new Date();
    const todayKey = toLocalDateKey(today);
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const yesterdayKey = toLocalDateKey(yesterday);

    if (dateKey === todayKey) return 'Hoy';
    if (dateKey === yesterdayKey) return 'Ayer';

    const [y, m, d] = dateKey.split('-').map(Number);
    if (!y || !m || !d) return dateKey;
    const date = new Date(y, m - 1, d);
    if (Number.isNaN(date.getTime())) return dateKey;
    return new Intl.DateTimeFormat('es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(date);
  } catch {
    return dateKey;
  }
}

export function formatQueueBreakdown(logsCount: number, assignmentsCount: number): string {
  const parts: string[] = [];
  if (logsCount > 0) {
    parts.push(`${logsCount} ${logsCount === 1 ? 'bitácora' : 'bitácoras'}`);
  }
  if (assignmentsCount > 0) {
    parts.push(
      `${assignmentsCount} ${assignmentsCount === 1 ? 'asignación' : 'asignaciones'}`
    );
  }
  if (parts.length === 0) return '0 registros';
  return parts.join(' y ');
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
