import { addDays, addMonths, monthOf, type DateStr } from './dates';
import { formatMYR, type Sen } from './money';

export interface Reminder { date: DateStr; hour: number; title: string; body: string }
export interface ReminderSources {
  today: DateStr;
  commitments: { name: string; sen: Sen; due_day: number; paid: boolean }[];
  vehicles: { title: string; data: Record<string, unknown> }[];
  events: { title: string; on_date: DateStr | null; done: boolean }[];
}

/** Day 31 falls on the last day of a shorter month. */
const dayOf = (month: string, day: number) => `${month.slice(0, 8)}${String(Math.min(day, new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate())).padStart(2, '0')}`;

/** What to remind about, soonest first. iPhone keeps at most 64 pending notices, so the list is capped. */
export function reminders(s: ReminderSources, limit = 50): Reminder[] {
  const out: Reminder[] = [];
  const add = (due: DateStr, before: number[], title: string, body: string) => {
    for (const days of before) {
      const date = addDays(due, -days);
      if (date >= s.today) out.push({ date, hour: 9, title, body: days === 0 ? `${body} today` : days === 1 ? `${body} tomorrow` : `${body} in ${days} days` });
    }
  };
  const month = monthOf(s.today);
  for (const c of s.commitments) {
    for (const [m, paid] of [[month, c.paid], [addMonths(month, 1), false]] as const) {
      if (!paid) add(dayOf(m, c.due_day), [1, 0], c.name, `${formatMYR(c.sen)} is due`);
    }
  }
  for (const v of s.vehicles) {
    for (const [key, label, before] of [['roadtax', 'Road tax ends', [30, 7, 1]], ['insurance', 'Insurance ends', [30, 7, 1]], ['nextService', 'Service is due', [7, 0]]] as const) {
      const due = v.data[key];
      if (typeof due === 'string') add(due, [...before], v.title, label);
    }
  }
  for (const e of s.events) if (e.on_date && !e.done) add(e.on_date, [1], e.title, 'Planned');
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, limit);
}
