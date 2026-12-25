import { addDays, type DateStr } from './dates';
import { formatMYR, type Sen } from './money';

export const daysUntil = (from: DateStr, to: DateStr) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** A date that needs attention: overdue, or within the next `soon` days. */
export function dueState(date: DateStr | undefined, today: DateStr, soon = 30): 'none' | 'later' | 'soon' | 'overdue' {
  if (!date) return 'none';
  return date < today ? 'overdue' : date <= addDays(today, soon) ? 'soon' : 'later';
}

export interface Health { score: number; label: string; parts: { label: string; got: number; of: number }[] }
/** A simple, explainable score out of 100. It is a habit guide, not financial advice. */
export function healthScore(v: { income: Sen; expense: Sen; budget: Sen | null; saved: Sen }): Health | null {
  if (v.income <= 0 && v.expense <= 0) return null;
  const rate = v.income > 0 ? (v.income - v.expense) / v.income : -1;
  const parts = [
    { label: 'Money left from income (20% or more is full marks)', got: Math.round(Math.max(0, Math.min(1, rate / 0.2)) * 50), of: 50 },
    { label: 'Within the monthly budget', got: v.budget === null ? 0 : v.expense <= v.budget ? 30 : Math.max(0, Math.round(30 - ((v.expense - v.budget) * 60) / Math.max(1, v.budget))), of: 30 },
    { label: 'Savings goals (3 months of spending is full marks)', got: Math.round(Math.max(0, Math.min(1, v.saved / Math.max(1, v.expense * 3))) * 20), of: 20 },
  ];
  const score = parts.reduce((a, p) => a + p.got, 0);
  return { score, label: score >= 75 ? 'Looking good' : score >= 50 ? 'Doing alright' : 'Needs attention', parts };
}

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export interface ReportRow { date: DateStr; type: 'expense' | 'income'; sen: Sen; category: string; shop: string; note: string }
/** Monthly summary as a printable page. `t` translates the headings. Every piece of text typed by a person is escaped. */
export function reportHtml(title: string, rows: ReportRow[], t: (text: string) => string = (text) => text): string {
  const total = (t: ReportRow['type']) => rows.filter((r) => r.type === t).reduce((a, r) => a + r.sen, 0);
  const grouped = (t: ReportRow['type'], key: (r: ReportRow) => string) => {
    const m = new Map<string, Sen>();
    for (const r of rows) if (r.type === t) m.set(key(r), (m.get(key(r)) ?? 0) + r.sen);
    return [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${formatMYR(v)}</td></tr>`).join('') || '<tr><td>-</td><td class="n">-</td></tr>';
  };
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{font:13px -apple-system,sans-serif;color:#3a2228;margin:32px}h1{color:#c2255c}table{width:100%;border-collapse:collapse;margin-bottom:20px}td,th{border-bottom:1px solid #f1d5dc;padding:6px;text-align:left}.n{text-align:right;white-space:nowrap}</style></head><body>
<h1>${esc(title)}</h1><p>${t('Income')} <b>${formatMYR(total('income'))}</b> · ${t('Expenses')} <b>${formatMYR(total('expense'))}</b> · ${t('Balance')} <b>${formatMYR(total('income') - total('expense'))}</b></p>
<h3>${t('Income')}</h3><table>${grouped('income', (r) => r.shop || r.note || t('Everything else'))}</table>
<h3>${t('Expenses by category')}</h3><table>${grouped('expense', (r) => r.category || t('No category'))}</table>
<h3>${t('All records')}</h3><table><tr><th>${t('Date')}</th><th>${t('Category')}</th><th>${t('Details')}</th><th class="n">${t('Amount')}</th></tr>${rows.map((r) => `<tr><td>${r.date}</td><td>${esc(r.category || t(r.type === 'income' ? 'Income' : 'Expense'))}</td><td>${esc([r.shop, r.note].filter(Boolean).join(' · '))}</td><td class="n">${r.type === 'income' ? '+' : '-'}${formatMYR(r.sen)}</td></tr>`).join('')}</table></body></html>`;
}

/** Common steps for a Muslim wedding in Malaysia. A starting list only: requirements differ by state, so the person checks with the district religious office. */
export const WEDDING_STARTER = ['Set the akad date', 'Book the akad venue', 'Set the wedding reception date', 'Book the reception venue', 'Attend the pre-marriage course', 'HIV screening', 'Apply for permission to marry (religious office)', 'Arrange wali and witnesses', 'Mas kahwin and hantaran', 'Outfits for akad', 'Outfits for sanding', 'Caterer', 'Photographer', 'Invitations', 'Register the marriage'];
