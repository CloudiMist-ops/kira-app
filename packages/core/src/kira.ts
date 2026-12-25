import { z } from 'zod';
import { dateStr, isValidDate } from './dates';
import { toDb } from './money';

/** Reads a full backup from Kira, the earlier web version. Throws instead of taking half a file. */
const date = z.string().refine((d) => isValidDate(d) && d >= '2000-01-01' && d <= '2100-12-31');
const sen = z.number().int().nonnegative();
const kind = z.enum(['expense', 'income']);
const backup = z.object({
  categories: z.array(z.object({ name: z.string().min(1), icon: z.string().optional() })).min(1),
  entries: z.array(z.object({
    id: z.string().min(1), type: kind, category: z.string(), sen, date, note: z.string(), payment: z.string().optional(), merchant: z.string().optional(),
    items: z.array(z.object({ name: z.string().min(1), quantity: z.number().positive().nullish(), sen: sen.nullable() })).default([]),
  })),
  limit: sen.default(0), budgets: z.record(z.string(), sen).default({}),
  goals: z.array(z.object({ name: z.string().min(1), target: sen, saved: sen, due: z.string().optional(), history: z.array(z.object({ date, sen: z.number().int() })).default([]) })).default([]),
  recurring: z.array(z.object({ name: z.string().min(1), sen, type: kind, category: z.string(), day: z.number().int().min(1).max(31), next: date })).default([]),
  routes: z.array(z.object({ name: z.string().min(1), km: z.number(), per100: z.number(), petrolSen: z.number(), tollSen: z.number().default(0), roundTrip: z.boolean().default(false) })).default([]),
  loves: z.record(date, z.string()).default({}),
});

const CATEGORY: Record<string, string> = { 'Makanan & Kafe': 'Makanan & Minuman', 'Toll & RFID': 'Toll', Bil: 'Bil & Utiliti', 'Lain-lain': 'Others' };
const PAYMENT: Record<string, string> = { Tunai: 'Cash', 'Kad Debit': 'Debit Card', 'Kad Kredit': 'Credit Card', 'Lain-lain': 'Other' };
const cut = (s: string, n: number) => [...s.trim()].slice(0, n).join('');
const category = (name: string) => cut(CATEGORY[name] ?? name, 40);

export function readKira(text: string, today = dateStr(new Date())) {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('This is not a Kira backup file.'); }
  const parsed = backup.safeParse(raw);
  if (!parsed.success) throw new Error('This is not a complete Kira backup file. Nothing was imported.');
  const k = parsed.data;
  const entries = k.entries.filter((e) => e.sen > 0);
  const limits = Object.entries(k.budgets).filter(([, v]) => v > 0);
  return {
    categories: k.categories.map((c) => ({ name: category(c.name), emoji: cut(c.icon ?? '🍓', 8) || '🍓' })).filter((c) => c.name),
    entries: entries.map((e) => ({
      id: e.id, type: e.type, amount: toDb(e.sen), date: e.date, note: cut(e.note, 500) || null, merchant: cut(e.merchant ?? '', 120) || null,
      category: e.type === 'income' ? null : category(e.category), payment: e.payment ? PAYMENT[e.payment] ?? e.payment : null,
      items: e.items.filter((i) => i.sen !== null && i.name.trim()).slice(0, 100).map((i) => ({ name: cut(i.name, 200), quantity: Math.max(0.001, i.quantity ?? 1), price: toDb(i.sen!) })),
    })),
    budget: toDb(k.limit || limits.reduce((a, [, v]) => a + v, 0)),
    limits: limits.map(([name, v]) => ({ category: category(name), amount: toDb(v) })),
    goals: k.goals.filter((g) => g.target > 0).map((g) => {
      const history = g.history.filter((h) => h.sen !== 0);
      // Older Kira goals have a balance without a full history. The difference becomes an opening amount.
      const opening = g.saved - history.reduce((a, h) => a + h.sen, 0);
      const first = history[0]?.date ?? today;
      return { name: cut(g.name, 60), target: toDb(g.target), due: g.due && isValidDate(g.due) ? g.due : null, history: [...(opening ? [{ date: first, amount: toDb(opening) }] : []), ...history.map((h) => ({ date: h.date, amount: toDb(h.sen) }))] };
    }),
    recurring: k.recurring.filter((r) => r.sen > 0).map((r) => ({ name: cut(r.name, 80), type: r.type, amount: toDb(r.sen), category: r.type === 'income' ? null : category(r.category), day: r.day, next: r.next })),
    routes: k.routes.filter((r) => r.km > 0 && r.per100 > 0 && r.petrolSen > 0).map((r) => ({ name: cut(r.name, 80), km: r.km.toFixed(2), per100: r.per100.toFixed(2), petrol: (r.petrolSen / 100).toFixed(3), toll: toDb(Math.max(0, Math.round(r.tollSen))), round_trip: r.roundTrip })),
    hearts: Object.entries(k.loves).map(([d, message]) => ({ date: d, message: cut(message, 280) })),
  };
}
export type KiraImport = ReturnType<typeof readKira>;
