import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { readCsvRecords, reportHtml } from '../../../packages/core/src';
import { defaultName, sameName, translate } from '../src/lib/translate';

const root = join(__dirname, '../../..');
const files = ['apps/mobile/src', 'packages/core/src'].flatMap((dir) =>
  (readdirSync(join(root, dir), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f)));

/** Words that are the same in both languages, brands, and examples of what a person might type. */
const SAME = new Set(['Kira', 'English', 'Bahasa Melayu', 'PDF & Excel', 'Google Drive & Calendar', 'Import', 'Import CSV', 'Menu', 'Emoji', 'Bank', 'OK', 'Lavender', 'Matcha', 'DELETE', 'RM {}',
  'CIMB', 'Bank Rakyat', 'Maybank', 'BSN', 'TnG eWallet', 'Netflix', 'Myvi ABC 1234', 'Watsons, 99 Speedmart…', 'Micellar Water 400ml', '{} · RM {}', 'RM •••', 'RM •••••', 'April', 'September', 'November']);
/** Only used to find a category in the database. */
const LOOKUPS = new Set(['Petrol', 'Toll']);
/** Pieces of a sentence: the whole sentence is checked in the test below. */
const PIECES = new Set(['{} {}% vs last', '{} more {} until it grows. Missing a day never makes it shrink.', '{}% {} than {}.', '{} {} than {}', '{} planned{}. Leave empty for no limit.', ', {} not assigned', ', there and back', ' lowest',
  '1 item', '{} items', 'Mascot {}', '{} today', '{} tomorrow', '{} is due', 'Road tax ends', 'Insurance ends', 'Service is due', 'Planned']);
/** Never shown: names in code, developer errors, drawing instructions, file formats, names stored in the database. */
const CODE = /^(\w+_\w*|[a-z]+[A-Z]\w*|AbortError|Auth\w+Error|YOUR-PROJECT|No identity token|\w+Provider is missing|Invalid amount from database: .*|xMidYMid slice|(translate|rotate)\(.*|M\d.*)$/;
const SKIP = /(lib[\\/]translate|core[\\/]src[\\/](ics|kira|money))\.ts$/;

function shownTexts(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(join(root, file), 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) found.push(node.text);
    else if (ts.isTemplateExpression(node)) found.push(node.head.text + node.templateSpans.map((s) => `{}${s.literal.text}`).join(''));
    else if (ts.isJsxElement(node) && node.children.some((c) => ts.isJsxText(c) && c.text.trim())) found.push(node.children.map((c) => (ts.isJsxText(c) ? c.text : '{}')).join('').replace(/\s*\n\s*/g, ' ').trim());
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found.filter((t) => /[A-Za-z]{2}/.test(t) && /[A-Z]|\s/.test(t) && !/^(#|@|\/|https?:|<)/.test(t) && !CODE.test(t));
}

describe('languages', () => {
  it('has Malay for every text in the code', () => {
    const missing = files.filter((f) => !SKIP.test(f)).flatMap((f) => shownTexts(f).filter((t) => {
      if (SAME.has(t) || PIECES.has(t) || LOOKUPS.has(t) || (f.endsWith('csv-import.ts') && t === t.toLowerCase())) return false;
      const sample = t.replaceAll('{}', '77');
      return translate(sample, 'ms') === sample;
    }).map((t) => `${f}: ${t}`));
    expect(missing).toEqual([]);
  });

  it('has Malay for the sentences built from pieces', () => {
    const malay: Record<string, string> = {
      '▲ 12% vs last': '▲ 12% banding lepas',
      '3 more hearts until it grows. Missing a day never makes it shrink.': '3 lagi ❤️ untuk ia membesar. Terlepas sehari tak akan kecilkan ia.',
      '12% less than the month before.': '12% kurang daripada bulan sebelumnya.',
      'RM 1,200.00 more than the same days last month': 'RM 1,200.00 lebih daripada hari yang sama bulan lepas',
      'RM 5.00 planned, RM 2.00 more than the total. Leave empty for no limit.': 'RM 5.00 dirancang, RM 2.00 lebih daripada jumlah sebulan. Kosongkan jika tiada had.',
      'Petrol RM 5.57, toll RM 5.00, there and back': 'Minyak RM 5.57, tol RM 5.00, pergi balik',
      'RM 9.90 lowest': 'RM 9.90 paling murah',
      '2 items, RM 9.90': '2 barang, RM 9.90',
      'RM 99.00 is due tomorrow': 'RM 99.00 perlu dibayar esok',
      'Road tax ends in 7 days': 'Cukai jalan tamat dalam 7 hari',
      'Insurance ends today': 'Insurans tamat hari ini',
      'Service is due in 7 days': 'Servis perlu dibuat dalam 7 hari',
      'Planned tomorrow': 'Dirancang esok',
      '25 Dec 2026': '25 Dis 2026',
    };
    for (const [en, ms] of Object.entries(malay)) expect(translate(en, 'ms')).toBe(ms);
    for (const m of ['bear', 'piggy', 'cat', 'bunny']) expect(translate(`Mascot ${m}`, 'ms')).toMatch(/^Maskot /);
  });

  it('has Malay for every message from the database', () => {
    const dir = join(root, 'supabase/migrations');
    const messages = new Set(readdirSync(dir).flatMap((f) => [...readFileSync(join(dir, f), 'utf8').matchAll(/raise exception '((?:[^']|'')*)'/g)].map((m) => m[1]!.replaceAll("''", "'"))));
    expect(messages.size).toBeGreaterThan(10);
    expect([...messages].filter((m) => translate(m, 'ms') === m)).toEqual([]);
  });

  it('puts typed names in unchanged', () => {
    expect(translate('Remove {}', 'ms', ['Home'])).toBe('Buang Home');
    expect(translate('Remove {}', 'en', ['Home'])).toBe('Remove Home');
    expect(translate('{}, lowest {}', 'ms', ['Milk {}', 'RM 1.00'])).toBe('Milk {}, paling murah RM 1.00');
  });

  it('names the categories and payment methods of a new account in one language', () => {
    const sql = readFileSync(join(root, 'supabase/migrations/20261225000600_functions.sql'), 'utf8');
    const names = [...sql.matchAll(/\(new\.id, '((?:[^']|'')+)', '/g)].map((m) => m[1]!.replaceAll("''", "'"));
    expect(names).toHaveLength(17);
    const brands = ["Touch 'n Go eWallet", 'DuitNow QR'];
    for (const name of names.filter((n) => !brands.includes(n))) expect(defaultName(name, 'ms'), name).not.toBe(defaultName(name, 'en'));
    expect(defaultName('Makanan & Minuman', 'en')).toBe('Food & Drinks');
    expect(defaultName('Others', 'ms')).toBe('Lain-lain');
    expect(defaultName('Kucing', 'en')).toBe('Kucing');
    expect(sameName('Tunai', 'cash')).toBe(true);
    expect(sameName('Kucing', 'Cash')).toBe(false);
  });

  it('reads a Malay export back and writes a Malay report', () => {
    const { records } = readCsvRecords('Tarikh,Jenis,Jumlah (RM),Kategori,Kedai,Bayar guna,Nota\n2026-12-02,Pendapatan,100,,Gaji,Tunai,x\n2026-12-03,Belanja,5,Minyak,Petronas,Tunai,');
    expect(records).toMatchObject([{ type: 'income', shop: 'Gaji', method: 'Tunai', note: 'x' }, { type: 'expense', category: 'Minyak', shop: 'Petronas' }]);
    const html = reportHtml('Ringkasan', [{ date: '2026-12-01', type: 'expense', sen: 100, category: '', shop: '', note: '' }], (t) => translate(t, 'ms'));
    expect(html.replace(/<style>.*<\/style>/, '')).not.toMatch(/Income|Expenses|Left|Date|Category|Details|Amount|No category/);
  });
});
