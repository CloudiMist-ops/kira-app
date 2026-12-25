import { describe, expect, it } from 'vitest';
import { daysUntil, dueState, healthScore, reportHtml } from '../src';

describe('life helpers', () => {
  it('flags due dates', () => {
    expect([dueState('2026-12-24', '2026-12-25'), dueState('2027-01-10', '2026-12-25'), dueState('2027-05-01', '2026-12-25'), dueState(undefined, '2026-12-25')]).toEqual(['overdue', 'soon', 'later', 'none']);
    expect(daysUntil('2026-12-25', '2027-01-01')).toBe(7);
  });
  it('scores between 0 and 100', () => {
    expect(healthScore({ income: 500000, expense: 300000, budget: 350000, saved: 900000 })?.score).toBe(100);
    expect(healthScore({ income: 0, expense: 1000, budget: null, saved: 0 })?.score).toBe(0);
    expect(healthScore({ income: 0, expense: 0, budget: null, saved: 0 })).toBeNull();
  });
  it('escapes typed text in the report', () => {
    const html = reportHtml('R', [{ date: '2026-12-01', type: 'expense', sen: 100, category: 'A', shop: '<script>x</script>', note: '"q"' }]);
    expect(html).not.toContain('<script>');
    expect(html).toContain('RM 1.00');
  });
});
