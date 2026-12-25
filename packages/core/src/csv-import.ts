import { toDb, toSen } from './money';

export interface CsvRecord { type: 'expense' | 'income'; date: string; amount: string; category: string; shop: string; method: string; note: string }

/** Rows of a CSV file, with quoted fields. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], field = '', quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) { if (c !== '"') field += c; else if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim()));
}

/** Reads this app's export, in English or Malay, and Kira's. Rows that cannot be read are counted, never guessed. */
export function readCsvRecords(text: string): { records: CsvRecord[]; skipped: number } {
  const [head, ...rows] = parseCsv(text);
  const names = (head ?? []).map((h) => h.trim().toLowerCase());
  const col = (...wanted: string[]) => names.findIndex((n) => wanted.includes(n));
  const at = { date: col('date', 'tarikh'), type: col('type', 'jenis'), amount: col('amount', 'amount (rm)', 'jumlah', 'jumlah (rm)'), category: col('category', 'kategori'), shop: col('shop', 'merchant', 'kedai'), method: col('paid with', 'bayar guna'), note: col('note', 'nota') };
  if (at.date < 0 || at.amount < 0) throw new Error('The file needs a Date column and an Amount column.');
  if (rows.length > 5000) throw new Error('Import 5000 rows at most.');
  let skipped = 0;
  const records = rows.flatMap((r): CsvRecord[] => {
    const get = (i: number) => (i < 0 ? '' : (r[i] ?? '').trim().replace(/^'(?=[=+\-@])/, ''));
    const date = get(at.date), sen = toSen(get(at.amount));
    const real = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && new Date(`${date}T00:00:00Z`).toISOString().startsWith(date);
    if (!real || !sen || sen <= 0) { skipped++; return []; }
    return [{ type: ['income', 'pendapatan'].includes(get(at.type).toLowerCase()) ? 'income' : 'expense', date, amount: toDb(sen), category: get(at.category), shop: get(at.shop).slice(0, 120), method: get(at.method), note: get(at.note).slice(0, 500) }];
  });
  return { records, skipped };
}
