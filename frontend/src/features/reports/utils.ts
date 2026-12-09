import type { ExecutiveReportFilters } from '../../types';
import { toLocalDateKey } from '../../utils/dateLocal';
import type { DatePresetId, DatePresetOption } from './types';

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatReportDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed);
  } catch {
    return iso;
  }
}

export function formatLocalDateOnly(dateKey: string): string {
  const match = DATE_ONLY_REGEX.exec(dateKey.trim());
  if (!match) return dateKey;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (Number.isNaN(date.getTime())) return dateKey;
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function isValidDateKey(value: string | null | undefined): value is string {
  if (!value) return false;
  return DATE_ONLY_REGEX.test(value.trim());
}

/**
 * Calcula los 5 presets rápidos de periodo estrictamente en zona horaria local.
 */
export function buildDatePresets(now: Date = new Date()): DatePresetOption[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = toLocalDateKey(today);

  const sevenDaysAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
  const firstOfThisMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const firstOfPrevMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const lastOfPrevMonth = new Date(today.getFullYear(), today.getMonth(), 0);

  return [
    {
      id: 'today',
      label: 'Hoy',
      dateFrom: todayKey,
      dateTo: todayKey,
    },
    {
      id: '7d',
      label: '7 días',
      dateFrom: toLocalDateKey(sevenDaysAgo),
      dateTo: todayKey,
    },
    {
      id: 'this_month',
      label: 'Este mes',
      dateFrom: toLocalDateKey(firstOfThisMonth),
      dateTo: todayKey,
    },
    {
      id: 'prev_month',
      label: 'Mes anterior',
      dateFrom: toLocalDateKey(firstOfPrevMonth),
      dateTo: toLocalDateKey(lastOfPrevMonth),
    },
    {
      id: 'all',
      label: 'Todo',
      dateFrom: '',
      dateTo: '',
    },
  ];
}

export function resolveActiveDatePreset(
  dateFrom: string | undefined,
  dateTo: string | undefined,
  presets: DatePresetOption[]
): DatePresetId | null {
  const normalizedFrom = dateFrom || '';
  const normalizedTo = dateTo || '';
  const match = presets.find(
    (preset) => preset.dateFrom === normalizedFrom && preset.dateTo === normalizedTo
  );
  return match ? match.id : null;
}

export function formatPeriodSummary(
  dateFrom: string | undefined,
  dateTo: string | undefined,
  isDateRangeInvalid: boolean
): string {
  if (isDateRangeInvalid) {
    return 'Rango de fechas inválido';
  }
  if (dateFrom && dateTo) {
    if (dateFrom === dateTo) {
      return formatLocalDateOnly(dateFrom);
    }
    return `${formatLocalDateOnly(dateFrom)} – ${formatLocalDateOnly(dateTo)}`;
  }
  if (dateFrom) {
    return `Desde ${formatLocalDateOnly(dateFrom)}`;
  }
  if (dateTo) {
    return `Hasta ${formatLocalDateOnly(dateTo)}`;
  }
  return 'Todo el historial';
}

/**
 * Construye una URL de drill-down hacia el Dashboard (`/`) prefiltrando
 * por cliente, técnico, fechas locales, tipo de servicio y estado compatible.
 */
export function buildDashboardLogsUrl(
  baseFilters: ExecutiveReportFilters,
  overrides: Partial<ExecutiveReportFilters> = {}
): string {
  const merged: ExecutiveReportFilters = {
    ...baseFilters,
    ...overrides,
  };
  const params = new URLSearchParams();

  if (merged.client) params.set('client', merged.client);
  if (merged.technician) params.set('technician', merged.technician);
  if (merged.date_from) params.set('dateFrom', merged.date_from);
  if (merged.date_to) params.set('dateTo', merged.date_to);
  if (merged.service_type) params.set('serviceType', merged.service_type);

  if (merged.status === 'SIGNED' || merged.status === 'CLOSED') {
    params.set('filter', 'SIGNED');
  } else if (merged.status === 'DRAFT') {
    params.set('filter', 'UNSIGNED');
  } else if (merged.status === 'SYNCED') {
    params.set('filter', 'SYNCED');
  }

  const query = params.toString();
  return query ? `/?${query}` : '/';
}
