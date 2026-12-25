import { describe, expect, it } from 'vitest';
import { payCycle, savingsRate, toCsv } from '../src';

describe('pay cycle', () => {
  it('starts on the chosen day, also across a year end', () => {
    expect(payCycle('2026-12-25', 26)).toEqual({ from: '2026-11-26', to: '2026-12-25', prevFrom: '2026-10-26' });
    expect(payCycle('2026-12-26', 26)).toEqual({ from: '2026-12-26', to: '2027-01-25', prevFrom: '2026-11-26' });
    expect(payCycle('2027-01-10', 26)).toEqual({ from: '2026-12-26', to: '2027-01-25', prevFrom: '2026-11-26' });
  });
  it('is the calendar month when it starts on the 1st, and can move', () => {
    expect(payCycle('2026-12-25', 1)).toEqual({ from: '2026-12-01', to: '2026-12-31', prevFrom: '2026-11-01' });
    expect(payCycle('2026-03-15', 1, -1).to).toBe('2026-02-28');
  });
  it('works out the savings rate', () => {
    expect(savingsRate(100000, 13000)).toBe(87);
    expect(savingsRate(0, 500)).toBeNull();
  });
  it('writes safe CSV', () => {
    expect(toCsv([['a,b', '=1+1', '-12.50', 'say "hi"']])).toBe('"a,b",\'=1+1,-12.50,"say ""hi"""');
  });
});
