import { describe, expect, it } from 'vitest';
import { handle, open, seal } from '../functions/drive/index';

const KEY = btoa('k'.repeat(32)), USER = '00000000-0000-4000-8000-00000000000a', RECEIPT = '00000000-0000-4000-8000-0000000000aa';
const env = (n: string) => ({ SUPABASE_URL: 'http://sb', SUPABASE_SERVICE_ROLE_KEY: 'service', GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec', DRIVE_TOKEN_KEY: KEY })[n];
function world(over: { refresh?: Response; receipt?: object | null } = {}) {
  const calls: { url: string; init: any }[] = [];
  let stored: string | null = null;
  const send = (async (url: any, init: any = {}) => {
    const u = String(url); calls.push({ url: u, init });
    if (u.endsWith('/rpc/drive_me') || u.endsWith('/rpc/drive_claim')) return Response.json(USER);
    if (u.endsWith('/rpc/drive_begin')) return Response.json('11111111-1111-4111-8111-111111111111');
    if (u.endsWith('/rpc/drive_save')) { stored = JSON.parse(init.body).p_cipher; return new Response(''); }
    if (u.endsWith('/rpc/drive_token')) return Response.json(stored ?? (await seal('refresh-1', USER, KEY)));
    if (u.includes('/rpc/')) return new Response('');
    if (u.includes('/rest/v1/receipts')) return Response.json(over.receipt === null ? [] : [over.receipt ?? { drive_file_id: null, mime_type: 'image/jpeg', original_filename: 'a/b.jpg' }]);
    if (u.includes('oauth2.googleapis.com/token')) return over.refresh?.clone() ?? Response.json({ access_token: 'acc', refresh_token: 'refresh-1' });
    if (u.includes('/about')) return Response.json({ user: { emailAddress: 'me@gmail.com' } });
    if (u.includes('upload/drive')) return Response.json({ id: 'file-1' });
    if (u.includes('?fields=files')) return Response.json({ files: [] });
    return Response.json({ id: 'folder' });
  }) as typeof fetch;
  const call = async (body: object) => { const r = await handle(new Request('http://x', { method: 'POST', body: JSON.stringify(body), headers: { authorization: 'Bearer user' } }), env, send); return { status: r.status, body: await r.json() }; };
  return { calls, call, stored: () => stored };
}
const jpeg = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0, 1, 2));

describe('drive function', () => {
  it('binds the sealed token to one person', async () => {
    const sealed = await seal('tok', USER, KEY);
    expect(sealed).not.toContain('tok');
    expect(await open(sealed, USER, KEY)).toBe('tok');
    await expect(open(sealed, RECEIPT, KEY)).rejects.toThrow();
  });
  it('asks only for its own files and calendar and never returns a token', async () => {
    const w = world();
    const start = await w.call({ action: 'start' });
    expect(new URL(start.body.url).searchParams.get('scope')).toBe('https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/calendar.app.created');
    const done = await w.call({ action: 'finish', code: 'c', state: '11111111-1111-4111-8111-111111111111' });
    expect(done.body).toEqual({ email: 'me@gmail.com' });
    expect(await open(w.stored()!, USER, KEY)).toBe('refresh-1');
  });
  it('uploads into the month folder using the service key only for token calls', async () => {
    const w = world();
    expect((await w.call({ action: 'upload', receiptId: RECEIPT, mimeType: 'image/jpeg', data: jpeg })).status).toBe(200);
    expect(w.calls.filter((c) => c.init.headers?.apikey === 'service').map((c) => c.url)).toEqual(['http://sb/rest/v1/rpc/drive_token', 'http://sb/rest/v1/rpc/drive_store']);
    expect(w.calls.find((c) => c.url.includes('upload/drive'))!.init.body).not.toContain('a/b.jpg');
  });
  it('refuses a fake picture, someone else’s receipt, and a withdrawn permission', async () => {
    expect((await world().call({ action: 'upload', receiptId: RECEIPT, mimeType: 'image/jpeg', data: btoa('hello') })).body.error).toBe('file');
    expect((await world().call({ action: 'upload', receiptId: RECEIPT, mimeType: 'image/webp', data: btoa('RIFF\x00\x00\x00\x00WAVEfmt ') })).body.error).toBe('file');
    expect((await world({ receipt: null }).call({ action: 'view', receiptId: RECEIPT })).status).toBe(404);
    const w = world({ refresh: Response.json({ error: 'invalid_grant' }, { status: 400 }) });
    expect((await w.call({ action: 'test' })).body.error).toBe('reconnect');
    expect(w.calls.some((c) => c.url.endsWith('/rpc/drive_mark'))).toBe(true);
  });
  it('puts a task in the app’s own calendar with a popup reminder', async () => {
    const w = world(); const sent: any[] = [];
    const send = (async (url: any, init: any = {}) => {
      const u = String(url);
      if (u.includes('google_drive_connections')) return Response.json([{ calendar: true, calendar_id: null }]);
      if (u.includes('planner_items')) return Response.json([{ title: 'Basuh', on_date: '2026-12-25', data: { time: '23:45', repeat: 'daily', remind: 10 } }]);
      if (u.includes('profiles')) return Response.json([{ time_zone: 'Asia/Kuala_Lumpur' }]);
      if (u.includes('/rpc/drive_me')) return Response.json(USER);
      if (u.includes('/rpc/drive_token')) return Response.json(await seal('r', USER, KEY));
      if (u.includes('/rpc/')) return new Response('');
      if (u.includes('oauth2')) return Response.json({ access_token: 'a' });
      sent.push({ u, method: init.method, body: init.body && JSON.parse(init.body) });
      if (u.endsWith('/calendars')) return Response.json({ id: 'cal1' });
      return init.method === 'PUT' ? new Response('{}', { status: 404 }) : Response.json({});
    }) as typeof fetch;
    const r = await handle(new Request('http://x', { method: 'POST', body: JSON.stringify({ action: 'event', taskId: RECEIPT }) }), env, send);
    expect(r.status).toBe(200);
    expect(sent.at(-1).body).toMatchObject({ id: RECEIPT.replaceAll('-', ''), recurrence: ['RRULE:FREQ=DAILY'], end: { dateTime: '2026-12-26T00:15:00' }, reminders: { overrides: [{ method: 'popup', minutes: 10 }] } });
    expect(w.calls).toEqual([]);
  });
  it('only bounces Google’s answer back to the app', async () => {
    const r = await handle(new Request('http://x/drive?code=abc&state=s&evil=1'), env, (() => { throw new Error('no calls'); }) as never);
    expect(r.headers.get('location')).toBe('ourlittleworld://drive?gcode=abc&gstate=s');
  });
});
