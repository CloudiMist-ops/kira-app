import { describe, expect, it } from 'vitest';
import { handle } from '../functions/analyse/index';

const env = (n: string) => ({ GEMINI_API_KEY: 'secret-key', SUPABASE_URL: 'http://sb' })[n];
const call = (body: object, send: typeof fetch) => handle(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }), env, send);

describe('analyse function', () => {
  it('sends category totals only and keeps the key out of the answer', async () => {
    let prompt = '';
    const send = (async (url: any, init: any) => {
      if (String(url).includes('googleapis')) { prompt = init.body; return Response.json({ candidates: [{ content: { parts: [{ text: 'Baik' }] } }] }); }
      if (String(url).includes('month_summary')) return Response.json({ income: '100', expense: '40', budget: null, categories: [{ category_id: 'c1', spent: '40' }] });
      if (String(url).includes('categories')) return Response.json([{ id: 'c1', name: 'Food' }]);
      return new Response('');
    }) as typeof fetch;
    const r = await call({ month: '2026-12-01', question: 'ok?' }, send);
    expect(await r.json()).toEqual({ text: 'Baik' });
    expect(prompt).toContain('Food');
    expect(prompt).not.toContain('secret-key');
  });
  it('stops at the daily limit and on a bad month', async () => {
    const send = (async () => Response.json({ code: '22023' }, { status: 400 })) as typeof fetch;
    expect((await call({ month: '2026-12-01' }, send)).status).toBe(429);
    expect((await call({ month: 'x' }, send)).status).toBe(400);
  });
});
