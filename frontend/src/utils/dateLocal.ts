const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Parsea una fecha ISO o instancia `Date` evitando el desfase UTC en cadenas
 * puras `YYYY-MM-DD` (que `new Date('YYYY-MM-DD')` interpreta en UTC).
 */
function parseSafeLocalDate(isoOrDate: string | Date | null | undefined): {
  date: Date;
  isDateOnly: boolean;
} | null {
  if (isoOrDate === null || isoOrDate === undefined) return null;

  if (isoOrDate instanceof Date) {
    return Number.isNaN(isoOrDate.getTime()) ? null : { date: isoOrDate, isDateOnly: false };
  }

  const trimmed = isoOrDate.trim();
  if (!trimmed) return null;

  const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const parsed = new Date(year, month - 1, day, 0, 0, 0, 0);
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.getFullYear() !== year ||
      parsed.getMonth() !== month - 1 ||
      parsed.getDate() !== day
    ) {
      return null;
    }
    return { date: parsed, isDateOnly: true };
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return { date: parsed, isDateOnly: false };
}

/**
 * Devuelve la clave de fecha calendario local (`YYYY-MM-DD`) usando
 * `getFullYear()`, `getMonth() + 1` y `getDate()` en la zona horaria local.
 * Retorna cadena vacía si el valor es nulo o inválido.
 */
export function toLocalDateKey(isoOrDate: string | Date | null | undefined): string {
  const parsed = parseSafeLocalDate(isoOrDate);
  if (!parsed) return '';

  const { date } = parsed;
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Indica si la fecha corresponde al día calendario de hoy en zona horaria local.
 */
export function isTodayLocal(
  isoOrDate: string | Date | null | undefined,
  now: Date = new Date()
): boolean {
  if (Number.isNaN(now.getTime())) return false;
  const dateKey = toLocalDateKey(isoOrDate);
  if (!dateKey) return false;
  return dateKey === toLocalDateKey(now);
}

/**
 * Indica si una fecha/hora ya venció respecto al instante actual en zona horaria local.
 * Para fechas sin hora (`YYYY-MM-DD`), se considera vencida solo si el día calendario
 * local completo es anterior al día de hoy.
 */
export function isOverdueLocal(
  isoOrDate: string | Date | null | undefined,
  now: Date = new Date()
): boolean {
  if (Number.isNaN(now.getTime())) return false;
  const parsed = parseSafeLocalDate(isoOrDate);
  if (!parsed) return false;

  if (parsed.isDateOnly) {
    const endOfDay = new Date(
      parsed.date.getFullYear(),
      parsed.date.getMonth(),
      parsed.date.getDate(),
      23,
      59,
      59,
      999
    );
    return endOfDay.getTime() < now.getTime();
  }

  return parsed.date.getTime() < now.getTime();
}
