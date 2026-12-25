import { fromDb, toDb, type DateStr, type MonthStr, type Sen } from '@olw/core';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { useUserId } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { ok, useMoneyMutation } from './queries';

export type CommitmentKind = 'commitment' | 'utility' | 'debt' | 'family';
export const COMMITMENT_KINDS: Record<CommitmentKind, [string, string]> = { commitment: ['📌', 'Commitment'], utility: ['💡', 'Utility'], debt: ['💳', 'Debt'], family: ['👨‍👩‍👧', 'For family'] };
export interface Commitment { id: string; kind: CommitmentKind; name: string; sen: Sen; due_day: number; owed: Sen | null; paidTotal: Sen; paid: boolean }

export function useCommitments(month: MonthStr) {
  return useQuery({
    queryKey: ['money', 'commitments', month],
    queryFn: async () => (await ok<any[]>(supabase.rpc('commitment_list', { p_month: month }))).map((c): Commitment => ({ id: c.id, kind: c.kind, name: c.name, due_day: c.due_day, paid: c.paid, sen: fromDb(c.amount), owed: c.total_owed === null ? null : fromDb(c.total_owed), paidTotal: fromDb(c.paid_total) })),
  });
}
export function useCommitmentActions(month: MonthStr) {
  const user = useUserId();
  return {
    add: useMoneyMutation((c: { kind: CommitmentKind; name: string; sen: Sen; due_day: number; owed: Sen | null }) => ok(supabase.from('commitments').insert({ user_id: user, kind: c.kind, name: c.name, amount: toDb(c.sen), due_day: c.due_day, total_owed: c.owed === null ? null : toDb(c.owed) }).select('id').single())),
    pay: useMoneyMutation(async ({ id, paid }: { id: string; paid: boolean }) => { const { error } = await supabase.rpc('set_commitment_paid', { p_id: id, p_month: month, p_paid: paid }); if (error) throw error; }),
    remove: useMoneyMutation((id: string) => ok(supabase.from('commitments').update({ archived_at: new Date().toISOString() }).eq('id', id).select('id').single())),
  };
}

export type PlannerKind = 'task' | 'stock' | 'vehicle' | 'day' | 'meal' | 'wedding';
export interface PlannerItem { id: string; user_id: string; kind: PlannerKind; title: string; on_date: DateStr | null; done: boolean; visibility: 'private' | 'shared'; data: Record<string, any>; mine: boolean }
export interface PlannerInput { title: string; on_date?: DateStr | null; data?: Record<string, unknown>; shared?: boolean }

export function usePlanner(kind: PlannerKind) {
  const user = useUserId();
  return useQuery({
    queryKey: ['planner', kind],
    queryFn: async () => (await ok<Omit<PlannerItem, 'mine'>[]>(supabase.from('planner_items').select('id,user_id,kind,title,on_date,done,visibility,data').eq('kind', kind).order('on_date', { nullsFirst: false }).order('created_at').limit(1000))).map((r): PlannerItem => ({ ...r, mine: r.user_id === user })),
  });
}
export function usePlannerActions(kind: PlannerKind) {
  const user = useUserId(); const client = useQueryClient();
  const onSuccess = () => client.invalidateQueries({ queryKey: ['planner', kind] });
  return {
    add: useMutation({ onSuccess, mutationFn: (items: PlannerInput[]) => ok(supabase.from('planner_items').insert(items.map((i) => ({ user_id: user, kind, title: i.title, on_date: i.on_date ?? null, data: i.data ?? {}, visibility: i.shared ? 'shared' : 'private' }))).select('id')) }),
    change: useMutation({ onSuccess, mutationFn: ({ id, ...patch }: { id: string } & Partial<Pick<PlannerItem, 'title' | 'on_date' | 'done' | 'data' | 'visibility'>>) => ok(supabase.from('planner_items').update(patch).eq('id', id).select('id').single()) }),
    remove: useMutation({ onSuccess, mutationFn: (id: string) => ok(supabase.from('planner_items').delete().eq('id', id).select('id').single()) }),
  };
}

export function useBalanceBefore(date: DateStr) {
  return useQuery({ queryKey: ['money', 'before', date], queryFn: async () => fromDb(await ok<number>(supabase.rpc('balance_before', { p_date: date }))) });
}
