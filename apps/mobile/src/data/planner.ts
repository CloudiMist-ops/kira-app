import { firstDue, fromDb, toDb, type DateStr, type KiraImport, type MonthStr, type Sen } from '@olw/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUserId } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { ok, useMoneyMutation } from './queries';

/** Reads and writes for the pages that came from Kira. Keys start with 'money' so saving a record refreshes them. */
const done = async (request: PromiseLike<{ error: unknown }>) => { const { error } = await request; if (error) throw error; };

export interface Price { product_id: string; name: string; times: number; average: Sen; lowest: Sen; lowest_on: DateStr; lowest_at: string | null; latest: Sen; latest_on: DateStr; latest_at: string | null }
export function usePrices(search: string) {
  return useQuery({ queryKey: ['money', 'prices', search], queryFn: async () => (await ok<any[]>(supabase.rpc('price_list', { p_search: search }))).map((p) => ({ ...p, average: fromDb(p.average), lowest: fromDb(p.lowest), latest: fromDb(p.latest) }) as Price) });
}
export function useProductPrices(id: string) {
  return useQuery({ queryKey: ['money', 'product', id], queryFn: async () => (await ok<any[]>(supabase.rpc('product_prices', { p_product: id }))).map((p) => ({ date: p.occurred_on as DateStr, sen: fromDb(p.price), merchant: p.merchant as string | null })) });
}
export const useMergeProducts = () => useMoneyMutation(({ from, into }: { from: string; into: string }) => done(supabase.rpc('merge_products', { p_from: from, p_into: into })));

export function useMonthDays(month: MonthStr) {
  return useQuery({ queryKey: ['money', 'days', month], queryFn: async () => (await ok<any[]>(supabase.rpc('month_days', { p_month: month }))).map((d) => ({ day: d.day as DateStr, spent: fromDb(d.spent), income: fromDb(d.income) })) });
}
export function useDay(day: DateStr) {
  const user = useUserId();
  return useQuery({
    queryKey: ['money', 'day', day],
    queryFn: async () => (await ok<any[]>(supabase.from('transactions').select('id,type,amount,occurred_on,note,visibility,created_at,categories(id,name,emoji,color),merchants(name),payment_methods(id,name)').eq('user_id', user).eq('occurred_on', day).is('deleted_at', null).order('created_at', { ascending: false }).limit(100)))
      .map((r) => ({ id: r.id, type: r.type, sen: fromDb(r.amount), occurred_on: r.occurred_on, note: r.note, visibility: r.visibility, created_at: r.created_at, mine: true, category_id: r.categories?.id ?? null, category_name: r.categories?.name ?? null, category_emoji: r.categories?.emoji ?? null, category_color: r.categories?.color ?? null, merchant_name: r.merchants?.name ?? null, payment_method_id: r.payment_methods?.id ?? null, payment_method_name: r.payment_methods?.name ?? null })),
  });
}
export function useMonthlySpending(until: MonthStr, months: number, category: string | null = null) {
  return useQuery({ queryKey: ['money', 'spending', until, months, category], queryFn: async () => (await ok<any[]>(supabase.rpc('monthly_spending', { p_until: until, p_months: months, p_category: category }))).map((m) => ({ month: m.month as MonthStr, sen: fromDb(m.spent) })) });
}
export function useAnalysis(month: MonthStr) {
  return useQuery({
    queryKey: ['money', 'analysis', month],
    queryFn: async () => {
      const a = await ok<any>(supabase.rpc('month_analysis', { p_month: month }));
      const named = (rows: any[]) => rows.map((r) => ({ name: r.name as string, sen: fromDb(r.spent) }));
      return { spent: fromDb(a.spent), before: fromDb(a.before), days: a.days as number, categories: a.categories.map((c: any) => ({ id: c.category_id as string | null, sen: fromDb(c.spent), before: fromDb(c.before) })) as { id: string | null; sen: Sen; before: Sen }[], merchants: named(a.merchants), payments: named(a.payments) };
    },
  });
}

export interface Goal { id: string; name: string; target: Sen; due: DateStr | null; saved: Sen; history: { id: string; date: DateStr; sen: Sen }[] }
export function useGoals() {
  const user = useUserId();
  return useQuery({
    queryKey: ['goals'],
    queryFn: async () => (await ok<any[]>(supabase.from('savings_goals').select('id,name,target_amount,target_date,savings_contributions(id,amount,contributed_on,created_at)').eq('user_id', user).order('created_at'))).map((g) => {
      const history = g.savings_contributions.map((c: any) => ({ id: c.id, date: c.contributed_on, sen: fromDb(c.amount), at: c.created_at })).sort((a: any, b: any) => (b.date + b.at).localeCompare(a.date + a.at));
      return { id: g.id, name: g.name, target: fromDb(g.target_amount), due: g.target_date, history, saved: history.reduce((a: number, h: any) => a + h.sen, 0) } as Goal;
    }),
  });
}
function useSimple<V>(key: string, fn: (v: V) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => { void client.invalidateQueries({ queryKey: [key] }); } });
}
export function useGoalActions() {
  const user = useUserId();
  return {
    add: useSimple('goals', (g: { name: string; target: Sen; due: DateStr | null }) => done(supabase.from('savings_goals').insert({ user_id: user, name: g.name, target_amount: toDb(g.target), target_date: g.due }))),
    move: useSimple('goals', (c: { id: string; goal: string; sen: Sen; date: DateStr }) => done(supabase.from('savings_contributions').upsert({ id: c.id, user_id: user, goal_id: c.goal, amount: toDb(c.sen), contributed_on: c.date }, { ignoreDuplicates: true }))),
    remove: useSimple('goals', (id: string) => done(supabase.from('savings_goals').delete().eq('id', id))),
  };
}

export interface Recurring { id: string; name: string; type: 'expense' | 'income'; sen: Sen; next_due: DateStr; anchor_day: number | null }
export function useRecurring() {
  const user = useUserId();
  return useQuery({ queryKey: ['money', 'recurring'], queryFn: async () => (await ok<any[]>(supabase.from('recurring_transactions').select('id,name,type,amount,next_due,anchor_day').eq('user_id', user).eq('active', true).order('next_due'))).map(({ amount, ...r }) => ({ ...r, sen: fromDb(amount) }) as Recurring) });
}
export function useRecurringActions() {
  const user = useUserId();
  return {
    add: useMoneyMutation((r: { name: string; type: 'expense' | 'income'; sen: Sen; day: number; categoryId: string | null; today: DateStr }) => done(supabase.from('recurring_transactions').insert({ user_id: user, name: r.name, type: r.type, amount: toDb(r.sen), category_id: r.categoryId, frequency: 'monthly', anchor_day: r.day, next_due: firstDue(r.day, r.today) }).then((x) => (x.error ? x : supabase.rpc('post_recurring'))))),
    remove: useMoneyMutation((id: string) => done(supabase.from('recurring_transactions').delete().eq('id', id))),
    post: useMoneyMutation(() => ok<number>(supabase.rpc('post_recurring'))),
  };
}

export interface SavedRoute { id: string; name: string; km: number; litres: number; petrolPrice: number; toll: Sen; roundTrip: boolean }
export function useRoutes() {
  const user = useUserId();
  return useQuery({ queryKey: ['routes'], queryFn: async () => (await ok<any[]>(supabase.from('saved_routes').select('*').eq('user_id', user).order('name'))).map((r) => ({ id: r.id, name: r.name, km: Number(r.distance_km), litres: Number(r.litres_per_100km), petrolPrice: Number(r.petrol_price), toll: fromDb(r.toll_amount), roundTrip: r.round_trip }) as SavedRoute) });
}
export function useRouteActions() {
  const user = useUserId();
  return {
    add: useSimple('routes', (r: Omit<SavedRoute, 'id'>) => done(supabase.from('saved_routes').insert({ user_id: user, name: r.name, origin: '', destination: '', distance_km: r.km, litres_per_100km: r.litres, petrol_price: r.petrolPrice, toll_amount: toDb(r.toll), round_trip: r.roundTrip }))),
    remove: useSimple('routes', (id: string) => done(supabase.from('saved_routes').delete().eq('id', id))),
  };
}

export function useCategoryActions() {
  const user = useUserId();
  return {
    add: useSimple('categories', (c: { name: string; emoji: string; color: string }) => done(supabase.from('categories').insert({ user_id: user, ...c }))),
    hide: useSimple('categories', (id: string) => done(supabase.from('categories').update({ archived_at: new Date().toISOString() }).eq('id', id))),
  };
}

export interface Memory { id: string; body: string; memory_date: DateStr; user_id: string }
export function useMemories() {
  return useQuery({ queryKey: ['love', 'memories'], queryFn: () => ok<Memory[]>(supabase.from('love_memories').select('id,body,memory_date,user_id').order('memory_date', { ascending: false }).order('created_at', { ascending: false }).limit(50)) });
}
export function useAddMemory() {
  const user = useUserId();
  return useSimple('love', (m: { body: string; date: DateStr; shared: boolean }) => done(supabase.from('love_memories').insert({ user_id: user, body: m.body, memory_date: m.date, visibility: m.shared ? 'shared' : 'private' })));
}

export function useImportKira() {
  const client = useQueryClient();
  return useMutation({ mutationFn: (data: KiraImport) => ok<{ entries: number; known: number; goals: number; recurring: number; hearts: number }>(supabase.rpc('import_kira', { p: data })), onSuccess: () => { void client.invalidateQueries(); } });
}
