// Two people use the real app against backend.mjs. Usage: node tests/e2e/app.e2e.mjs <exported web folder> <screenshot folder>
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');

const [web, shots] = [process.argv[2], process.argv[3]]; mkdirSync(shots, { recursive: true });
const csp = readFileSync(join(web, '_headers'), 'utf8').match(/Content-Security-Policy: (.*)/)[1]; // the same rule Cloudflare will apply
const types = { '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf', '.json': 'application/json' };
const server = http.createServer((q, r) => { const p = join(web, decodeURIComponent(new URL(q.url, 'http://x').pathname)); const f = extname(p) && existsSync(p) ? p : join(web, 'index.html'); r.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream', 'content-security-policy': csp }); r.end(readFileSync(f)); }).listen(54332);
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const problems = []; let extra = null;
async function person(opts = {}) {
  const page = await (await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, timezoneId: 'Asia/Kuala_Lumpur', ...opts })).newPage();
  page.on('pageerror', (e) => problems.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/status of 400/.test(m.text())) problems.push(m.text()); });
  page.setDefaultTimeout(10_000);
  await page.goto('http://127.0.0.1:54332/'); return page;
}
const lastMonth = new Date(Date.now() - 32 * 86400e3).toISOString().slice(0, 8) + '05';
const kira = { version: 1, categories: [{ name: 'Makanan & Kafe', icon: '🍔' }], limit: 0, budgets: {}, aliases: {}, routes: [], recurring: [], loves: { [lastMonth]: 'hai' }, goals: [{ name: 'Umrah', target: 500000, saved: 10000 }],
  entries: [{ id: 'x1', type: 'expense', category: 'Makanan & Kafe', sen: 1250, date: lastMonth, note: '', merchant: 'Kedai Kira' }, { id: 'x2', type: 'income', category: 'Income', sen: 300000, date: lastMonth, note: 'Gaji' }] };
const button = (p, name) => p.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
const tab = async (p, name) => { await p.getByRole('tab', { name }).click(); await p.waitForTimeout(500); };
const see = (p, text) => p.getByText(text).filter({ visible: true }).first().waitFor();
const shot = async (p, name, full = false) => { await p.waitForTimeout(700); await p.screenshot({ path: join(shots, `${name}.png`), fullPage: full }); };
async function signUp(p, name, email) {
  await button(p, 'Create an account').click();
  await p.getByLabel('Your name').fill(name); await p.getByLabel('Email').fill(email); await p.getByLabel('Password').fill('short');
  await button(p, 'Create account').click(); await see(p, 'Use at least 10 characters');
  await p.getByLabel('Password').fill('Long-enough-pass1'); await button(p, 'Create account').click();
  await see(p, 'Nothing here yet');
}
async function add(p, { amount, category, shop, share, income, items = [] }) {
  await button(p, 'Add').click(); await button(p, income ? 'Add income' : 'Add expense').click();
  await p.getByLabel('Amount (RM)').fill(amount);
  if (category) await p.getByRole('radio', { name: category }).click();
  if (shop) await p.getByRole('textbox', { name: income ? 'From' : 'Shop' }).fill(shop);
  for (const [i, [name, price]] of items.entries()) { await button(p, 'Add item').click(); await p.getByLabel(`Item ${i + 1}`, { exact: true }).fill(name); await p.getByLabel('Price paid for all (RM)').nth(i).fill(price); }
  if (share) await p.getByLabel('Share this record').click();
  await button(p, 'Save').click(); await p.getByLabel('Amount (RM)').waitFor({ state: 'detached' });
}
const row = (p, shop) => p.getByRole('button', { name: new RegExp(`^${shop}, [-+]RM [\\d.,]+, (?!\\d)`) }); // History rows only; Home rows also carry the date
const feature = async (p, group, name) => { await p.getByRole('radio', { name: group, exact: true }).filter({ visible: true }).click(); await button(p, name).click(); };
const step = async (name, fn) => { await fn(); console.log('ok  ', name); };

const a = await person(); const b = await person();
try {
  await see(a, 'Your money, your hearts'); await shot(a, '01-sign-in');
  await step('wrong password gives a plain message', async () => { await a.getByLabel('Email').fill('x@y.my'); await a.getByLabel('Password').fill('nope'); await button(a, 'Sign in').click(); await see(a, 'That email or password is not right.'); });
  await step('two people create accounts', async () => { await signUp(a, 'Aina', 'aina@test.my'); await signUp(b, 'Danial', 'danial@test.my'); });
  await shot(a, '02-home-empty');
  await step('form refuses a missing category and a bad amount', async () => {
    await button(a, 'Add').click(); await button(a, 'Add expense').click(); await a.getByLabel('Amount (RM)').fill('12,50'); await button(a, 'Save').click();
    await see(a, 'Enter an amount like 24.90'); await see(a, 'Choose a category'); await shot(a, '03-add-expense'); await a.goBack();
  });
  await step('income, expenses and budget reach the dashboard', async () => {
    await add(a, { income: true, amount: '3200', shop: 'Salary' });
    await add(a, { amount: '24.90', category: /Make Up/, shop: 'Watsons' });
    await add(a, { amount: '86.35', category: /Food/, shop: '99 Speedmart' });
    await add(a, { amount: '60', category: /Petrol/, shop: 'Petronas' });
    await button(a, "Set a budget").click(); await a.getByLabel('Total for the month (RM)').fill('300'); await a.getByRole("textbox", { name: /Petrol/ }).fill('100'); await shot(a, '04-budget'); await button(a, 'Save budget').click();
    await see(a, 'RM 171.25'); await see(a, 'RM 128.75'); await see(a, 'of RM 300.00 planned'); await see(a, 'RM 3,028.75 saved');
  });
  await step('one heart per day', async () => {
    await a.getByRole('button', { name: "Send today's heart" }).filter({ visible: true }).click(); await see(a, 'Heart sent today'); await see(a, '1 day in a row');
    await a.getByRole('button', { name: "Today's heart is sent" }).filter({ visible: true }).click(); await shot(a, '05-home'); await shot(a, '05-home-full', true);
  });
  await step('search finds by shop', async () => {
    await tab(a, 'History'); await row(a, 'Petronas').waitFor(); await a.getByLabel('Search').fill('watson'); await row(a, 'Petronas').waitFor({ state: 'detached' }); await row(a, 'Watsons').waitFor();
    await a.getByLabel('Search').fill(''); await row(a, 'Petronas').waitFor(); await shot(a, '06-history');
  });
  await step('edit changes the total', async () => { await row(a, 'Petronas').click(); await a.getByLabel('Amount (RM)').fill('50'); await button(a, 'Save').click(); await tab(a, 'Home'); await see(a, 'RM 161.25'); });
  await step('partner is invited by username, then by email, and accepts', async () => {
    await tab(b, 'Settings'); await b.getByRole('button', { name: /^Partner/ }).click(); await b.getByLabel('Username', { exact: true }).fill('danial.k'); await button(b, 'Save username').click(); await see(b, 'Your partner can invite you as @danial.k');
    await tab(a, 'Settings'); await shot(a, '07-settings'); await a.getByRole('button', { name: /^Partner/ }).click();
    await a.getByLabel('Email or username').fill('danial.k'); await button(a, 'Send request').click(); await see(a, 'Waiting for danial.k to accept'); await shot(a, '07-partner-waiting');
    await see(b, 'Aina wants to connect'); await button(b, 'Decline').click(); await see(a, 'danial.k declined your request');
    await a.getByLabel('Email or username').fill('danial@test.my'); await button(a, 'Send request').click(); await see(a, 'Waiting for danial@test.my to accept');
    await see(b, 'Aina wants to connect'); await shot(b, '07-partner-request'); await button(b, 'Accept').click(); await see(b, 'Connected with Aina');
    await see(a, 'Connected with Danial');
  });
  await step('only the shared record reaches the partner', async () => {
    await a.goto('http://127.0.0.1:54332/'); await b.goto('http://127.0.0.1:54332/'); await see(a, 'Recent transactions');
    await a.waitForTimeout(800); await add(a, { amount: '45.50', category: /Entertainment/, shop: 'GSC Cinema', share: true });
    await tab(b, 'History'); await see(b, 'No records found'); await b.getByRole('radio', { name: 'Shared by Aina' }).click(); await see(b, 'GSC Cinema');
    assert.equal(await b.getByText(/Watsons|Salary|Petronas/).filter({ visible: true }).count(), 0);
  });
  await step('delete needs two taps', async () => { await a.getByText('GSC Cinema').filter({ visible: true }).first().click(); await button(a, 'Delete').click(); await button(a, 'Tap again to delete').click(); await see(a, 'RM 138.75'); });
  await step('love page', async () => { await tab(a, 'Love'); await see(a, 'Sent with love'); await shot(a, '08-love'); });
  await step('theme is saved and survives a restart', async () => {
    await tab(a, 'Settings'); await a.getByRole('button', { name: /^Theme/ }).click(); await a.getByRole('radio', { name: 'Lavender' }).click(); await a.getByRole('radio', { name: 'Dark' }).click(); await shot(a, '09-theme');
    await button(a, 'Save theme').click(); await see(a, 'Saved'); await a.goto('http://127.0.0.1:54332/'); await see(a, 'Recent'); await shot(a, '10-home-dark');
  });
  await step('losing the connection keeps the record and sends it later', async () => {
    await a.waitForTimeout(500); await button(a, 'Add').click(); await button(a, 'Add expense').click(); await a.getByLabel('Amount (RM)').fill('5'); await a.getByRole('radio', { name: 'Toll' }).click();
    await a.context().route('**/rest/v1/rpc/save_transaction**', (r) => r.abort()); await button(a, 'Save').click(); await see(a, '1 entry waiting to be sent');
    await a.context().unroute('**/rest/v1/rpc/save_transaction**'); await button(a, 'Send now').click(); await see(a, 'RM 133.75');
  });
  await step('a scanned receipt is checked, corrected and saved with its items', async () => {
    const c = await person(); extra = c; await signUp(c, 'Citra', 'citra@test.my');
    const upload = async () => { await button(c, 'Add').click(); await button(c, 'Scan receipt').click(); const chooser = c.waitForEvent('filechooser'); await button(c, 'Choose a picture').click(); await (await chooser).setFiles(join(shots, '01-sign-in.png')); await see(c, 'Not saved yet'); };
    await upload(); await see(c, /The items add up to RM 42.90 but the total is RM 45.00/); await shot(c, '11-scan-check', true);
    assert.equal(await c.getByLabel('Item 1', { exact: true }).inputValue(), 'Micellar Water 400ml');
    await c.getByLabel('Price paid for all (RM)').nth(1).fill('22.10'); await button(c, 'Save').click(); await see(c, 'Recent'); await see(c, 'RM 45.00');
    await upload(); await see(c, /This same picture was already saved/); await c.goBack();
    await c.goto('http://127.0.0.1:54332/'); await see(c, 'Recent');
    await add(c, { amount: '19.90', category: /Make Up/, shop: 'TikTok Shop', items: [['micellar water 400ml', '19.90']] });
    await tab(c, 'Home'); await feature(c, 'Money', 'Prices'); await see(c, 'RM 19.90'); await see(c, /Lowest at TikTok Shop/); await see(c, 'RM 11.05'); await shot(c, '12-prices');
    await c.getByRole('button', { name: /^Micellar/ }).click(); await see(c, 'RM 22.90'); await c.goBack(); await c.goBack();
    await tab(c, 'Home'); await feature(c, 'Money', 'Savings'); await c.getByLabel('Goal name').fill('Holiday'); await c.getByLabel('Goal amount (RM)').fill('1000'); await button(c, 'Create goal').click();
    await c.getByLabel('Amount for Holiday (RM)').fill('250'); await button(c, 'Put in').click(); await see(c, 'RM 250.00 of RM 1,000.00'); await c.getByLabel('Amount for Holiday (RM)').fill('300'); await button(c, 'Take out').click(); await see(c, 'There is only RM 250.00 in this goal'); await shot(c, '13-savings'); await c.goBack();
    await feature(c, 'Money', 'Regular'); await c.getByLabel('Name', { exact: true }).fill('Netflix'); await c.getByLabel('Amount (RM)').fill('54.90'); await c.getByLabel('Day of the month').fill(String(new Date(Date.now() + 8 * 3600e3).getUTCDate())); await c.getByRole('radio', { name: /Entertainment/ }).click(); await button(c, 'Add payment').click(); await see(c, 'Next on'); await c.goBack();
    await see(c, 'RM 119.80');
    await feature(c, 'Reports', 'Calendar'); await see(c, 'Netflix'); await shot(c, '14-calendar'); await c.goBack();
    await feature(c, 'Reports', 'Analysis'); await see(c, 'Top shops'); await shot(c, '15-analysis', true); await c.goBack();
    await feature(c, 'Reports', 'Forecast'); await see(c, 'RM 1,437.60'); await shot(c, '16-forecast'); await c.goBack();
    await feature(c, 'Home & life', 'Petrol & toll'); await c.getByLabel('Distance one way (km)').fill('20'); await c.getByLabel('Petrol use (litres per 100 km)').fill('7'); await c.getByLabel('Petrol price (RM per litre)').fill('1.99'); await c.getByLabel('Toll one way (RM)').fill('2.50'); await see(c, 'RM 10.57');
    await c.getByLabel('Route name').fill('Office'); await button(c, 'Save route').click(); await button(c, 'Record for today').click(); await see(c, 'Recorded. Record again'); await c.goBack(); await see(c, 'RM 130.37'); await shot(c, '17-home-tools', true);
    await tab(c, 'Love'); await c.getByLabel('A few words for today').fill('Terima kasih'); await button(c, 'Keep it').click(); await c.getByText('Terima kasih').first().waitFor();
    await tab(c, 'Settings'); await c.getByRole('button', { name: /^Import/ }).click();
    const file = join(tmpdir(), 'kira.json'); writeFileSync(file, JSON.stringify(kira));
    for (const expected of ['Added 2 records, 1 goals, 0 regular payments and 1 hearts.', 'Added 0 records']) { const chooser = c.waitForEvent('filechooser'); await c.getByRole('button', { name: /Choose (another )?file/ }).click(); await (await chooser).setFiles(file); await button(c, 'Import').click(); await see(c, expected); }
    await c.goto('http://127.0.0.1:54332/'); await tab(c, 'History'); await button(c, 'Previous month').click(); await see(c, 'Kedai Kira'); await c.close();
  });
  await step('cards: add, wallpaper, balance follows records, export', async () => {
    const d = await person(); extra = d; await signUp(d, 'Hana', 'hana@test.my');
    const png = join(tmpdir(), 'wall.png'); writeFileSync(png, Buffer.from(process.env.WALL ?? 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpBwQAAAABJRU5ErkJggg==', 'base64'));
    for (const [name, balance] of [['CIMB', '1200'], ['Bank Rakyat', '800'], ['TnG eWallet', '75.50']]) {
      await button(d, 'Add card').click(); await d.getByRole('radio', { name }).click(); await d.getByLabel('Balance today (RM)').fill(balance);
      if (name === 'TnG eWallet') await shot(d, '18-add-card', true);
      await button(d, 'Save card').click(); await d.getByLabel('Card name').waitFor({ state: 'detached' });
    }
    await button(d, 'Add').click(); await button(d, 'Add expense').click(); await d.getByLabel('Amount (RM)').fill('200'); await d.getByRole('radio', { name: /Petrol/ }).click(); await d.getByRole('radio', { name: 'CIMB' }).click(); await button(d, 'Save').click();
    await see(d, 'RM 1,000.00');
    await d.getByRole('button', { name: /^Card CIMB/ }).click(); const chooser = d.waitForEvent('filechooser'); await button(d, 'Choose picture').click(); await (await chooser).setFiles(png); await button(d, 'Change picture').waitFor(); await button(d, 'Save card').click(); await d.getByLabel('Card name').waitFor({ state: 'detached' });
    await d.goto('http://127.0.0.1:54332/'); await see(d, 'RM 1,000.00'); await see(d, 'Bank Rakyat'); await shot(d, '19-home-cards');
    await button(d, 'Choose when the month starts').click(); await d.getByRole('radio', { name: '26' }).click(); await see(d, /26 \w{3} – 25 \w{3}/); await shot(d, '20-home-features', true);
    await button(d, 'Hide amounts').click(); await see(d, 'RM •••••'); await button(d, 'Show amounts').click();
    await button(d, 'Add').click(); await shot(d, '21-add-menu'); await button(d, 'Close menu').click().catch(() => {});
    await tab(d, 'History'); const file = d.waitForEvent('download'); await button(d, 'Export CSV').click(); assert.match((await file).suggestedFilename(), /\.csv$/); await d.close(); extra = null;
  });
  await step('commitments, planner screens, layouts and Bahasa Melayu', async () => {
    const e = await person(); extra = e; await signUp(e, 'Sofia', 'sofia@test.my');
    const open = async (path) => { await e.goto(`http://127.0.0.1:54332/${path}`); };
    await add(e, { income: true, amount: "3000", shop: "Gaji" });
    await open('commitments'); await e.getByLabel('Name', { exact: true }).fill('Car'); await e.getByLabel('Amount each month (RM)').fill('650'); await button(e, 'Add commitment').click();
    await e.getByRole('checkbox', { name: 'Paid Car' }).click(); await see(e, 'Due day 1 · Paid'); await see(e, 'RM 0.00'); await shot(e, '30-commitments', true);
    await open('plan'); await button(e, 'Add task').click(); await e.getByLabel('New task').fill('Basuh baju'); await e.getByLabel('Time (optional)').fill('25:00'); await see(e, 'Write the time like 18:30');
    const soon = new Date(Date.now() + 8 * 3600e3).toISOString().slice(11, 16); await e.getByLabel('Time (optional)').fill(soon); await e.getByRole('radio', { name: 'Every day' }).click(); await button(e, 'Save task').click();
    await see(e, `🔔 ${soon} · Basuh baju`); await button(e, 'OK').click(); const ticked = e.waitForResponse((r) => r.url().includes('/planner_items') && r.request().method() === 'PATCH' && r.request().postData().includes('doneOn') && !r.request().postData().includes('"doneOn":[]')); await e.getByRole('checkbox', { name: 'Basuh baju' }).click(); assert.equal((await ticked).status(), 200); await shot(e, '31-plan', true);
    await open(''); await see(e, 'Today'); await e.getByRole('checkbox', { name: 'Basuh baju', checked: true }).waitFor(); await shot(e, '31b-home-today', true);
    await open('stock'); await e.getByLabel('Item name').fill('Beras'); await e.getByLabel('In the house').fill('2'); await button(e, 'Add item').click(); await button(e, 'Less Beras').click(); await see(e, 'Time to buy'); await shot(e, '31-stock');
    await open('vehicles'); await button(e, 'Add vehicle').click(); await e.getByLabel('Vehicle name or plate').fill('Myvi'); await e.getByLabel('Road tax due').fill('2020-01-01'); await button(e, 'Save vehicle').click(); await see(e, /Overdue/); await shot(e, '32-vehicles');
    await open('schedule'); await button(e, 'Mark this day').click(); await e.getByRole('button', { name: 'Remove Work' }).waitFor(); await shot(e, '33-schedule', true);
    await open('meals'); await e.getByLabel('Menu').fill('Nasi goreng'); await e.getByLabel('Estimated cost (RM)').fill('8.50'); await button(e, 'Add to menu').click(); await see(e, 'Cost for the day: RM 8.50'); await shot(e, '34-meals', true);
    await open('wedding'); await button(e, 'Use the starter checklist').click(); await e.getByRole('checkbox', { name: 'Set the akad date' }).click(); await see(e, /1 of 15 done/);
    await e.getByRole('button', { name: 'Details of Book the akad venue' }).click(); await e.getByLabel('Budget (RM)').fill('1500'); await button(e, 'Save details').click(); await see(e, /Budget RM 1,500.00/); await shot(e, '35-wedding');
    await open('calculator'); await e.getByLabel('Monthly income (RM)').fill('3000'); await e.getByLabel('RM 1').fill('900'); await see(e, 'RM 2,100.00');
    await open('report'); await see(e, /Financial health/); const pdf = e.waitForEvent('download'); await button(e, 'Download PDF').click(); await pdf; await shot(e, '36-report', true);
    const choose = async (names) => { await open('theme'); for (const n of names.filter((x) => x !== 'Bahasa Melayu')) await e.getByRole('radio', { name: n }).click(); await button(e, 'Save theme').click(); await e.waitForTimeout(500); await open(''); };
    await choose(['🐷 Cute jar', 'Mascot piggy', 'Matcha']); await see(e, /You kept RM 2,350.00/); await see(e, /Still to pay: RM 0.00/); await shot(e, '37-home-jar', true);
    await choose(['📊 Overview', 'Mascot cat', 'Blue sky']); await see(e, 'Total balance (all records)'); await see(e, /Financial health/); await shot(e, '38-home-overview', true);
    await choose(['💳 Cards', 'Mascot bunny', 'Strawberry']); await tab(e, 'Settings'); await e.getByRole('radio', { name: 'Bahasa Melayu' }).click(); await tab(e, 'Utama'); await see(e, 'Fungsi'); await see(e, 'Pendapatan'); await shot(e, '39-home-bm', true);
    await tab(e, 'Tetapan'); await e.getByRole('radio', { name: 'English' }).click(); await e.getByRole('radio', { name: 'Dark mode' }).click(); await tab(e, 'Home'); await shot(e, '42-home-dark', true); await tab(e, 'Settings'); await shot(e, '42b-settings', true); await e.getByRole('radio', { name: 'Day mode' }).click(); await e.waitForTimeout(500);
    await open('theme'); const pick = e.waitForEvent('filechooser'); await button(e, 'Use my own picture').click(); await (await pick).setFiles(join(tmpdir(), 'wall.png')); await button(e, 'Change my mascot picture').waitFor(); await button(e, 'Save theme').click(); await see(e, 'Saved'); await shot(e, '43-my-mascot', true);
    await tab(e, 'Settings').catch(async () => { await open('settings'); }); await e.getByRole('radio', { name: 'Bahasa Melayu' }).click(); await e.waitForTimeout(500);
    await open('commitments'); await see(e, 'Jumlah bulan ini'); await see(e, 'Tarikh akhir hari 1 · Sudah bayar'); await shot(e, '40-commitments-bm', true);
    await open('transaction?type=expense'); await shot(e, '41-add-expense-bm', true);
    await e.close(); extra = null;
  });
  await step('receipts go to Google Drive, and AI reads the month', async () => {
    const f = await person(); extra = f; await signUp(f, 'Farah', 'farah@test.my');
    await f.route('https://accounts.google.com/**', (route) => route.fulfill({ status: 302, headers: { location: `http://127.0.0.1:54330/functions/v1/drive?code=abc&state=${new URL(route.request().url()).searchParams.get('state')}` } }));
    await tab(f, 'Settings'); await f.getByRole('button', { name: /^Google Drive & Calendar/ }).click(); await button(f, 'Connect Google Drive and Calendar').click(); await see(f, 'resit@gmail.test'); await see(f, 'Calendar: allowed'); await button(f, 'Test connection').click(); await see(f, 'Connection works'); await shot(f, '50-drive');
    await f.goto('http://127.0.0.1:54332/'); await see(f, 'Nothing here yet');
    await button(f, 'Add').click(); await button(f, 'Scan receipt').click(); const chooser = f.waitForEvent('filechooser'); await button(f, 'Choose a picture').click(); await (await chooser).setFiles(join(shots, '01-sign-in.png')); await see(f, 'Not saved yet'); await button(f, 'Save').click(); await see(f, 'Recent');
    await f.waitForTimeout(1500); await tab(f, 'History'); await row(f, 'Watsons').click(); await see(f, 'Kept in your Google Drive.'); await button(f, 'View original receipt').click(); await f.getByRole('img', { name: 'Receipt picture' }).first().waitFor(); await shot(f, '51-receipt', true);
    await f.goto('http://127.0.0.1:54332/ai'); await button(f, 'Analyse this month').click(); await see(f, 'Belanja makanan paling tinggi bulan ini.'); await shot(f, '52-ai');
    await f.goto('http://127.0.0.1:54332/import-kira'); const csv = join(tmpdir(), 'in.csv'); writeFileSync(csv, `date,type,category,amount,note\n${new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)},expense,Makanan & Kafe,7.50,teh\nbad,expense,x,1,\n`);
    for (const n of [1, 0]) { await f.goto('http://127.0.0.1:54332/import-kira'); const pickCsv = f.waitForEvent('filechooser'); await button(f, 'Choose CSV file').click(); await (await pickCsv).setFiles(csv); await see(f, '1 records found, 1 rows could not be read.'); await button(f, 'Import CSV').click(); await see(f, `Added ${n} records.`); }
    await f.goto('http://127.0.0.1:54332/commitments'); await f.getByLabel('Name', { exact: true }).fill('Internet'); await f.getByLabel('Amount each month (RM)').fill('99'); await button(f, 'Add commitment').click(); await see(f, 'Internet');
    await f.goto('http://127.0.0.1:54332/plan'); await button(f, 'Add task').click(); await f.getByLabel('New task').fill('Servis aircond'); await f.getByLabel('Time (optional)').fill('10:00');
    const synced = f.waitForResponse((r) => r.url().endsWith('/functions/v1/drive') && r.request().postData()?.includes('"event"')); await button(f, 'Save task').click(); assert.equal((await synced).status(), 200);
    await f.goto('http://127.0.0.1:54332/reminders'); const ics = f.waitForEvent('download'); await button(f, 'Add to phone calendar').click(); assert.equal((await ics).suggestedFilename(), 'reminders.ics'); await shot(f, '53-reminders');
    await f.close(); extra = null;
  });
  await step('works without a connection and sends what was waiting', async () => {
    const g = await person(); extra = g; await signUp(g, 'Gina', 'gina@test.my');
    await add(g, { amount: '10', category: /Food/, shop: 'Kedai Online' });
    await g.evaluate(() => navigator.serviceWorker.ready); await g.waitForTimeout(2000);
    await g.context().setOffline(true); await g.reload(); await see(g, 'No connection'); await see(g, 'Kedai Online'); await see(g, 'Gina');
    await add(g, { amount: '12.30', category: /Food/, shop: 'Kedai Offline' }); await see(g, '1 entry waiting to be sent');
    await tab(g, 'Plan'); await button(g, 'Add task').click(); await g.getByLabel('New task').fill('Beli susu'); await button(g, 'Save task').click(); await see(g, 'Beli susu'); await see(g, '2 entries waiting to be sent'); await tab(g, 'Home');
    await g.getByRole('button', { name: "Send today's heart" }).filter({ visible: true }).click(); await see(g, '3 entries waiting to be sent'); await shot(g, '54-offline');
    // An old login that cannot be renewed offline must not throw the person out.
    await g.evaluate(() => { const s = JSON.parse(localStorage.getItem('olw-auth')); s.expires_at = 1; localStorage.setItem('olw-auth', JSON.stringify(s)); });
    await g.reload(); await see(g, '3 entries waiting to be sent'); await see(g, 'Kedai Online'); await see(g, 'Beli susu');
    await g.context().setOffline(false); await g.getByText(/waiting to be sent/).waitFor({ state: 'detached', timeout: 60_000 });
    await tab(g, 'History'); await row(g, 'Kedai Offline').waitFor(); await tab(g, 'Plan'); await see(g, 'Beli susu'); await tab(g, 'Love'); await see(g, 'Sent with love'); await g.close(); extra = null;
  });
  await step('account can be deleted', async () => { await tab(b, 'Settings'); await b.getByRole('button', { name: /^Account/ }).click(); await b.getByLabel('Type DELETE to confirm').fill('DELETE'); await button(b, 'Delete my account').click(); await see(b, 'Your money, your hearts'); });
  const real = problems.filter((p) => !/ERR_FAILED|Failed to fetch|ERR_INTERNET_DISCONNECTED/.test(p)); console.log(real.length ? `Console problems:\n${[...new Set(real)].join('\n')}` : 'no console errors');
} catch (e) { await shot(a, 'fail-a'); await shot(b, 'fail-b'); if (extra) await shot(extra, 'fail-c'); console.error(String(e).slice(0, 900), '\n', [...new Set(problems)].slice(0, 6).join('\n')); process.exitCode = 1; }
await browser.close(); server.close();
