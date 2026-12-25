import { describe, expect, it } from 'vitest';
import { dueAlerts, gcalActionForTask, isDoneOn, tasksOn, toggleDoneOn } from '../src';

const t = (on_date: string, data = {}) => ({ on_date, data });
describe('tasks', () => {
  const list = [t('2026-12-25', { time: '18:00', remind: 10 }), t('2026-12-18', { repeat: 'weekly' }), t('2026-12-01', { repeat: 'daily', time: '07:00', remind: 0 }), t('2026-12-26')];
  it('shows one-off, daily and weekly tasks on the right day, by time', () => {
    expect(tasksOn(list, '2026-12-25').map((x) => x.data)).toEqual([list[2]!.data, list[0]!.data, list[1]!.data]);
    expect(tasksOn(list, '2026-11-30')).toEqual([]);
  });
  it('ticks one day only and alerts inside the hour', () => {
    const done = { ...list[2]!, data: toggleDoneOn(list[2]!.data, '2026-12-25') };
    expect([isDoneOn(done, '2026-12-25'), isDoneOn(done, '2026-12-26')]).toEqual([true, false]);
    expect(dueAlerts(list, '2026-12-25', 17 * 60 + 50)).toHaveLength(1);
    expect(dueAlerts(list, '2026-12-25', 17 * 60 + 49)).toHaveLength(0);
    expect(dueAlerts([done], '2026-12-25', 7 * 60)).toHaveLength(0);
  });
  it('decides Google Calendar sync for offline/online task updates and deletes', () => {
    expect(gcalActionForTask({ kind: 'upsert', gcal: true })).toBe('put');
    expect(gcalActionForTask({ kind: 'upsert', gcal: false, prevGcal: true })).toBe('remove');
    expect(gcalActionForTask({ kind: 'upsert', gcal: false, prevGcal: false })).toBeNull();
    expect(gcalActionForTask({ kind: 'delete', gcal: true })).toBe('remove');
    expect(gcalActionForTask({ kind: 'delete', gcal: false, prevGcal: true })).toBe('remove');
    expect(gcalActionForTask({ kind: 'delete', gcal: false })).toBeNull();
  });
});

