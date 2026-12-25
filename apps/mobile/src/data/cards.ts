import { fromDb, toDb, type Cycle, type Sen } from '@olw/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { ok, useMoneyMutation } from './queries';

export type CardKind = 'online_banking' | 'ewallet' | 'cash' | 'credit_card';
export const KINDS: Record<CardKind, string> = { online_banking: 'Bank', ewallet: 'E-wallet', cash: 'Cash', credit_card: 'Credit card' };
/** Names and colours only; no bank logos. */
export const PRESET_CARDS: { name: string; kind: CardKind; color: string }[] = [
  { name: 'CIMB', kind: 'online_banking', color: '#9E1B32' }, { name: 'Bank Rakyat', kind: 'online_banking', color: '#1F4E9A' },
  { name: 'Maybank', kind: 'online_banking', color: '#8A6100' }, { name: 'BSN', kind: 'online_banking', color: '#136B6B' },
  { name: 'TnG eWallet', kind: 'ewallet', color: '#0B5FB0' }, { name: 'Cash', kind: 'cash', color: '#3F6B3A' },
];
export const CARD_COLORS = ['#B8325A', '#9E1B32', '#8A6100', '#3F6B3A', '#136B6B', '#0B5FB0', '#1F4E9A', '#6A3E8F', '#7A4A36', '#33333F'];

export interface MoneyCard { id: string; name: string; kind: CardKind; color: string; balance: Sen; in: Sen; out: Sen }
export function useDashboard(cycle: Cycle) {
  return useQuery({
    queryKey: ['money', 'dashboard', cycle.from, cycle.to],
    queryFn: async () => {
      const d = await ok<any>(supabase.rpc('dashboard', { p_from: cycle.from, p_to: cycle.to, p_prev_from: cycle.prevFrom }));
      return {
        income: fromDb(d.income), expense: fromDb(d.expense), prevIncome: fromDb(d.prev_income), prevExpense: fromDb(d.prev_expense),
        categories: (d.categories as any[]).map((c) => ({ id: c.category_id as string | null, spent: fromDb(c.spent) })),
        cards: (d.cards as any[]).map((c): MoneyCard => ({ ...c, balance: fromDb(c.balance), in: fromDb(c.in), out: fromDb(c.out) })),
      };
    },
  });
}

export function useCardActions() {
  const client = useQueryClient();
  const reload = () => void client.invalidateQueries({ queryKey: ['payment-methods'] });
  const save = useMoneyMutation(async (c: { id: string | null; name: string; kind: CardKind; color: string; balance: Sen }) => {
    const id = await ok<string>(supabase.rpc('save_card', { p_id: c.id, p_name: c.name, p_kind: c.kind, p_color: c.color, p_balance: toDb(c.balance) }));
    reload();
    return id;
  });
  const remove = useMoneyMutation((id: string) => ok(supabase.from('cards').delete().eq('payment_method_id', id).select('payment_method_id').single()));
  return { save, remove };
}
