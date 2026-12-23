/** Month key in the form "YYYY-MM". */
export type MonthKey = string;

const pad = (n: number) => String(n).padStart(2, "0");

/** Local-time-zone calendar date of `d` as "YYYY-MM-DD". */
export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function monthKey(year: number, month: number): MonthKey {
  return `${year}-${pad(month)}`;
}

/** "2026-12-22" -> "2026-12" */
export function monthOf(isoDate: string): MonthKey {
  return isoDate.slice(0, 7);
}

export function parseMonthKey(key: MonthKey): { year: number; month: number } {
  const [y, m] = key.split("-").map(Number);
  return { year: y, month: m };
}

export function addMonths(key: MonthKey, n: number): MonthKey {
  const { year, month } = parseMonthKey(key);
  const idx = year * 12 + (month - 1) + n;
  return monthKey(Math.floor(idx / 12), (idx % 12) + 1);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/** Same day `n` months later, clamped to the month end: 2026-01-31 +1 -> 2026-02-28. */
export function addMonthsToDate(isoDate: string, n: number): string {
  const day = Number(isoDate.slice(8, 10));
  const { year, month } = parseMonthKey(addMonths(monthOf(isoDate), n));
  return `${monthKey(year, month)}-${pad(Math.min(day, daysInMonth(year, month)))}`;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2027-02" -> "Feb 2027" */
export function formatMonth(key: MonthKey): string {
  const { year, month } = parseMonthKey(key);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export function isValidMonthKey(s: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

export function isValidIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const { year, month } = parseMonthKey(s.slice(0, 7));
  const day = Number(s.slice(8, 10));
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}
