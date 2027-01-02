export const IST_TIMEZONE = 'Asia/Kolkata';

/** Returns today's date in Asia/Kolkata as YYYY-MM-DD. */
export function getIstTodayDateString(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Adds whole calendar days to a YYYY-MM-DD date string safely (UTC noon avoids DST quirks). */
export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** Returns (target - base) in whole calendar days for YYYY-MM-DD strings. */
export function diffDaysBetweenDateStrings(baseDate: string, targetDate: string): number {
  const [by, bm, bd] = baseDate.split('-').map(Number);
  const [ty, tm, td] = targetDate.split('-').map(Number);
  const baseMs = Date.UTC(by, bm - 1, bd);
  const targetMs = Date.UTC(ty, tm - 1, td);
  return Math.round((targetMs - baseMs) / 86_400_000);
}

/** Returns UTC ISO bounds [startIso, endIso) for the current calendar month in Asia/Kolkata. */
export function getIstCurrentMonthBoundsIso(): { startIso: string; endIso: string } {
  const today = getIstTodayDateString();
  const [year, month] = today.split('-').map(Number);
  const startIso = `${year}-${String(month).padStart(2, '0')}-01T00:00:00+05:30`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const endIso = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01T00:00:00+05:30`;
  return {
    startIso: new Date(startIso).toISOString(),
    endIso: new Date(endIso).toISOString(),
  };
}

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).toLocaleDateString('en-GB', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
