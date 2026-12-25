import { expect, it } from 'vitest';
import { handle } from '../functions/scan-receipt/index';

const jpeg = btoa('\xff\xd8\xff\xe0 not a real picture');
const job = { receipt_id: '00000000-0000-4000-8000-000000000001', job_id: 'j', already_saved_on: null };
const good = { is_receipt: true, merchant: ' Watsons ', date: '2026-02-30', currency: 'MYR', total: 45.1, discount: null, category: 'Hacked', items: [{ name: 'Water', quantity: -1, line_total: 45.1 }, { name: '' }] };
function run(body: unknown, { start = Response.json(job), gemini = () => Response.json({ candidates: [{ content: { parts: [{ thought: true, text: 'hmm' }, { text: JSON.stringify(good) }] } }] }), key = 'k' } = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const send = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return url.includes('start_scan') ? start : url.includes('google') ? gemini() : new Response(null, { status: 204 }); }) as unknown as typeof fetch;
  const request = new Request('http://x', { method: 'POST', body: JSON.stringify(body), headers: { authorization: 'Bearer me', apikey: 'pub' } });
  return handle(request, (n) => ({ GEMINI_API_KEY: key, SUPABASE_URL: 'http://db' } as Record<string, string | undefined>)[n], send).then(async (r) => ({ status: r.status, body: await r.json(), calls }));
}
it('cleans the answer and never invents', async () => {
  const r = await run({ mimeType: 'image/jpeg', data: jpeg, categories: ['Toll'] });
  expect(r.body).toEqual({ receiptId: job.receipt_id, alreadySavedOn: null, merchant: 'Watsons', date: null, currency: 'MYR', total: 4510, discount: null, category: null, items: [{ name: 'Water', quantity: null, sen: 4510 }] });
  expect(r.calls.map((c) => c.url.split('/').pop())).toEqual(['start_scan', 'gemini-3.8-flash:generateContent', 'finish_scan']);
  expect((r.calls[0]!.init.headers as any).authorization).toBe('Bearer me');
  expect(JSON.stringify(r.calls[1]!.init.headers)).not.toContain('Bearer');
});
it('does not call Gemini for strangers, over the limit, or for a fake picture', async () => {
  const a = await run({ mimeType: 'image/jpeg', data: jpeg }, { start: Response.json({ code: '42501' }, { status: 401 }) });
  const b = await run({ mimeType: 'image/jpeg', data: jpeg }, { start: Response.json({ code: '22023' }, { status: 400 }) });
  const c = await run({ mimeType: 'image/png', data: jpeg });
  expect([a.body.error, b.body.error, c.body.error]).toEqual(['login', 'limit', 'file']);
  for (const r of [a, b, c]) expect(r.calls.some((x) => x.url.includes('google'))).toBe(false);
});
it('reports quota, unreadable answers and a missing key', async () => {
  expect((await run({ mimeType: 'image/jpeg', data: jpeg }, { gemini: () => new Response('', { status: 429 }) })).body.error).toBe('quota');
  expect((await run({ mimeType: 'image/jpeg', data: jpeg }, { gemini: () => Response.json({ candidates: [] }) })).body.error).toBe('ai');
  expect((await run({ mimeType: 'image/jpeg', data: jpeg }, { key: '' })).body.error).toBe('setup');
});
