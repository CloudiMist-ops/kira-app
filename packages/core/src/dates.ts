/** Calendar dates are plain 'YYYY-MM-DD' strings, so time zones can never shift a purchase to another day. */
export type DateStr = string;
/** First day of a month, 'YYYY-MM-01'. */
export type MonthStr = string;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n: number) => String(n).padStart(2, '0');

export function dateStr(d: Date): DateStr {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function addDays(s: DateStr, days: number): DateStr {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function monthOf(s: DateStr): MonthStr {
  return `${s.slice(0, 7)}-01`;
}

export function addMonths(m: MonthStr, months: number): MonthStr {
  const index = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + months;
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${pad((index % 12) + 1)}-01`;
}

export function monthLabel(m: MonthStr): string {
  return `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
}

/** 25 Dec 2026 */
export function dayLabel(s: DateStr): string {
  return `${Number(s.slice(8, 10))} ${MONTHS[Number(s.slice(5, 7)) - 1]!.slice(0, 3)} ${s.slice(0, 4)}`;
}
