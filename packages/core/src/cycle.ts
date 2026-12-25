import { addDays, addMonths, type DateStr } from './dates';

export interface Cycle { from: DateStr; to: DateStr; prevFrom: DateStr }
const start = (month: string, day: number) => `${month.slice(0, 7)}-${String(day).padStart(2, '0')}`;

/** The pay cycle holding `date`, moved by `offset` cycles. startDay is 1 to 28, so every month has it. */
export function payCycle(date: DateStr, startDay: number, offset = 0): Cycle {
  const month = `${date.slice(0, 7)}-01`;
  const first = addMonths(month, (Number(date.slice(8, 10)) >= startDay ? 0 : -1) + offset);
  return { from: start(first, startDay), to: addDays(start(addMonths(first, 1), startDay), -1), prevFrom: start(addMonths(first, -1), startDay) };
}
/** Share of income not spent, in whole percent. Null when there is no income to compare with. */
export const savingsRate = (income: number, expense: number) => (income > 0 ? Math.round(((income - expense) * 100) / income) : null);

/** Values starting with = + - @ are prefixed so a spreadsheet never runs them as a formula. */
export function toCsv(rows: string[][]): string {
  const cell = (v: string) => { const safe = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v; return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe; };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
