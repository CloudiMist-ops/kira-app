import { describe, expect, it } from 'vitest';
import * as c from '../src';

describe('planner', () => {
  it('keeps the 31st at the end of short months', () => { expect(c.dayInMonth('2027-02-01', 31)).toBe('2027-02-28'); expect(c.firstDue(5, '2026-12-25')).toBe('2027-01-05'); expect(c.firstDue(25, '2026-12-25')).toBe('2026-12-25'); });
  it('forecasts from finished months only', () => {
    expect(c.project([5, 10000, 20000, 30000], 2)).toEqual({ monthsUsed: 3, average: 20000, low: 20000, base: 40000, high: 60000, assumed: false });
    expect(c.project([10000], 1)).toMatchObject({ monthsUsed: 0, low: 8500, high: 11500, assumed: true });
    expect(c.project([], 1)).toBeNull(); expect(c.project([0, 0], 1)).toBeNull();
  });
  it('plans savings', () => { expect(c.monthlyNeeded(100000, 10000, '2027-03-01', '2026-12-25')).toBe(30000); expect(c.monthlyNeeded(100, 100, '2027-03-01', '2026-12-25')).toBeNull(); });
  it('costs a trip', () => expect(c.commute({ km: 20, litresPer100km: 7, petrolPrice: 1.99, toll: 250, roundTrip: true })).toEqual({ petrol: 557, toll: 500, total: 1057 }));
});

describe('receipts', () => {
  const base: c.Receipt = { receiptId: crypto.randomUUID(), alreadySavedOn: null, merchant: 'Watsons', date: '2026-12-20', currency: 'MYR', total: 4500, discount: 500, category: null, items: [{ name: 'Micellar Water', quantity: 1, sen: 5000 }] };
  it('accepts items printed before the discount', () => expect(c.receiptWarnings(base)).toEqual([]));
  it('points out what does not add up', () => {
    expect(c.receiptWarnings({ ...base, discount: null })[0]).toMatch(/RM 50.00 but the total is RM 45.00/);
    expect(c.receiptWarnings({ ...base, total: null, date: null, currency: 'SGD', alreadySavedOn: '2026-12-01', items: [{ name: 'x', quantity: 1, sen: null }] })).toHaveLength(5);
  });
  it('checks item rows', () => {
    expect(c.checkItems([{ name: 'Lip Tint', quantity: '2', price: '30' }, { name: '', quantity: '1', price: '' }])).toEqual({ items: [{ name: 'Lip Tint', quantity: 2, sen: 3000 }], bad: null });
    expect(c.checkItems([{ name: 'a', quantity: '1', price: '1' }, { name: 'b', quantity: '0', price: '1' }]).bad).toBe(2);
  });
});

describe('Kira backup', () => {
  it('converts names, money and old goal balances', () => {
    const k = c.readKira(JSON.stringify({ version: 1, categories: [{ name: 'Makanan & Kafe', icon: '🍔' }], limit: 0, budgets: { Bil: 10000 }, loves: { '2026-12-01': 'hai' }, aliases: {}, routes: [],
      entries: [{ id: 'a', type: 'expense', category: 'Toll & RFID', sen: 1250, date: '2026-12-01', note: '', payment: 'Tunai' }], recurring: [],
      goals: [{ name: 'Cuti', target: 100000, saved: 30000, due: '', history: [{ date: '2026-11-01', sen: 10000 }] }] }), '2026-12-25');
    expect(k.entries[0]).toMatchObject({ category: 'Toll', payment: 'Cash', amount: '12.50' });
    expect(k.budget).toBe('100.00');
    expect(k.goals[0]).toMatchObject({ due: null, history: [{ date: '2026-11-01', amount: '200.00' }, { date: '2026-11-01', amount: '100.00' }] });
  });
  it.each(['nope', '{}', '{"categories":[{"name":"x"}],"entries":[{"id":"a","date":"2026-02-30"}]}'])('refuses %s', (t) => expect(() => c.readKira(t)).toThrow(/Kira/));
});
