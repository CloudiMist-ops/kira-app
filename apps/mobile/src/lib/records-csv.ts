import { toCsv, toDb } from '@olw/core';
import type { HistoryRow } from '@/data/queries';
import type { Translate } from './i18n';

/** Records as a spreadsheet in the person's language. Importing understands both languages. */
export function recordsCsv(rows: HistoryRow[], t: Translate, nameOf: (name: string) => string): string {
  const head = ['Date', 'Type', 'Amount (RM)', 'Category', 'Shop', 'Paid with', 'Note'].map((h) => t(h));
  // The byte order mark lets Excel read accents and emoji.
  return '\uFEFF' + toCsv([head, ...rows.map((r) => [r.occurred_on, t(r.type === 'income' ? 'Income' : 'Expense'), toDb(r.sen), nameOf(r.category_name ?? ''), r.merchant_name ?? '', nameOf(r.payment_method_name ?? ''), r.note ?? ''])]);
}
