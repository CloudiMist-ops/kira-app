import { gcalActionForTask } from '@olw/core';
import { dehydrate, hydrate, onlineManager, QueryClient, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { putEvent, removeEvent } from './drive';
import { useUserId } from './session';
import { supabase } from './supabase';

/**
 * Offline support for the browser: the last figures seen are kept on the phone, and new records
 * wait in a line until there is a connection. Both are tied to one account.
 */
const web = Platform.OS === 'web' && typeof window !== 'undefined';
const read = <T>(key: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return fallback; } };

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000, gcTime: 7 * 86_400_000, networkMode: 'always' }, mutations: { networkMode: 'always' } },
});

if (web) {
  onlineManager.setEventListener((set) => {
    set(navigator.onLine);
    const on = () => set(true), off = () => set(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  });
}
export const useOnline = () => useSyncExternalStore((change) => onlineManager.subscribe(change), () => onlineManager.isOnline(), () => true);
export const isNetworkError = (error: unknown) => !onlineManager.isOnline() || /failed to fetch|network|load failed|fetch failed/i.test((error as { message?: string })?.message ?? '');

export type Waiting =
  | { kind: 'record'; user: string; id: string; data: Record<string, unknown>; items: unknown[]; problem?: string }
  | { kind: 'heart'; user: string; id: string; date: string; problem?: string }
  | { kind: 'task'; user: string; id: string; row: { title: string; data: { gcal?: boolean } } & Record<string, unknown>; prevGcal?: boolean; problem?: string }
  | { kind: 'task-delete'; user: string; id: string; title: string; gcal?: boolean; problem?: string };

const OUTBOX = 'olw-outbox';
const listeners = new Set<() => void>();
let cached: { raw: string; list: Waiting[] } = { raw: '', list: [] };
function outbox(): Waiting[] {
  if (!web) return [];
  const raw = localStorage.getItem(OUTBOX) ?? '[]';
  if (raw !== cached.raw) cached = { raw, list: read<Waiting[]>(OUTBOX, []) };
  return cached.list;
}
function setOutbox(list: Waiting[]) { localStorage.setItem(OUTBOX, JSON.stringify(list)); listeners.forEach((l) => l()); }
export function addToOutbox(item: Waiting) { setOutbox([...outbox().filter((w) => w.id !== item.id), item]); }
export function dropFromOutbox(id: string) { setOutbox(outbox().filter((w) => w.id !== id)); }
export function useOutbox() {
  const user = useUserId();
  const list = useSyncExternalStore((change) => { listeners.add(change); return () => listeners.delete(change); }, outbox, () => cached.list);
  return list.filter((w) => w.user === user);
}

let sending = false;
/** Sends what is waiting. Ids are made on the phone, so sending twice saves once. */
/** Change the task, or add it if it is not there yet. (An upsert would need the right to change who owns a row.) */
export async function pushTask(row: Record<string, unknown>) {
  const { id, user_id: _owner, kind: _kind, ...changes } = row;
  const changed = await supabase.from('planner_items').update(changes).eq('id', id as string).select('id');
  if (changed.error || changed.data.length) return { error: changed.error };
  return { error: (await supabase.from('planner_items').insert(row as never)).error };
}

export async function flush(user: string) {
  if (sending || !onlineManager.isOnline()) return;
  sending = true;
  let sent = 0;
  try {
    for (const item of outbox().filter((w) => w.user === user)) {
      const { error } = item.kind === 'record'
        ? await supabase.rpc('save_transaction', { p_id: item.id, p_data: item.data, p_items: item.items })
        : item.kind === 'heart' ? await supabase.rpc('love_checkin', { p_date: item.date, p_source: 'app' })
          : item.kind === 'task-delete' ? await supabase.from('planner_items').delete().eq('id', item.id)
            : await pushTask(item.row);
      if (!error) {
        dropFromOutbox(item.id); sent++;
        if (item.kind === 'task') {
          const action = gcalActionForTask({ kind: 'upsert', gcal: item.row.data.gcal, prevGcal: item.prevGcal });
          if (action === 'put') void putEvent(item.id).catch(() => {});
          else if (action === 'remove') void removeEvent(item.id).catch(() => {});
        } else if (item.kind === 'task-delete' && gcalActionForTask({ kind: 'delete', gcal: item.gcal }) === 'remove') {
          void removeEvent(item.id).catch(() => {});
        }
      }
      else if (error.code === '22023' || /^(22|23)/.test(error.code ?? '')) addToOutbox({ ...item, problem: error.message }); // refused: the person decides
      else break; // no connection or not signed in: try again later
    }
  } finally { sending = false; }
  if (sent) void queryClient.invalidateQueries();
}

const CACHE = 'olw-cache';
export function clearOfflineCache(clearQueue = false) {
  if (!web) return;
  localStorage.removeItem(CACHE);
  if (clearQueue) { localStorage.removeItem(OUTBOX); cached = { raw: '[]', list: [] }; listeners.forEach((l) => l()); }
}

/** Restores the last figures for this account, keeps them saved, and sends the waiting line. */
export function useOffline() {
  const user = useUserId();
  const client = useQueryClient();
  const online = useOnline();
  const [restored, setRestored] = useState<string | null>(null);
  useEffect(() => {
    if (!web || !user) return;
    const saved = read<{ user: string; state: Parameters<typeof hydrate>[1] } | null>(CACHE, null);
    // Restored figures are only a stand-in: ask again at once.
    if (saved?.user === user) { hydrate(client, saved.state); void client.invalidateQueries(); }
    else clearOfflineCache();
    setRestored(user);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const keep = () => {
      clearTimeout(timer); timer = undefined;
      const state = dehydrate(client, { shouldDehydrateQuery: (q) => q.state.data !== undefined && !['transaction', 'receipt-of', 'drive'].includes(String(q.queryKey[0])) });
      try { localStorage.setItem(CACHE, JSON.stringify({ user, state })); } catch { /* full: keep the older copy */ }
    };
    const stop = client.getQueryCache().subscribe(() => { clearTimeout(timer); timer = setTimeout(keep, 800); });
    const leaving = () => { if (timer) keep(); };
    window.addEventListener('pagehide', leaving);
    return () => { clearTimeout(timer); stop(); window.removeEventListener('pagehide', leaving); };
  }, [user, client]);
  useEffect(() => {
    if (!user || !online) return;
    void flush(user);
    const again = () => { if (document.visibilityState === 'visible') void flush(user); };
    if (!web) return;
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [user, online]);
  return !web || !user || restored === user;
}
