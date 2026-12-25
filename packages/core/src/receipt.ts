import { z } from 'zod';
import { formatMYR, toSen, type Sen } from './money';

/** What the scan-receipt function returns. Checked again here: AI output is never trusted as it comes. */
export const receiptSchema = z.object({
  receiptId: z.string().uuid(),
  alreadySavedOn: z.string().nullable(),
  merchant: z.string().nullable(), date: z.string().nullable(), currency: z.string().nullable(),
  total: z.number().int().positive().nullable(), discount: z.number().int().positive().nullable(), category: z.string().nullable(),
  items: z.array(z.object({ name: z.string().min(1).max(200), quantity: z.number().positive().nullable(), sen: z.number().int().nonnegative().nullable() })).max(100),
});
export type Receipt = z.infer<typeof receiptSchema>;

export function receiptWarnings(r: Receipt): string[] {
  const out: string[] = [];
  if (r.alreadySavedOn) out.push(`This same picture was already saved as a record on ${r.alreadySavedOn}.`);
  if (r.total === null) out.push('The total could not be read. Enter it yourself.');
  if (r.date === null) out.push("The date could not be read, so today's date is filled in.");
  if (r.currency && !/^(MYR|RM)$/i.test(r.currency)) out.push(`The receipt is in ${r.currency}, not ringgit.`);
  if (r.items.some((i) => i.sen === null)) out.push('Some item prices could not be read. Fill them in or remove those items.');
  else if (r.total !== null && r.items.length) {
    const sum = r.items.reduce((a, i) => a + i.sen!, 0);
    // 5 sen allows for cash rounding. Items may be printed before or after the discount.
    if (![sum, sum - (r.discount ?? 0)].some((v) => Math.abs(v - r.total!) <= 5)) out.push(`The items add up to ${formatMYR(sum)} but the total is ${formatMYR(r.total)}. Tax, a charge or a discount may explain it.`);
  }
  return out;
}

export interface ItemInput { name: string; quantity: string; price: string }
export type CheckedItem = { name: string; quantity: number; sen: Sen };
/** Empty rows are ignored. Returns the row number (from 1) of the first bad one. */
export function checkItems(rows: ItemInput[]): { items: CheckedItem[]; bad: number | null } {
  const items: CheckedItem[] = [];
  for (const [i, row] of rows.entries()) {
    if (!row.name.trim() && !row.price.trim()) continue;
    const quantity = Number(row.quantity.trim() || '1');
    const sen = toSen(row.price);
    if (!row.name.trim() || row.name.trim().length > 200 || !(quantity > 0 && quantity < 100000) || sen === null || sen < 0) return { items: [], bad: i + 1 };
    items.push({ name: row.name.trim(), quantity: Math.round(quantity * 1000) / 1000 || 0.001, sen });
  }
  return { items, bad: null };
}
