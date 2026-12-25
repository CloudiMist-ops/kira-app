import type { DateStr } from './dates';

export interface TaskData { time?: string | null; repeat?: 'daily' | 'weekly' | null; remind?: number | null; doneOn?: DateStr[]; gcal?: boolean }
export interface TaskLike { on_date: DateStr | null; data: TaskData }

export const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const weekdayOf = (d: DateStr) => new Date(`${d}T00:00:00Z`).getUTCDay();

export function occursOn(task: TaskLike, day: DateStr): boolean {
  if (!task.on_date || day < task.on_date) return false;
  if (task.data.repeat === 'daily') return true;
  if (task.data.repeat === 'weekly') return weekdayOf(day) === weekdayOf(task.on_date);
  return day === task.on_date;
}
export const isDoneOn = (task: TaskLike, day: DateStr) => !!task.data.doneOn?.includes(day);
/** A repeating task is ticked one day at a time. Only the last 60 ticks are kept. */
export function toggleDoneOn(data: TaskData, day: DateStr): TaskData {
  const done = data.doneOn ?? [];
  return { ...data, doneOn: done.includes(day) ? done.filter((d) => d !== day) : [...done, day].sort().slice(-60) };
}
export function tasksOn<T extends TaskLike>(tasks: T[], day: DateStr): T[] {
  return tasks.filter((t) => occursOn(t, day)).sort((a, b) => (a.data.time || '99').localeCompare(b.data.time || '99'));
}
/** Tasks whose alert time has passed within the last hour and are still open. */
export function dueAlerts<T extends TaskLike>(tasks: T[], day: DateStr, minuteOfDay: number): T[] {
  return tasksOn(tasks, day).filter((t) => {
    if (t.data.remind == null || !t.data.time || !isTime(t.data.time) || isDoneOn(t, day)) return false;
    const at = Number(t.data.time.slice(0, 2)) * 60 + Number(t.data.time.slice(3)) - t.data.remind;
    return minuteOfDay >= at && minuteOfDay < at + 60;
  });
}
/** Decides whether Google Calendar needs an event put, removed, or left alone after a task change. */
export function gcalActionForTask(change: { kind: 'upsert' | 'delete'; gcal?: boolean; prevGcal?: boolean }): 'put' | 'remove' | null {
  if (change.kind === 'delete') return change.gcal || change.prevGcal ? 'remove' : null;
  if (change.gcal) return 'put';
  return change.prevGcal ? 'remove' : null;
}

