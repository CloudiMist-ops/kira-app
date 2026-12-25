// Keeps receipt originals in the person's own Google Drive. Google secrets and refresh tokens never reach the phone.
// Secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, DRIVE_TOKEN_KEY (32 random bytes, base64).
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase. APP_RETURN_URL is optional.
// Least access: only files this app creates, and only a calendar this app creates.
const DRIVE = 'https://www.googleapis.com/auth/drive.file';
const CALENDAR = 'https://www.googleapis.com/auth/calendar.app.created';
const SCOPE = `${DRIVE} ${CALENDAR}`;
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_BASE64 = 6_000_000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const b64 = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
const unb64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const aes = (key: string) => crypto.subtle.importKey('raw', unb64(key), 'AES-GCM', false, ['encrypt', 'decrypt']);
/** The user id is bound into the encryption, so one person's token cannot be moved to another row. */
export async function seal(token: string, user: string, key: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(user) }, await aes(key), new TextEncoder().encode(token)));
  return b64(new Uint8Array([...iv, ...data]));
}
export async function open(sealed: string, user: string, key: string) {
  const all = unb64(sealed);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12), additionalData: new TextEncoder().encode(user) }, await aes(key), all.subarray(12)));
}

class Refuse extends Error {
  status: number; code: string;
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code; }
}

export async function handle(request: Request, env: (name: string) => string | undefined, send: typeof fetch = fetch): Promise<Response> {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
  const reply = (status: number, body: unknown) => Response.json(body, { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  const url = env('SUPABASE_URL'), id = env('GOOGLE_CLIENT_ID'), secret = env('GOOGLE_CLIENT_SECRET'), key = env('DRIVE_TOKEN_KEY'), service = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !id || !secret || !key || !service) return reply(503, { error: 'setup' });
  const redirect = `${url}/functions/v1/drive`;

  // Google sends the browser here. Nothing is stored: the app finishes the job with the person's own login.
  if (request.method === 'GET') {
    const from = new URL(request.url).searchParams;
    const back = new URL(env('APP_RETURN_URL') || 'ourlittleworld://drive');
    for (const name of ['code', 'state', 'error']) { const v = from.get(name); if (v) back.searchParams.set(`g${name}`, v.slice(0, 2000)); } // not "code": that name belongs to the app's own sign-in
    return new Response(null, { status: 302, headers: { location: back.toString() } });
  }
  if (request.method !== 'POST') return reply(405, { error: 'request' });

  const db = async (path: string, init: { method?: string; body?: unknown; admin?: boolean } = {}) => {
    const answer = await send(`${url}/rest/v1/${path}`, {
      method: init.method ?? 'POST', body: init.body === undefined ? undefined : JSON.stringify(init.body),
      headers: init.admin
        ? { 'content-type': 'application/json', apikey: service, authorization: `Bearer ${service}` }
        : { 'content-type': 'application/json', apikey: request.headers.get('apikey') ?? '', authorization: request.headers.get('authorization') ?? '' },
    });
    if (!answer.ok) {
      const problem = await answer.json().catch(() => ({}));
      throw new Refuse(answer.status === 401 || answer.status === 403 ? 401 : problem.code === '22023' ? 400 : 502, answer.status === 401 || answer.status === 403 ? 'login' : problem.code === '22023' ? 'expired' : 'database');
    }
    const text = await answer.text();
    return text ? JSON.parse(text) : null;
  };
  const rpc = (name: string, body: unknown = {}, admin = false) => db(`rpc/${name}`, { body, admin });
  const token = async (form: Record<string, string>) => {
    const answer = await send('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: id, client_secret: secret, ...form }).toString() });
    return { ok: answer.ok, body: await answer.json().catch(() => ({})) };
  };
  const google = async (access: string, address: string, init: RequestInit = {}) => {
    const answer = await send(address, { ...init, headers: { authorization: `Bearer ${access}`, ...(init.headers as Record<string, string> | undefined) } });
    if (!answer.ok) throw new Refuse(502, answer.status === 404 ? 'gone' : 'google');
    return answer;
  };
  /** A short-lived key for this person's Drive, or a clear reason why not. */
  const access = async (user: string) => {
    const sealed = await rpc('drive_token', { p_user: user }, true);
    if (!sealed) throw new Refuse(409, 'not-connected');
    const t = await token({ grant_type: 'refresh_token', refresh_token: await open(sealed, user, key) });
    if (!t.ok) {
      if (t.body.error === 'invalid_grant') { await rpc('drive_mark', { p_user: user, p_status: 'revoked' }, true); throw new Refuse(409, 'reconnect'); }
      throw new Refuse(502, 'google');
    }
    return t.body.access_token as string;
  };
  const folder = async (key_: string, name: string, parent: string) => {
    const q = `name='${name.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and '${parent}' in parents and trashed=false`;
    const found = await (await google(key_, `https://www.googleapis.com/drive/v3/files?fields=files(id)&q=${encodeURIComponent(q)}`)).json();
    if (found.files?.[0]) return found.files[0].id as string;
    const made = await google(key_, 'https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: [parent] }) });
    return (await made.json()).id as string;
  };

  try {
    const raw = await request.text();
    if (raw.length > MAX_BASE64 + 10_000) return reply(413, { error: 'size' });
    let body: any;
    try { body = JSON.parse(raw); } catch { return reply(400, { error: 'request' }); }

    if (body.action === 'start') {
      const state = await rpc('drive_begin');
      const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      auth.search = new URLSearchParams({ client_id: id, redirect_uri: redirect, response_type: 'code', scope: SCOPE, access_type: 'offline', prompt: 'consent select_account', state }).toString();
      return reply(200, { url: auth.toString() });
    }
    if (body.action === 'finish') {
      if (typeof body.code !== 'string' || !UUID.test(body.state ?? '')) return reply(400, { error: 'request' });
      const user = await rpc('drive_claim', { p_state: body.state });
      const t = await token({ grant_type: 'authorization_code', code: body.code, redirect_uri: redirect });
      if (!t.ok || !t.body.refresh_token) return reply(502, { error: 'google' });
      const about = await (await google(t.body.access_token, 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')).json();
      const granted = String(t.body.scope ?? SCOPE).split(' ');
      if (!granted.includes(DRIVE)) return reply(400, { error: 'drive-denied' });
      await rpc('drive_save', { p_user: user, p_email: about.user?.emailAddress ?? 'Google account', p_cipher: await seal(t.body.refresh_token, user, key), p_calendar: granted.includes(CALENDAR) }, true);
      return reply(200, { email: about.user?.emailAddress ?? null });
    }

    const user = await rpc('drive_me');
    if (body.action === 'test') {
      await google(await access(user), 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)');
      await rpc('drive_mark', { p_user: user, p_status: 'connected' }, true);
      return reply(200, { ok: true });
    }
    if (body.action === 'disconnect') {
      const sealed = await rpc('drive_token', { p_user: user }, true);
      // Best effort: the local record is removed even if Google cannot be reached.
      if (sealed) await open(sealed, user, key).then((t) => send('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: t }).toString() })).catch(() => {});
      await rpc('drive_forget', { p_user: user }, true);
      return reply(200, { ok: true });
    }

    if (body.action === 'event' || body.action === 'unevent') {
      if (!UUID.test(body.taskId ?? '')) return reply(400, { error: 'request' });
      const link = (await db(`google_drive_connections?select=calendar,calendar_id&user_id=eq.${user}`, { method: 'GET' }))[0];
      if (!link?.calendar) return reply(409, { error: 'no-calendar' });
      // The event id comes from the task id, so sending twice makes one event and nothing extra is stored.
      const eventId = body.taskId.replaceAll('-', '').toLowerCase();
      const gcal = await access(user);
      const call = (path: string, method: string, data?: unknown) => send(`https://www.googleapis.com/calendar/v3/${path}`, { method, headers: { authorization: `Bearer ${gcal}`, 'content-type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data) });
      if (body.action === 'unevent') {
        if (link.calendar_id) {
          const gone = await call(`calendars/${encodeURIComponent(link.calendar_id)}/events/${eventId}`, 'DELETE');
          if (!gone.ok && gone.status !== 404 && gone.status !== 410) return reply(502, { error: 'google' });
        }
        return reply(200, { ok: true });
      }
      const task = (await db(`planner_items?select=title,on_date,data&kind=eq.task&id=eq.${body.taskId}&user_id=eq.${user}`, { method: 'GET' }))[0];
      if (!task?.on_date) return reply(404, { error: 'gone' });
      const zone = (await db(`profiles?select=time_zone&id=eq.${user}`, { method: 'GET' }))[0]?.time_zone || 'Asia/Kuala_Lumpur';
      const { time, repeat, remind } = task.data ?? {};
      const when = () => {
        if (!/^\d\d:\d\d$/.test(time ?? '')) return { start: { date: task.on_date }, end: { date: new Date(Date.parse(`${task.on_date}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10) } };
        const end = new Date(Date.parse(`${task.on_date}T${time}:00Z`) + 30 * 60_000).toISOString().slice(0, 19);
        return { start: { dateTime: `${task.on_date}T${time}:00`, timeZone: zone }, end: { dateTime: end, timeZone: zone } };
      };
      const event = { id: eventId, status: 'confirmed', summary: task.title, ...when(), recurrence: repeat === 'daily' ? ['RRULE:FREQ=DAILY'] : repeat === 'weekly' ? ['RRULE:FREQ=WEEKLY'] : [],
        reminders: { useDefault: false, overrides: typeof remind === 'number' ? [{ method: 'popup', minutes: remind }] : [] } };
      const newCalendar = async () => {
        const made = await google(gcal, 'https://www.googleapis.com/calendar/v3/calendars', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ summary: 'Our Little World', timeZone: zone }) });
        const id = (await made.json()).id as string;
        await rpc('drive_calendar', { p_user: user, p_calendar: id }, true);
        return id;
      };
      let calendar: string = link.calendar_id ?? (await newCalendar());
      let answer = await call(`calendars/${encodeURIComponent(calendar)}/events/${eventId}`, 'PUT', event);
      if (answer.status === 404) {
        answer = await call(`calendars/${encodeURIComponent(calendar)}/events`, 'POST', event);
        if (answer.status === 404) { calendar = await newCalendar(); answer = await call(`calendars/${encodeURIComponent(calendar)}/events`, 'POST', event); } // the calendar was deleted
      }
      return answer.ok ? reply(200, { ok: true }) : reply(502, { error: 'google' });
    }

    if (!UUID.test(body.receiptId ?? '')) return reply(400, { error: 'request' });
    // Read as the caller, so row-level security decides whose receipt this is.
    const receipt = (await db(`receipts?select=drive_file_id,mime_type,original_filename&id=eq.${body.receiptId}&user_id=eq.${user}`, { method: 'GET' }))[0];
    if (!receipt) return reply(404, { error: 'gone' });

    if (body.action === 'view') {
      if (!receipt.drive_file_id) return reply(404, { error: 'gone' });
      const file = await google(await access(user), `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(receipt.drive_file_id)}?alt=media`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length > 4_600_000) return reply(413, { error: 'size' });
      return reply(200, { data: b64(bytes), mimeType: receipt.mime_type });
    }
    if (body.action !== 'upload') return reply(400, { error: 'request' });
    if (receipt.drive_file_id) return reply(200, { ok: true });
    const { data, mimeType } = body;
    if (!TYPES.includes(mimeType) || typeof data !== 'string' || !data) return reply(400, { error: 'file' });
    if (data.length > MAX_BASE64) return reply(413, { error: 'size' });
    const bytes = unb64(data);
    const starts = (...b: number[]) => b.every((x, i) => bytes[i] === x);
    const isWebp = starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
    if (!(mimeType === 'image/jpeg' ? starts(0xff, 0xd8, 0xff) : mimeType === 'image/png' ? starts(0x89, 0x50, 0x4e, 0x47) : mimeType === 'application/pdf' ? starts(0x25, 0x50, 0x44, 0x46) : isWebp)) return reply(400, { error: 'file' });

    const drive = await access(user);
    const today = new Date(Date.now() + 8 * 3600_000); // Malaysia
    let parent = 'root';
    for (const name of ['Our Little World', 'Receipts', String(today.getUTCFullYear()), MONTHS[today.getUTCMonth()]!]) parent = await folder(drive, name, parent);
    const boundary = crypto.randomUUID();
    const name = `${today.toISOString().slice(0, 10)} ${String(receipt.original_filename).replace(/[\\/\r\n]/g, ' ')}`;
    const multipart = `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parent] })}\r\n--${boundary}\r\ncontent-type: ${mimeType}\r\ncontent-transfer-encoding: base64\r\n\r\n${data}\r\n--${boundary}--`;
    const made = await (await google(drive, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { 'content-type': `multipart/related; boundary=${boundary}` }, body: multipart })).json();
    // People may not edit receipt rows themselves, so the function records the file.
    await rpc('drive_store', { p_user: user, p_receipt: body.receiptId, p_file: made.id, p_mime: mimeType, p_size: bytes.length }, true);
    return reply(200, { ok: true });
  } catch (error) {
    if (error instanceof Refuse) return reply(error.status, { error: error.code });
    console.error('drive', String(error).slice(0, 300));
    return reply(502, { error: 'google' });
  }
}

const deno = (globalThis as any).Deno;
if (deno) deno.serve((request: Request) => handle(request, (name) => deno.env.get(name)));
