import { describe, expect, it } from 'vitest';
import * as c from '../src';

describe('money', () => {
  it.each([['24.90', 2490], ['RM 1,250.5', 125050], [0.1, 10], ['1234567.89', 123456789], ['-5', -500], ['19.', 1900]])('parses %s', (a, b) => expect(c.toSen(a)).toBe(b));
  it.each(['', 'abc', '12,50', '1.234', '1e5', '99999999999', '1,2,3'])('rejects %s', (a) => expect(c.toSen(a)).toBeNull());
  it('does not drift', () => {
    expect(Array.from({ length: 1000 }, () => c.toSen('0.10')!).reduce((a, b) => a + b, 0)).toBe(10000);
    expect(c.toDb(c.toSen('1.05')!)).toBe('1.05');
    expect(c.toDb(-5)).toBe('-0.05');
  });
  it('formats MYR', () => {
    expect(c.formatMYR(125000)).toBe('RM 1,250.00');
    expect(c.formatMYR(-5)).toBe('-RM 0.05');
  });
  it('fails loudly on bad data', () => expect(() => c.fromDb('x')).toThrow());
});

describe('dates', () => {
  it('validates real dates', () => {
    expect(c.isValidDate('2028-02-29')).toBe(true);
    expect(c.isValidDate('2026-02-29')).toBe(false);
  });
  it('moves across years', () => {
    expect(c.addMonths('2026-12-01', 1)).toBe('2027-01-01');
    expect(c.addMonths('2026-01-01', -1)).toBe('2025-12-01');
    expect(c.addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('labels', () => expect([c.monthLabel('2026-12-01'), c.dayLabel('2026-12-05')]).toEqual(['December 2026', '5 Dec 2026']));
});

describe('budget', () => {
  it.each([[0, 'ok'], [5000, 'progress'], [7500, 'approaching'], [9999, 'warning'], [10000, 'reached'], [10001, 'over']])('%i of 10000 is %s', (s, st) => expect(c.budgetStatus(s, 10000).state).toBe(st));
  it('handles no budget', () => expect(c.budgetStatus(500, 0)).toEqual({ percent: 0, remaining: -500, state: 'none' }));
});

describe('love', () => {
  it('keeps the streak until the end of the next day', () => {
    expect(c.liveStreak(12, '2026-12-24', '2026-12-25')).toBe(12);
    expect(c.liveStreak(12, '2026-12-23', '2026-12-25')).toBe(0);
    expect(c.liveStreak(0, null, '2026-12-25')).toBe(0);
  });
  it('grows the plant', () => {
    expect(c.plantStage(0).name).toBe('Seed');
    expect(c.plantStage(12)).toMatchObject({ name: 'Leafy plant', next: 14 });
    expect(c.plantStage(500).next).toBeNull();
  });
});

describe('theme and forms', () => {
  it.each(['#FFB7C5', '#E85D75', '#000000', '#FFFFFF', '#808080', '#E9DDF5'])('text on %s is readable', (bg) => expect(c.contrast(bg, c.readableOn(bg))).toBeGreaterThanOrEqual(4.5));
  it.each([['#FFB7C5', '#FFFFFF'], ['#E85D75', '#FFFFFF'], ['#7A2E3E', '#2A1B1F']])('%s becomes readable as text on %s', (a, b) => expect(c.contrast(c.readableText(a, b), b)).toBeGreaterThanOrEqual(4.5));
  it.each([['Short-1', 'Use at least 10 characters'], ['LONG-ENOUGH-1', 'Add a lower case letter'], ['long-enough-1', 'Add an upper case letter'], ['Long-enough-x', 'Add a number'], ['LongEnough123', 'Add a symbol like ! or #']])(
    'refuses the password %s like Supabase does', (password, message) => expect(c.passwordSchema.safeParse(password).error?.issues[0]?.message).toBe(message));
  it.each([...`!@#$%^&*()_+-=[]{};'\\:"|<>?,./\`~`])('accepts %s as the symbol', (s) => expect(c.passwordSchema.safeParse(`LongEnough1${s}`).success).toBe(true));
  it('requires a category for an expense only', () => {
    const base = { amount: '5', occurredOn: '2026-12-25', merchant: '', note: '', categoryId: null, paymentMethodId: null, shared: false };
    expect(c.transactionForm.safeParse({ ...base, type: 'expense' }).success).toBe(false);
    expect(c.transactionForm.safeParse({ ...base, type: 'income' }).success).toBe(true);
    expect(c.transactionForm.safeParse({ ...base, type: 'income', amount: '0' }).success).toBe(false);
  });
});
