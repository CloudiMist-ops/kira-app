import { describe, expect, it } from 'vitest';
import { reminders } from '../src';

describe('reminders', () => {
  const list = reminders({
    today: '2026-12-25',
    commitments: [{ name: 'Car', sen: 65000, due_day: 28, paid: false }, { name: 'TNB', sen: 1000, due_day: 28, paid: true }],
    vehicles: [{ title: 'Myvi', data: { roadtax: '2027-01-10', insurance: '2020-01-01' } }],
    events: [{ title: 'Akad', on_date: '2027-02-02', done: false }, { title: 'Done', on_date: '2027-02-02', done: true }],
  });
  it('skips paid, past and finished things, soonest first', () => {
    expect(list[0]).toEqual({ date: '2026-12-27', hour: 9, title: 'Car', body: 'RM 650.00 is due tomorrow' });
    expect(list.filter((r) => r.title === 'TNB').map((r) => r.date)).toEqual(['2027-01-27', '2027-01-28']);
    expect(list.filter((r) => r.title === 'Myvi').map((r) => r.date)).toEqual(['2027-01-03', '2027-01-09']);
    expect(list.map((r) => r.title)).not.toContain('Done');
    expect([...list].sort((a, b) => a.date.localeCompare(b.date))).toEqual(list);
  });
});
