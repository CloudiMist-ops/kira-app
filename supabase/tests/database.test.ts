import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { readKira } from '../../packages/core/src';
import { beforeAll, describe, expect, it } from 'vitest';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const C = '00000000-0000-4000-8000-00000000000c';
let db: PGlite;

/** Runs SQL exactly as the phone app would: as the "authenticated" role with that person's id. */
async function as(user: string | null, sql: string, params: unknown[] = []): Promise<any[]> {
  await db.exec(`select set_config('request.jwt.claim.sub', '${user ?? ''}', false); set role ${user ? 'authenticated' : 'anon'};`);
  try { return (await db.query(sql, params)).rows as any[]; } finally { await db.exec('reset role'); }
}
const admin = async (sql: string) => (await db.query(sql)).rows as any[];
const cat = async (u: string, name = 'Petrol') => (await admin(`select id from categories where user_id='${u}' and name='${name}'`))[0].id as string;
const add = async (u: string, amount: string, extra: { vis?: string; type?: string; date?: string } = {}) =>
  (await as(u, `insert into transactions (user_id, type, amount, occurred_on, visibility, category_id) values ($1,$2,$3,$4,$5,$6) returning id`,
    [u, extra.type ?? 'expense', amount, extra.date ?? '2026-12-10', extra.vis ?? 'private', await cat(u)]))[0].id as string;

/** X asks by email, Y accepts. */
const incoming = async (u: string) => (await as(u, 'select my_partner_requests() r'))[0].r.incoming as { id: string; name: string; email: string }[];
const connect = async (from: string, to: string) => {
  const email = (await admin(`select email from auth.users where id='${to}'`))[0].email;
  await as(from, 'select send_partner_request($1)', [email]);
  await as(to, 'select answer_partner_request($1, true)', [(await incoming(to))[0]!.id]);
};

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync('supabase/tests/supabase-stub.sql', 'utf8'));
  for (const f of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  for (const [id, n] of [[A, 'a'], [B, 'b'], [C, 'c']]) await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${id}', '${n}@test.dev', '{"display_name":"${n.toUpperCase()}"}')`);
});

describe('structure', () => {
  it('has RLS on every public table and no float columns', async () => {
    expect(await admin(`select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity`)).toEqual([]);
    expect(await admin(`select table_name, column_name from information_schema.columns where table_schema='public' and data_type in ('real','double precision')`)).toEqual([]);
  });
  it('gives anonymous callers nothing', async () => {
    expect(await admin(`select table_name from information_schema.role_table_grants where grantee='anon' and table_schema='public'`)).toEqual([]);
    expect(await admin(`select proname from pg_proc where pronamespace in ('public'::regnamespace,'private'::regnamespace) and has_function_privilege('anon', oid, 'execute')`)).toEqual([]);
    await expect(as(null, 'select * from transactions')).rejects.toThrow(/permission denied/);
  });
  it('sets up a new account with defaults', async () => {
    expect((await as(A, 'select name from categories order by sort_order')).length).toBe(10);
    expect((await as(A, 'select name from payment_methods')).length).toBe(7);
    expect((await as(A, 'select display_name, currency from profiles'))[0]).toEqual({ display_name: 'A', currency: 'MYR' });
  });
});

describe('isolation between strangers', () => {
  it('hides every table of A from C', async () => {
    await add(A, '10.00'); await add(A, '11.00', { vis: 'shared' });
    const tables = await admin(`select table_name t from information_schema.columns where table_schema='public' and column_name='user_id'`);
    expect(tables.length).toBeGreaterThan(20);
    for (const { t } of tables) expect(await as(C, `select 1 from ${t} where user_id = $1`, [A]), t).toEqual([]);
    expect(await as(C, 'select 1 from profiles where id = $1', [A])).toEqual([]);
  });
  it('stops C from writing as A, moving rows to A, or changing rows of A', async () => {
    await expect(as(C, `insert into transactions (user_id,type,amount,occurred_on) values ($1,'expense',1,'2026-12-01')`, [A])).rejects.toThrow(/row-level security/);
    const own = await add(C, '1.00');
    await expect(as(C, 'update transactions set user_id=$1, category_id=null where id=$2', [A, own])).rejects.toThrow(/row-level security/);
    expect(await as(C, 'update transactions set amount=999 where user_id=$1 returning id', [A])).toEqual([]);
    expect(await as(C, 'delete from transactions where user_id=$1 returning id', [A])).toEqual([]);
  });
  it('stops C from linking to a category of A', async () => {
    await expect(as(C, `insert into transactions (user_id,type,amount,occurred_on,category_id) values ($1,'expense',1,'2026-12-01',$2)`, [C, await cat(A)])).rejects.toThrow(/foreign key/);
  });
  it('keeps server-written tables and secrets out of reach', async () => {
    await expect(as(A, `insert into love_checkins (user_id, checkin_date) values ($1,'2026-01-01')`, [A])).rejects.toThrow(/permission denied/);
    await expect(as(A, 'update love_streaks set current_streak=999')).rejects.toThrow(/permission denied/);
    await expect(as(A, 'delete from audit_logs')).rejects.toThrow(/permission denied/);
    await expect(as(A, 'select * from private.google_drive_tokens')).rejects.toThrow(/permission denied/);
    await expect(as(A, 'select * from partner_requests')).rejects.toThrow(/permission denied/);
    await expect(as(A, `insert into household_members (household_id,user_id,role) values (gen_random_uuid(),$1,'owner')`, [A])).rejects.toThrow(/permission denied/);
  });
});

describe('money rules', () => {
  it('rejects zero, negative and non-MYR', async () => {
    await expect(add(A, '0')).rejects.toThrow(/check constraint/);
    await expect(add(A, '-5')).rejects.toThrow(/check constraint/);
    await expect(as(A, `insert into transactions (user_id,type,amount,occurred_on,currency) values ($1,'expense',1,'2026-12-01','USD')`, [A])).rejects.toThrow(/check constraint/);
  });
  it('adds up a month exactly and ignores deleted rows and other months', async () => {
    for (let i = 0; i < 10; i++) await add(C, '0.10', { date: '2026-03-31' });
    const gone = await add(C, '500.00', { date: '2026-03-01' });
    await as(C, 'update transactions set deleted_at=now() where id=$1', [gone]);
    await add(C, '9.99', { date: '2026-04-01' });
    await add(C, '3000.00', { date: '2026-03-25', type: 'income' });
    await as(C, `select save_budget('2026-03-15', 1500, $1)`, [JSON.stringify([{ category_id: await cat(C), amount: '300.00' }])]);
    const [{ month_summary: s }] = await as(C, `select month_summary('2026-03-20')`);
    expect(s).toEqual({ income: '3000.00', expense: '1.00', budget: '1500.00', categories: [{ category_id: await cat(C), spent: '1.00' }] });
  });
  it('replaces category limits when a budget is saved again', async () => {
    await as(C, `select save_budget('2026-03-01', 1200, $1)`, [JSON.stringify([{ category_id: await cat(C, 'Toll'), amount: 100 }])]);
    expect(await as(C, `select b.total_amount::text t, c.category_id, c.amount::text a from budgets b join budget_categories c on c.budget_id=b.id where month='2026-03-01'`)).toEqual([{ t: '1200.00', category_id: await cat(C, 'Toll'), a: '100.00' }]);
  });
  it('reuses a merchant whatever the capitals or spaces', async () => {
    const [a] = await as(A, `select ensure_merchant('99 Speedmart') id`); const [b] = await as(A, `select ensure_merchant('  99  SPEEDMART ') id`);
    expect(b.id).toBe(a.id);
    expect((await as(A, `select ensure_merchant('  ') id`))[0].id).toBeNull();
  });
  it('pages through history without gaps or repeats, and searches', async () => {
    const seen: string[] = []; let last: any = null;
    for (;;) {
      const page = await as(C, `select id, occurred_on::text d, created_at::text c from transaction_history(p_month => '2026-03-01', p_limit => 4, p_before_date => $1, p_before_created => $2, p_before_id => $3)`, [last?.d ?? null, last?.c ?? null, last?.id ?? null]);
      if (!page.length) break;
      seen.push(...page.map((r) => r.id)); last = page.at(-1);
    }
    expect(seen.length).toBe(11); expect(new Set(seen).size).toBe(11);
    const [m] = await as(C, `select ensure_merchant('Watsons 100%') id`);
    await as(C, `insert into transactions (user_id,type,amount,occurred_on,merchant_id) values ($1,'expense',24.9,'2026-05-01',$2)`, [C, m.id]);
    expect((await as(C, `select merchant_name, amount, mine from transaction_history(p_search => '0% ')`))).toEqual([{ merchant_name: 'Watsons 100%', amount: '24.90', mine: true }]);
    expect(await as(C, `select 1 from transaction_history(p_partner => true)`)).toEqual([]);
  });
  it('puts the record added last on top of its day', async () => {
    await add(C, '1.11', { date: '2026-06-01' }); const last = await add(C, '2.22', { date: '2026-06-01' });
    expect((await as(C, `select id from transaction_history(p_month => '2026-06-01', p_limit => 1)`))[0].id).toBe(last);
  });
  it('records what changed', async () => {
    const id = await add(A, '20.00');
    await as(A, 'update transactions set amount=25 where id=$1', [id]);
    expect((await as(A, `select changes from audit_logs where entity_id=$1 and action='update'`, [id]))[0].changes).toEqual({ amount: [20, 25] });
  });
});

describe('daily love', () => {
  const day = async (n: number) => (await admin(`select ((now() at time zone 'Asia/Kuala_Lumpur')::date - ${n})::text d`))[0].d as string;
  const tap = async (n: number) => (await as(A, `select love_checkin($1, 'widget') r`, [await day(n)]))[0].r;
  it('counts one heart per day', async () => {
    expect(await tap(0)).toMatchObject({ new: true, current_streak: 1, total_hearts: 1 });
    expect(await tap(0)).toMatchObject({ new: false, current_streak: 1, total_hearts: 1 });
  });
  it('joins streaks when offline taps arrive late and out of order', async () => {
    expect(await tap(2)).toMatchObject({ current_streak: 1, total_hearts: 2 });
    expect(await tap(1)).toMatchObject({ current_streak: 3, longest_streak: 3, total_hearts: 3 });
    expect(await tap(5)).toMatchObject({ current_streak: 3, total_hearts: 4 });
  });
  it('refuses the future and the distant past', async () => {
    await expect(tap(-1)).rejects.toThrow(/no longer/);
    await expect(tap(8)).rejects.toThrow(/no longer/);
  });
  it('unlocks the first heart once', async () => expect(await as(A, 'select reward_key from love_rewards')).toEqual([{ reward_key: 'first_heart' }]));
});

describe('sharing between two people', () => {
  it('connects only after the invited person accepts', async () => {
    await as(A, `select send_partner_request('B@TEST.dev')`);
    const [request] = await incoming(B);
    expect(request).toMatchObject({ name: 'A', email: 'a@test.dev' });
    expect(await incoming(C)).toEqual([]);
    await expect(as(C, 'select answer_partner_request($1, true)', [request!.id])).rejects.toThrow(/no longer available/);
    await expect(as(A, 'select answer_partner_request($1, true)', [request!.id])).rejects.toThrow(/no longer available/);
    expect(await as(B, 'select 1 from transactions where user_id=$1', [A])).toEqual([]);
    await as(B, 'select answer_partner_request($1, true)', [request!.id]);
    await expect(as(A, `select send_partner_request('c@test.dev')`)).rejects.toThrow(/already connected/);
  });
  it('shows B only what A shared, read-only', async () => {
    expect((await as(B, 'select amount::text a from transactions where user_id=$1', [A])).map((r) => r.a)).toEqual(['11.00']);
    expect((await as(B, 'select name from categories where user_id=$1', [A])).map((r) => r.name)).toEqual(['Petrol']);
    expect(await as(B, 'update transactions set amount=1 where user_id=$1 returning id', [A])).toEqual([]);
    expect(await as(B, 'select 1 from audit_logs where user_id=$1', [A])).toEqual([]);
    expect((await as(B, 'select total_hearts from love_streaks where user_id=$1', [A]))[0].total_hearts).toBe(4);
    expect((await as(B, `select month_summary('2026-12-01') s`))[0].s.expense).toBe('0');
  });
  it('hides a shared record once deleted', async () => {
    const id = await add(A, '77.00', { vis: 'shared' });
    expect((await as(B, 'select 1 from transactions where id=$1', [id])).length).toBe(1);
    await as(A, 'update transactions set deleted_at=now() where id=$1', [id]);
    expect(await as(B, 'select 1 from transactions where id=$1', [id])).toEqual([]);
  });
  it('makes everything private again after leaving, also for the next partner', async () => {
    await as(B, 'select leave_household()');
    expect(await as(B, 'select 1 from transactions where user_id=$1', [A])).toEqual([]);
    await connect(A, C);
    expect(await as(C, 'select 1 from transactions where user_id=$1', [A])).toEqual([]);
    await as(C, 'select leave_household()');
  });
  it('refuses declined, cancelled, replaced and expired requests', async () => {
    const send = () => as(A, `select send_partner_request('b@test.dev')`);
    const refuse = async (id: string) => expect(as(B, 'select answer_partner_request($1, true)', [id])).rejects.toThrow(/no longer available/);
    await send(); let id = (await incoming(B))[0]!.id;
    await as(B, 'select answer_partner_request($1, false)', [id]); await refuse(id);
    expect((await as(A, 'select my_partner_requests() r'))[0].r.outgoing.status).toBe('declined');
    await send(); id = (await incoming(B))[0]!.id;
    await as(C, 'select cancel_partner_request($1)', [id]); // not theirs
    expect((await incoming(B)).length).toBe(1);
    await as(A, 'select cancel_partner_request($1)', [id]); await refuse(id);
    await send(); id = (await incoming(B))[0]!.id; await send(); await refuse(id);
    expect((await incoming(B)).length).toBe(1);
    id = (await incoming(B))[0]!.id;
    await admin(`update partner_requests set expires_at = now() - interval '1 minute'`);
    expect(await incoming(B)).toEqual([]); await refuse(id);
  });
  it('invites by username without saying whether it exists', async () => {
    expect((await as(C, `select set_username('@Cici.k') n`))[0].n).toBe('cici.k');
    await expect(as(B, `select set_username('CICI.K')`)).rejects.toThrow(/taken/);
    await expect(as(B, `select set_username('a b')`)).rejects.toThrow(/3 to 20/);
    await as(A, `select send_partner_request('nobody_here')`);
    expect((await as(A, 'select my_partner_requests() r'))[0].r.outgoing).toMatchObject({ to: 'nobody_here', status: 'pending' });
    await as(A, `select send_partner_request('@cici.k')`);
    expect((await incoming(C))[0]!.name).toBe('A');
    await expect(as(C, `select send_partner_request('cici.k')`)).rejects.toThrow(/yourself/);
    await expect(as(A, `select send_partner_request('a@test.dev')`)).rejects.toThrow(/yourself/);
  });
  it('ignores an unconfirmed email, blocks direct table access and limits sending', async () => {
    await as(A, `select send_partner_request('b@test.dev')`);
    await admin(`update auth.users set email_confirmed_at = null where id = '${B}'`);
    expect(await incoming(B)).toEqual([]);
    await admin(`update auth.users set email_confirmed_at = now() where id = '${B}'`);
    await expect(as(A, 'select * from partner_requests')).rejects.toThrow(/permission denied/);
    await expect(async () => { for (let i = 0; i < 11; i++) await as(A, `select send_partner_request('x${i}@test.dev')`); }).rejects.toThrow(/Too many/);
    await admin('delete from partner_requests');
  });
});

describe('features from Kira', () => {
  const D = '00000000-0000-4000-8000-0000000000e1';
  const save = (id: string, amount: string, date: string, shop: string, items: unknown) =>
    as(D, 'select save_transaction($1,$2,$3)', [id, JSON.stringify({ type: 'expense', amount, occurred_on: date, merchant: shop }), items === null ? null : JSON.stringify(items)]);
  const ids = [1, 2, 3].map((n) => `00000000-0000-4000-9000-00000000000${n}`);
  beforeAll(async () => { await db.exec(`insert into auth.users (id, email) values ('${D}', 'cards-d@test.dev')`); });

  it('saves items, compares unit prices and drops them when the record is edited or deleted', async () => {
    await save(ids[0]!, '49.80', '2026-10-01', 'Watsons', [{ name: 'Micellar  Water', quantity: 2, price: '49.80' }]);
    await save(ids[0]!, '49.80', '2026-10-01', 'Watsons', [{ name: 'Micellar Water', quantity: 2, price: '49.80' }]); // a retry
    await save(ids[1]!, '19.90', '2026-11-01', 'TikTok Shop', [{ name: 'micellar water', quantity: 1, price: '19.90' }]);
    expect((await as(D, 'select times, average, lowest, lowest_at, latest_at from price_list()'))).toEqual([{ times: 2, average: '22.40', lowest: '19.90', lowest_at: 'TikTok Shop', latest_at: 'TikTok Shop' }]);
    await save(ids[1]!, '21.90', '2026-11-01', 'TikTok Shop', null);
    expect((await as(D, 'select lowest from price_list()'))[0].lowest).toBe('19.90');
    await as(D, 'update transactions set deleted_at=now() where id=$1', [ids[1]]);
    expect((await as(D, `select lowest from price_list('WATSONS')`))[0].lowest).toBe('24.90');
    expect(await as(C, 'select * from price_list()')).toEqual([]);
  });
  it('remembers merged products', async () => {
    await save(ids[2]!, '26.50', '2026-12-01', 'Guardian', [{ name: 'MCLR WTR 400', quantity: 1, price: '26.50' }]);
    const p = await as(D, 'select product_id id, name from price_list() order by name');
    await as(D, 'select merge_products($1,$2)', [p[0].id, p[1].id]);
    await save(ids[2]!, '26.50', '2026-12-01', 'Guardian', [{ name: 'mclr wtr 400', quantity: 1, price: '26.50' }]);
    expect((await as(D, 'select name, times from price_list()'))).toEqual([{ name: 'Micellar  Water'.replace('  ', ' '), times: 2 }]);
    await expect(as(C, 'select merge_products($1,$2)', [p[1].id, p[0].id])).rejects.toThrow(/two different/);
  });
  it('cannot overwrite the record of another person', async () => {
    await expect(as(C, 'select save_transaction($1,$2,$3)', [ids[0], JSON.stringify({ type: 'expense', amount: '1', occurred_on: '2026-01-01' }), '[]'])).rejects.toThrow();
    expect((await admin(`select amount::text a, user_id from transactions where id='${ids[0]}'`))[0]).toEqual({ a: '49.80', user_id: D });
  });
  it('records recurring payments once, and returns to the 31st', async () => {
    await as(D, `insert into recurring_transactions (user_id,name,amount,next_due,anchor_day) values ($1,'Sewa',500,(date_trunc('month', now()) - interval '2 months')::date,1)`, [D]);
    expect((await as(D, 'select post_recurring() n'))[0].n).toBe(3);
    expect((await as(D, 'select post_recurring() n'))[0].n).toBe(0);
    expect((await admin(`select private.next_due('2027-01-31','monthly',31::smallint)::text a, private.next_due('2027-02-28','monthly',31::smallint)::text b, private.next_due('2027-02-28','yearly',null)::text c`))[0]).toEqual({ a: '2027-02-28', b: '2027-03-31', c: '2028-02-28' });
  });
  it('compares months and fills empty ones', async () => {
    await as(C, 'update transactions set deleted_at=now()');
    await add(C, '100', { date: '2026-01-10' }); await add(C, '40', { date: '2026-03-31' }); await add(C, '50', { date: '2026-04-05' });
    const [{ r }] = await as(C, `select month_analysis('2026-04-01') r`);
    expect(r).toMatchObject({ spent: '50.00', before: '40.00', days: 30 }); expect(r.categories[0]).toMatchObject({ spent: '50.00', before: '40.00' });
    expect((await as(C, `select spent from monthly_spending('2026-04-01', 7)`)).map((x) => x.spent)).toEqual(['50.00', '40.00', '0', '100.00']);
    expect(await as(C, `select spent, day::text from month_days('2026-03-01')`)).toEqual([{ spent: '40.00', day: '2026-03-31' }]);
  });
  it('spots a receipt that was already saved, and limits scans per day', async () => {
    const start = async (sha: string) => (await as(D, 'select start_scan($1,$2,$3,$4) r', [sha.repeat(64), 'image/jpeg', 1000, 'r.jpg']))[0].r;
    const one = await start('a'); expect(one.already_saved_on).toBeNull();
    await as(D, 'select finish_scan($1,$2,$3)', [one.job_id, 'm', '{"total":1}']);
    await as(D, 'select save_transaction($1,$2,$3)', ['00000000-0000-4000-9000-000000000009', JSON.stringify({ type: 'expense', amount: '1', occurred_on: '2026-12-02', receipt_id: one.receipt_id }), '[]']);
    expect(await start('a')).toMatchObject({ receipt_id: one.receipt_id, already_saved_on: '2026-12-02' });
    await expect(as(C, 'select save_transaction($1,$2,$3)', ['00000000-0000-4000-9000-000000000008', JSON.stringify({ type: 'expense', amount: '1', occurred_on: '2026-12-02', receipt_id: one.receipt_id }), '[]'])).rejects.toThrow(/foreign key/);
    for (let i = 0; i < 38; i++) await start('b');
    await expect(start('c')).rejects.toThrow(/40 receipts/);
  });
  it('imports a Kira backup once', async () => {
    const day = (await admin(`select ((now() at time zone 'Asia/Kuala_Lumpur')::date - 1)::text d`))[0].d;
    const file = readKira(JSON.stringify({ categories: [{ name: 'Hadiah', icon: '🎁' }, { name: 'Bil' }], limit: 150000, budgets: { Bil: 20000 }, routes: [{ name: 'Office', km: 20, per100: 7, petrolSen: 199, tollSen: 250, roundTrip: true, days: 22 }],
      entries: [{ id: 'k1', type: 'expense', category: 'Hadiah', sen: 3000, date: '2026-09-01', note: 'x', merchant: 'Sephora', payment: "Touch 'n Go eWallet", items: [{ name: 'Lip Tint', quantity: 2, sen: 3000 }] }, { id: 'k2', type: 'income', category: 'Income', sen: 320000, date: '2026-09-25', note: 'Gaji' }],
      goals: [{ name: 'Cuti', target: 100000, saved: 30000, history: [{ date: '2026-08-01', sen: 30000 }] }], recurring: [{ name: 'Netflix', sen: 5490, type: 'expense', category: 'Bil', day: 31, next: '2027-01-31' }], loves: { [day]: 'sayang', '2026-08-01': '' } }));
    const run = async () => (await as(D, 'select import_kira($1) r', [JSON.stringify(file)]))[0].r;
    expect(await run()).toEqual({ entries: 2, known: 0, goals: 1, recurring: 1, hearts: 2 });
    expect(await run()).toEqual({ entries: 0, known: 2, goals: 0, recurring: 0, hearts: 0 });
    expect(await as(D, `select c.name c, p.name p, t.source from transactions t join categories c on c.id=t.category_id join payment_methods p on p.id=t.payment_method_id where amount=30`)).toEqual([{ c: 'Hadiah', p: "Touch 'n Go eWallet", source: 'import' }]);
    expect((await as(D, `select lowest from price_list('sephora')`))[0].lowest).toBe('15.00');
    expect((await as(D, 'select total_hearts, current_streak from love_streaks'))[0]).toEqual({ total_hearts: 2, current_streak: 1 });
    expect((await as(D, 'select amount::text a from budget_categories'))).toEqual([{ a: '200.00' }]);
  });
});

describe('cards', () => {
  const card = async (u: string, name: string, balance: number) => (await as(u, `select save_card(null, $1, 'ewallet', '#112233', $2) id`, [name, balance]))[0].id as string;
  const board = async (u: string) => (await as(u, `select dashboard('2000-01-01','2100-01-01','1999-01-01') d`))[0].d;
  const D = '00000000-0000-4000-8000-0000000000e2';
  beforeAll(async () => { await db.exec(`insert into auth.users (id, email) values ('${D}', 'cards-e2@test.dev')`); });
  it('keeps the balance in step with records and stays private', async () => {
    const id = await card(A, 'CIMB test', 500);
    await as(A, `insert into transactions (user_id,type,amount,occurred_on,payment_method_id,visibility) values ($1,'expense',20.50,'2020-01-02',$2,'shared')`, [A, id]);
    const mine = (await board(A)).cards.find((c: any) => c.id === id);
    expect([mine.balance, mine.out]).toEqual(['479.50', '20.50']);
    await as(A, `select save_card($1, 'CIMB test', 'ewallet', '#112233', 100)`, [id]);
    expect((await board(A)).cards.find((c: any) => c.id === id).balance).toBe('100.00');
    expect(await as(B, 'select * from cards where user_id=$1', [A])).toEqual([]);
    expect((await board(D)).cards).toEqual([]);
    await expect(as(D, `select save_card($1, 'x', 'cash', '#112233', 1)`, [id])).rejects.toThrow(/Card not found/);
    expect(JSON.stringify((await as(A, 'select export_my_data() d'))[0].d.cards)).toContain(id);
  });
  it('reuses a payment method with the same name', async () => {
    const id = await card(D, 'Cash', 10);
    expect((await as(D, `select id from payment_methods where lower(name)='cash'`)).map((r) => r.id)).toEqual([id]);
  });
});

describe('commitments and planner', () => {
  const D = '00000000-0000-4000-8000-0000000000f1', E = '00000000-0000-4000-8000-0000000000f2';
  beforeAll(async () => { for (const [u, e] of [[D, 'f1'], [E, 'f2']]) await db.exec(`insert into auth.users (id, email) values ('${u}', '${e}@test.dev')`); });
  it('records one expense when ticked and takes it back when unticked', async () => {
    const id = (await as(D, `insert into commitments (user_id, kind, name, amount, due_day, total_owed) values ($1,'debt','Car',500,7,5000) returning id`, [D]))[0].id;
    const tick = (on: boolean) => as(D, `select set_commitment_paid($1, '2026-12-01', $2)`, [id, on]);
    const state = async () => (await as(D, `select paid, paid_total from commitment_list('2026-12-01')`))[0];
    await tick(true); await tick(true);
    expect(await state()).toEqual({ paid: true, paid_total: '500.00' });
    expect((await as(D, `select count(*)::int n from transactions where deleted_at is null`))[0].n).toBe(1);
    expect((await as(D, `select balance_before('2100-01-01') b`))[0].b).toBe('-500.00');
    await tick(false);
    expect(await state()).toEqual({ paid: false, paid_total: '0' });
    await expect(as(E, `select set_commitment_paid($1, '2026-12-01', true)`, [id])).rejects.toThrow(/Not found/);
  });
  it('lets a partner tick shared items but never see private ones or take them over', async () => {
    await connect(D, E);
    await as(D, `insert into planner_items (user_id, kind, title, visibility) values ($1,'wedding','Venue','shared'), ($1,'task','Secret','private')`, [D]);
    expect((await as(E, 'select title from planner_items')).map((r) => r.title)).toEqual(['Venue']);
    expect((await as(E, 'update planner_items set done=true returning done')).length).toBe(1);
    await expect(as(E, 'update planner_items set user_id=$1', [E])).rejects.toThrow(/permission denied/);
    await expect(as(E, `update planner_items set visibility='private'`)).rejects.toThrow(/row-level security/);
    expect(await as(E, 'delete from planner_items returning id')).toEqual([]);
    await as(E, 'select leave_household()');
    expect((await as(D, `select count(*)::int n from planner_items where visibility='shared'`))[0].n).toBe(0);
    expect(await as(E, 'select title from planner_items')).toEqual([]);
  });
});

describe('drive tokens and history filters', () => {
  const G = '00000000-0000-4000-8000-0000000000a7', H = '00000000-0000-4000-8000-0000000000a8';
  beforeAll(async () => { for (const [u, e] of [[G, 'g7'], [H, 'h8']]) await db.exec(`insert into auth.users (id, email) values ('${u}', '${e}@test.dev')`); });
  it('keeps the token functions away from signed-in people', async () => {
    for (const call of [`drive_token('${G}')`, `drive_save('${G}','x','eA==')`, `drive_forget('${G}')`]) await expect(as(G, `select ${call}`)).rejects.toThrow(/permission denied/);
    const state = (await as(G, 'select drive_begin() s'))[0].s;
    await expect(as(H, 'select drive_claim($1)', [state])).rejects.toThrow(/expired/);
    await as(G, 'select drive_claim($1)', [state]);
    await expect(as(G, 'select drive_claim($1)', [state])).rejects.toThrow(/expired/);
    await db.exec(`set role service_role; select drive_save('${G}','g@gmail.com','aGVsbG8='); reset role;`);
    expect((await admin(`select drive_token('${G}') t`))[0].t).toBe('aGVsbG8=');
    expect(await as(H, 'select * from google_drive_connections')).toEqual([]);
  });
  it('attaches one receipt to a record and filters by year', async () => {
    const id = await add(G, '5.00', { date: '2025-03-01' });
    await expect(as(H, `select receipt_for($1, $2, 'image/jpeg', 10, 'a.jpg')`, [id, 'a'.repeat(64)])).rejects.toThrow(/Not found/);
    await as(G, `select receipt_for($1, $2, 'image/jpeg', 10, 'a.jpg')`, [id, 'a'.repeat(64)]);
    const receipt = (await admin(`select receipt_id r from transactions where id = '${id}'`))[0].r;
    await expect(as(G, `update receipts set drive_file_id = 'x' where id = '${receipt}'`)).rejects.toThrow(/permission denied/);
    await db.exec(`set role service_role; select drive_store('${G}','${receipt}','file-9','image/jpeg',10); reset role;`);
    expect((await as(G, 'select drive_file_id f from receipts'))[0].f).toBe('file-9');
    for (let i = 0; i < 20; i++) await as(G, 'select ai_use()');
    await expect(as(G, 'select ai_use()')).rejects.toThrow(/20 times/);
    const count = async (year: number) => (await as(G, `select count(*)::int n from transaction_history(p_year => $1)`, [year]))[0].n;
    expect([await count(2025), await count(2024)]).toEqual([1, 0]);
  });
});

describe('export and deletion', () => {
  it('exports only my own data', async () => {
    const [{ export_my_data: d }] = await as(A, 'select export_my_data()');
    expect(d.transactions.length).toBeGreaterThan(2);
    expect(JSON.stringify(d)).not.toContain(C);
  });
  it('deletes the account and every trace of it, and nothing else', async () => {
    await connect(A, B);
    const before = (await admin(`select count(*)::int n from transactions where user_id='${C}'`))[0].n;
    await expect(as(A, `select delete_my_account('yes')`)).rejects.toThrow(/DELETE/);
    await as(A, `select delete_my_account('DELETE')`);
    for (const { t } of await admin(`select table_name t from information_schema.columns where table_schema='public' and column_name='user_id'`))
      expect(await admin(`select 1 from ${t} where user_id='${A}'`), t).toEqual([]);
    expect((await admin(`select count(*)::int n from transactions where user_id='${C}'`))[0].n).toBe(before);
    expect((await as(B, 'select user_id from household_members')).length).toBe(1);
  });
});

