import { addMonths, monthOf, type DateStr, type MonthStr } from './dates';
import type { Sen } from './money';

/** Kira's planning maths: forecast, savings and commuting. */

/** The day of the month, or the last day when the month is too short. */
export function dayInMonth(month: MonthStr, day: number): DateStr {
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return `${month.slice(0, 8)}${String(Math.min(day, last)).padStart(2, '0')}`;
}
/** First date on or after today that falls on this day of the month. */
export function firstDue(day: number, today: DateStr): DateStr {
  const date = dayInMonth(monthOf(today), day);
  return date >= today ? date : dayInMonth(addMonths(monthOf(today), 1), day);
}

export interface Projection { monthsUsed: number; average: Sen; low: Sen; base: Sen; high: Sen; assumed: boolean }
/**
 * `spending` is newest first and starts with the running month. Uses up to six finished months.
 * With fewer than three the range is an assumed 15% either way; with none, the running month is the base.
 */
export function project(spending: Sen[], months: number): Projection | null {
  const finished = spending.slice(1, 7);
  const basis = finished.length ? finished : spending.slice(0, 1);
  if (!basis.length || basis.every((s) => s === 0)) return null;
  const average = Math.round(basis.reduce((a, b) => a + b, 0) / basis.length);
  const assumed = basis.length < 3;
  return {
    monthsUsed: finished.length, average, assumed, base: average * months,
    low: (assumed ? Math.round(average * 0.85) : Math.min(...basis)) * months,
    high: (assumed ? Math.round(average * 1.15) : Math.max(...basis)) * months,
  };
}

/** Sen to put aside each month to reach the goal in time. */
export function monthlyNeeded(target: Sen, saved: Sen, due: DateStr | null, today: DateStr): Sen | null {
  if (!due || saved >= target) return null;
  const months = (Number(due.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(due.slice(5, 7)) - Number(today.slice(5, 7));
  return Math.ceil((target - saved) / Math.max(1, months));
}

export interface Trip { km: number; litresPer100km: number; petrolPrice: number; toll: Sen; roundTrip: boolean }
/** Distance and toll are one way. The petrol price is in ringgit per litre. */
export function commute({ km, litresPer100km, petrolPrice, toll, roundTrip }: Trip): { petrol: Sen; toll: Sen; total: Sen } {
  const legs = roundTrip ? 2 : 1;
  const petrol = Math.round(km * legs * litresPer100km * petrolPrice); // km * l/100km * RM/l * 100 sen / 100
  return { petrol, toll: toll * legs, total: petrol + toll * legs };
}
