import type { Sen } from './money';

export type BudgetState = 'none' | 'ok' | 'progress' | 'approaching' | 'warning' | 'reached' | 'over';

export interface BudgetStatus {
  /** Whole percent, rounded down so 99.9% never shows as 100%. */
  percent: number;
  remaining: Sen;
  state: BudgetState;
}

export function budgetStatus(spent: Sen, limit: Sen): BudgetStatus {
  const remaining = limit - spent;
  if (limit <= 0) return { percent: 0, remaining, state: 'none' };
  const percent = Math.max(0, Math.floor((spent * 100) / limit));
  const state: BudgetState =
    spent > limit ? 'over' : spent === limit ? 'reached' : percent >= 90 ? 'warning' : percent >= 75 ? 'approaching' : percent >= 50 ? 'progress' : 'ok';
  return { percent, remaining, state };
}
