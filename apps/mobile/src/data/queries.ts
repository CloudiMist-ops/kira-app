import { addMonths, dateStr, fromDb, toDb, toSen, type CheckedItem, type DateStr, type ItemInput, type MonthStr, type Sen, type TransactionForm } from '@olw/core';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { addToOutbox, isNetworkError } from '@/lib/offline';
import { useUserId } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/** Every read and write to the backend goes through this file. */
export async function ok<T>(request: PromiseLike<{ data: T | null; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await request;
  if (error) throw error;
  return data as NonNullable<T>;
}

export interface Category { id: string; name: string; emoji: string; color: string }
export interface PaymentMethod { id: string; name: string }
export interface HistoryRow {
  id: string; type: 'expense' | 'income'; sen: Sen; occurred_on: DateStr; note: string | null; visibility: 'private' | 'shared';
  category_id: string | null; category_name: string | null; category_emoji: string | null; category_color: string | null;
  merchant_name: string | null; payment_method_id: string | null; payment_method_name: string | null; mine: boolean; created_at: string;
}

const allCategories = (user: string) => ({
  queryKey: ['categories'], staleTime: 300_000,
  queryFn: () => ok<(Category & { archived_at: string | null })[]>(supabase.from('categories').select('id,name,emoji,color,archived_at').eq('user_id', user).order('sort_order').order('name')),
});
/** Categories to choose from. */
export function useCategories() {
  return useQuery({ ...allCategories(useUserId()), select: (rows): Category[] => rows.filter((c) => !c.archived_at) });
}
/** Also the removed ones, to name old records. */
export function useCategoryNames() {
  return useQuery(allCategories(useUserId()));
}
export function usePaymentMethods() {
  const user = useUserId();
  return useQuery({ queryKey: ['payment-methods'], staleTime: 300_000, queryFn: () => ok<PaymentMethod[]>(supabase.from('payment_methods').select('id,name').eq('user_id', user).is('archived_at', null).order('sort_order')) });
}

export function useMonth(month: MonthStr) {
  return useQuery({
    queryKey: ['money', 'month', month],
    queryFn: async () => {
      const s = await ok<{ income: string; expense: string; budget: string | null; categories: { category_id: string | null; spent: string }[] }>(supabase.rpc('month_summary', { p_month: month }));
      return { income: fromDb(s.income), expense: fromDb(s.expense), budget: s.budget === null ? null : fromDb(s.budget), categories: s.categories.map((c) => ({ id: c.category_id, spent: fromDb(c.spent) })) };
    },
  });
}

export interface HistoryFilter { month: MonthStr | null; type: 'expense' | 'income' | null; category: string | null; search: string; partner: boolean; method?: string | null; merchant?: string | null; year?: number | null }
export const PAGE = 30;
async function historyPage(f: HistoryFilter, last: HistoryRow | null, limit: number): Promise<HistoryRow[]> {
  const rows = await ok<any[]>(supabase.rpc('transaction_history', {
    p_month: f.month, p_type: f.type, p_payment_method: f.method ?? null, p_merchant: f.merchant ?? null, p_year: f.year ?? null, p_category: f.category, p_search: f.search || null, p_partner: f.partner,
    p_before_date: last?.occurred_on ?? null, p_before_created: last?.created_at ?? null, p_before_id: last?.id ?? null, p_limit: limit,
  }));
  return rows.map(({ amount, ...r }) => ({ ...r, sen: fromDb(amount) }));
}
/** Every record matching the filter, for the spreadsheet export. */
export async function historyAll(filter: HistoryFilter) {
  const rows: HistoryRow[] = [];
  for (let last: HistoryRow | null = null; rows.length < 20000;) {
    const page: HistoryRow[] = await historyPage(filter, last, 100);
    rows.push(...page);
    if (page.length < 100) break;
    last = page.at(-1)!;
  }
  return rows;
}
export function useHistory(filter: HistoryFilter) {
  return useInfiniteQuery({
    queryKey: ['money', 'history', filter],
    initialPageParam: null as HistoryRow | null,
    queryFn: ({ pageParam }) => historyPage(filter, pageParam, PAGE),
    getNextPageParam: (page) => (page.length < PAGE ? undefined : page.at(-1)),
  });
}
export function useRecent() {
  return useQuery({ queryKey: ['money', 'recent'], queryFn: () => historyPage({ month: null, type: null, category: null, search: '', partner: false }, null, 4) });
}

export interface TransactionDraft { form: TransactionForm; items: ItemInput[]; receiptId?: string }
export function useTransaction(id: string | undefined) {
  return useQuery({
    enabled: !!id, queryKey: ['transaction', id], gcTime: 0, // never start editing from an old copy
    queryFn: async (): Promise<TransactionDraft> => {
      const r = await ok<any>(supabase.from('transactions').select('type,amount,occurred_on,note,visibility,category_id,payment_method_id,merchants(name),transaction_items(original_name,quantity,final_price,position)').eq('id', id!).is('deleted_at', null).single());
      return {
        form: { type: r.type, amount: toDb(fromDb(r.amount)), occurredOn: r.occurred_on, note: r.note ?? '', merchant: r.merchants?.name ?? '', categoryId: r.category_id, paymentMethodId: r.payment_method_id, shared: r.visibility === 'shared' },
        items: [...r.transaction_items].sort((x: any, y: any) => x.position - y.position).map((i: any) => ({ name: i.original_name, quantity: String(i.quantity), price: toDb(fromDb(i.final_price)) })),
      };
    },
  });
}

export function useMoneyMutation<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => { void client.invalidateQueries({ queryKey: ['money'] }); } });
}
/** The id is made on the phone, so sending the same record twice saves it once. */
export function useSaveTransaction() {
  const user = useUserId();
  return useMoneyMutation(async ({ id, form, items, receiptId }: { id: string; form: TransactionForm; items: CheckedItem[]; receiptId?: string }) => {
    const data = { type: form.type, amount: toDb(toSen(form.amount)!), occurred_on: form.occurredOn, note: form.note, merchant: form.merchant, category_id: form.categoryId, payment_method_id: form.paymentMethodId, visibility: form.shared ? 'shared' : 'private', receipt_id: receiptId ?? null };
    const list = items.map((i) => ({ name: i.name, quantity: i.quantity, price: toDb(i.sen) }));
    const { error } = await supabase.rpc('save_transaction', { p_id: id, p_data: data, p_items: list });
    if (error && isNetworkError(error)) addToOutbox({ kind: 'record', user, id, data, items: list });
    else if (error) throw error;
  });
}
export function useDeleteTransaction() {
  return useMoneyMutation((id: string) => ok(supabase.from('transactions').update({ deleted_at: new Date().toISOString() }).eq('id', id).select('id').single()));
}

export function useBudget(month: MonthStr, alwaysFresh = false) {
  const user = useUserId();
  return useQuery({
    queryKey: ['money', 'budget', month], refetchOnMount: alwaysFresh ? 'always' : true,
    queryFn: async () => {
      const read = async (m: MonthStr) => (await ok<any[]>(supabase.from('budgets').select('total_amount,budget_categories(category_id,amount)').eq('user_id', user).eq('month', m)))[0];
      const own = await read(month);
      const row = own ?? (await read(addMonths(month, -1)));
      return { exists: !!own, copied: !own && !!row, total: row ? fromDb(row.total_amount) : null, limits: Object.fromEntries((row?.budget_categories ?? []).map((c: any) => [c.category_id, fromDb(c.amount)])) as Record<string, Sen> };
    },
  });
}
export function useSaveBudget() {
  return useMoneyMutation(({ month, total, limits }: { month: MonthStr; total: Sen; limits: Record<string, Sen> }) =>
    ok(supabase.rpc('save_budget', { p_month: month, p_total: toDb(total), p_categories: Object.entries(limits).map(([category_id, sen]) => ({ category_id, amount: toDb(sen) })) })));
}

export interface Streak { user_id: string; current_streak: number; longest_streak: number; total_hearts: number; last_checkin: DateStr | null }
export function useLove() {
  const user = useUserId();
  return useQuery({
    queryKey: ['love'],
    queryFn: async () => {
      const since = new Date(); since.setDate(since.getDate() - 6);
      const [streaks, days, rewards] = await Promise.all([
        ok<Streak[]>(supabase.from('love_streaks').select('user_id,current_streak,longest_streak,total_hearts,last_checkin')),
        ok<{ user_id: string; checkin_date: string }[]>(supabase.from('love_checkins').select('user_id,checkin_date').gte('checkin_date', dateStr(since))),
        ok<{ reward_key: string }[]>(supabase.from('love_rewards').select('reward_key')),
      ]);
      const mine = streaks.find((s) => s.user_id === user) ?? { user_id: user, current_streak: 0, longest_streak: 0, total_hearts: 0, last_checkin: null };
      return { mine, partner: streaks.find((s) => s.user_id !== user) ?? null, days: days.filter((d) => d.user_id === user).map((d) => d.checkin_date), partnerDays: days.filter((d) => d.user_id !== user).map((d) => d.checkin_date), rewards: rewards.map((r) => r.reward_key) };
    },
  });
}
export function useCheckin() {
  const client = useQueryClient(); const user = useUserId();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('love_checkin', { p_source: 'app' });
      if (!error) return data as { new: boolean };
      if (!isNetworkError(error)) throw error;
      const date = dateStr(new Date());
      addToOutbox({ kind: 'heart', user, id: `heart-${date}`, date });
      return { new: true };
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['love'] }),
  });
}

export function usePeople() {
  const user = useUserId();
  return useQuery({
    queryKey: ['people'],
    queryFn: async () => {
      const rows = await ok<{ id: string; display_name: string; theme: unknown }[]>(supabase.from('profiles').select('id,display_name,theme'));
      return { me: rows.find((r) => r.id === user) ?? null, partner: rows.find((r) => r.id !== user) ?? null };
    },
  });
}
export function useSaveProfile() {
  const user = useUserId(); const client = useQueryClient();
  return useMutation({ mutationFn: (v: { display_name?: string; theme?: object }) => ok(supabase.from('profiles').update(v).eq('id', user).select('id').single()), onSuccess: () => client.invalidateQueries({ queryKey: ['people'] }) });
}
export interface PartnerRequests {
  username: string | null; connected: boolean;
  outgoing: { id: string; to: string; status: 'pending' | 'declined' } | null;
  incoming: { id: string; name: string; email: string }[];
}
/** Checked again every few seconds where someone is waiting for an answer. */
export function usePartnerRequests(watch = false) {
  const client = useQueryClient(); const people = usePeople().data;
  const query = useQuery({ queryKey: ['partner-requests'], refetchInterval: watch ? 8000 : 60000, queryFn: () => ok<PartnerRequests>(supabase.rpc('my_partner_requests')) });
  const connected = query.data?.connected;
  const shown = people ? !!people.partner : undefined;
  // The other person accepted or disconnected: everything visible may have changed.
  useEffect(() => { if (connected !== undefined && shown !== undefined && connected !== shown) void client.invalidateQueries(); }, [client, connected, shown]);
  return query;
}
/** Joining or leaving changes who can see what, so everything is loaded again. */
export function usePartnerActions() {
  const client = useQueryClient();
  const reload = () => client.invalidateQueries();
  const call = async (name: string, args?: object) => { const { error } = await supabase.rpc(name, args); if (error) throw error; };
  return {
    send: useMutation({ mutationFn: (to: string) => call('send_partner_request', { p_to: to }), onSuccess: reload }),
    cancel: useMutation({ mutationFn: (id: string) => call('cancel_partner_request', { p_id: id }), onSuccess: reload }),
    answer: useMutation({ mutationFn: (v: { id: string; accept: boolean }) => call('answer_partner_request', { p_id: v.id, p_accept: v.accept }), onSettled: reload }),
    username: useMutation({ mutationFn: (name: string) => call('set_username', { p_username: name }), onSuccess: reload }),
    leave: useMutation({ mutationFn: () => call('leave_household'), onSuccess: reload }),
  };
}

export function useMerchants() {
  const user = useUserId();
  return useQuery({ queryKey: ['money', 'merchants'], queryFn: () => ok<{ id: string; name: string }[]>(supabase.from('merchants').select('id,name').eq('user_id', user).order('name').limit(200)) });
}
