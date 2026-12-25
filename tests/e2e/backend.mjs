// A small stand-in for a Supabase project, for tests only: real Postgres + real PostgREST + our real migrations.
// Only the login endpoints are imitated. Needs Linux with Postgres binaries; POSTGREST points to the postgrest binary.
import { createHmac, randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { handle } from '../../supabase/functions/scan-receipt/index.ts';
import { handle as analyse } from '../../supabase/functions/analyse/index.ts';
import { handle as drive } from '../../supabase/functions/drive/index.ts';

const DB = process.env.E2E_DB ?? 'postgres://postgres@127.0.0.1:54329/olw';
const SECRET = 'test-only-secret-test-only-secret-1234';
const users = new Map();
const psql = (sql) => execFileSync('psql', [DB, '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: sql, encoding: 'utf8' }).trim();
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const sign = (claims) => { const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}`; return `${body}.${createHmac('sha256', SECRET).update(body).digest('base64url')}`; };

execFileSync('psql', [DB.replace(/\/olw$/, '/postgres'), '-q', '-c', 'drop database if exists olw with (force)', '-c', 'create database olw'], { stdio: 'inherit' });
psql(`do $$ begin if exists (select 1 from pg_roles where rolname='anon') then drop role anon; drop role authenticated; drop role service_role; end if; end $$;`);
psql(readFileSync('supabase/tests/supabase-stub.sql', 'utf8'));
for (const f of readdirSync('supabase/migrations').sort()) psql(readFileSync(`supabase/migrations/${f}`, 'utf8'));
writeFileSync('/tmp/postgrest.conf', `db-uri = "${DB}"\ndb-schemas = "public"\ndb-anon-role = "anon"\njwt-secret = "${SECRET}"\nserver-port = 54331\n`);
const rest = spawn(process.env.POSTGREST ?? 'postgrest', ['/tmp/postgrest.conf'], { stdio: ['ignore', 'ignore', 'inherit'] });
process.on('exit', () => rest.kill());
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());

const session = (u) => ({ access_token: sign({ sub: u.id, role: 'authenticated', email: u.email, exp: Math.floor(Date.now() / 1000) + 3600 }), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: u.id, user: { id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: u.meta, created_at: new Date().toISOString() } });

// Google is made up; the database, row security and our functions are real.
let uploaded = '';
const fakeEnv = (n) => ({ GEMINI_API_KEY: 'test', GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec', DRIVE_TOKEN_KEY: Buffer.alloc(32, 7).toString('base64'), SUPABASE_URL: 'http://127.0.0.1:54330', SUPABASE_SERVICE_ROLE_KEY: sign({ role: 'service_role', exp: Math.floor(Date.now() / 1000) + 3600 }), APP_RETURN_URL: 'http://127.0.0.1:54332/drive' })[n];
const fakeGoogle = async (to, init) => {
  const address = String(to);
  if (address.includes('generativelanguage')) return Response.json({ candidates: [{ content: { parts: [{ text: 'Belanja makanan paling tinggi bulan ini.' }] } }] });
  if (address.includes('oauth2.googleapis.com')) return Response.json({ access_token: 'a', refresh_token: 'r' });
  if (address.includes('/about')) return Response.json({ user: { emailAddress: 'resit@gmail.test' } });
  if (address.includes('upload/drive')) { uploaded = String(init.body).split('content-transfer-encoding: base64\r\n\r\n')[1].split('\r\n--')[0]; return Response.json({ id: 'file-1' }); }
  if (address.includes('alt=media')) return new Response(Buffer.from(uploaded, 'base64'));
  if (address.includes('?fields=files')) return Response.json({ files: [] });
  if (address.includes('googleapis.com')) return Response.json({ id: 'folder' });
  return fetch(to, init);
};

http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  const send_ = (code, json) => { res.writeHead(code, { ...cors, 'content-type': 'application/json' }); res.end(JSON.stringify(json)); };
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...cors, 'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*' }); return res.end(); }
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/auth/v1')) {
    const data = body.length ? JSON.parse(body) : {};
    if (url.pathname.endsWith('/signup')) {
      const u = { id: randomUUID(), email: data.email, password: data.password, meta: data.data ?? {} };
      psql(`insert into auth.users (id,email,raw_user_meta_data) values ('${u.id}','${u.email.replaceAll("'", "''")}','${JSON.stringify(u.meta).replaceAll("'", "''")}')`);
      users.set(u.email, u); return send_(200, session(u));
    }
    if (url.pathname.endsWith('/token')) {
      const u = url.searchParams.get('grant_type') === 'refresh_token' ? [...users.values()].find((x) => x.id === data.refresh_token) : users.get(data.email);
      return !u || (data.password && u.password !== data.password) ? send_(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' }) : send_(200, session(u));
    }
    return send_(200, {});
  }
  if (url.pathname === '/functions/v1/scan-receipt') {
    // The real function; only Gemini's answer is made up.
    const answer = { is_receipt: true, merchant: 'Watsons', date: new Date().toISOString().slice(0, 10), currency: 'MYR', total: 45, discount: null, category: 'Make Up & Skincare', items: [{ name: 'Micellar Water 400ml', quantity: 1, line_total: 22.9 }, { name: 'Lip Tint', quantity: 2, line_total: 20 }] };
    const send = (to, init) => (String(to).includes('googleapis') ? Promise.resolve(Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] })) : fetch(to, init));
    const r = await handle(new Request('http://x/', { method: 'POST', body, headers: { authorization: req.headers.authorization ?? '', apikey: req.headers.apikey ?? '' } }), (n) => ({ GEMINI_API_KEY: 'test', SUPABASE_URL: 'http://127.0.0.1:54330' })[n], send);
    return send_(r.status, await r.json());
  }
  if (url.pathname === '/functions/v1/analyse' || url.pathname === '/functions/v1/drive') {
    const request = new Request(`http://x${req.url}`, { method: req.method, ...(req.method === 'GET' ? {} : { body }), headers: { authorization: req.headers.authorization ?? '', apikey: req.headers.apikey ?? '' } });
    const r = await (url.pathname.endsWith('drive') ? drive : analyse)(request, fakeEnv, fakeGoogle);
    res.writeHead(r.status, { ...cors, ...Object.fromEntries(r.headers) }); return res.end(Buffer.from(await r.arrayBuffer()));
  }
  const headers = { ...req.headers, host: '127.0.0.1' };
  if (!/^Bearer ey/.test(headers.authorization ?? '')) delete headers.authorization;
  const up = http.request({ port: 54331, path: url.pathname.replace('/rest/v1', '') + url.search, method: req.method, headers }, (r) => { res.writeHead(r.statusCode, { ...r.headers, ...cors }); r.pipe(res); });
  up.on('error', () => send_(502, { message: 'backend starting' })); up.end(body);
}).listen(54330, () => console.log('ready'));
