// Builds the web app into dist/: export, then add what a phone needs to install it and open it offline.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, renameSync, existsSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const out = process.argv[2] ?? 'dist';
rmSync(out, { recursive: true, force: true });
execFileSync('npx', ['expo', 'export', '-p', 'web', '--output-dir', out], { stdio: 'inherit', shell: process.platform === 'win32' });

const walk = (dir) => readdirSync(dir).flatMap((name) => { const p = join(dir, name); return statSync(p).isDirectory() ? walk(p) : [p]; });
// Cloudflare does not upload folders called node_modules, and it redirects every address with an @ in a folder name.
// So the fonts and icons move to assets/vendor, without the @. Expo has used both node_modules and __node_modules.
const vendor = join(out, 'assets/vendor');
for (const name of ['node_modules', '__node_modules']) if (existsSync(join(out, 'assets', name))) renameSync(join(out, 'assets', name), vendor);
if (existsSync(vendor)) for (const name of readdirSync(vendor).filter((n) => n.startsWith('@'))) renameSync(join(vendor, name), join(vendor, name.slice(1)));
for (const file of walk(out).filter((f) => f.endsWith('.js'))) writeFileSync(file, readFileSync(file, 'utf8').replace(/assets\/(?:__)?node_modules\/@?/g, 'assets/vendor/'));

const index = join(out, 'index.html');
writeFileSync(index, readFileSync(index, 'utf8')
  .replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />')
  .replace('</head>', `<link rel="manifest" href="/manifest.webmanifest" />
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-title" content="Kira" />
<meta name="theme-color" content="#FFF9FA" />
</head>`)
  .replace('</body>', '<script src="/register-sw.js"></script>\n</body>'));
writeFileSync(join(out, 'register-sw.js'), "if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');\n");

// Only the app's own files may run; connections go to Supabase (and nowhere else).
const supabase = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://example.supabase.co').origin;
writeFileSync(join(out, '_headers'), `/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob: ${supabase}; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: geolocation=(), microphone=()
/sw.js
  Cache-Control: no-cache
`);

const files = walk(out).map((f) => `/${relative(out, f).replaceAll('\\', '/')}`).filter((f) => !['/_headers', '/sw.js', '/metadata.json'].includes(f));
const version = createHash('sha256').update(files.map((f) => f + readFileSync(join(out, f))).join('')).digest('hex').slice(0, 12);
// Cloudflare redirects /index.html to /, and browsers refuse a redirected copy for a page load (ERR_FAILED), so / is saved instead.
// The sharper icon sizes (@2x and up) are left out: Cloudflare redirects those too, and one failed file stops the whole offline copy.
const cached = files.filter((f) => !f.includes('@')).map((f) => (f === '/index.html' ? '/' : f));
writeFileSync(join(out, 'sw.js'), `// Keeps a copy of the app itself so it opens without a connection. Data requests are never cached here.
const CACHE = 'olw-${version}';
const FILES = ${JSON.stringify(cached)};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('olw-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then((open) => (open[0] ? open[0].focus() : self.clients.openWindow('/')))); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const wanted = e.request.mode === 'navigate' ? '/' : url.pathname;
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(wanted)) ?? fetch(e.request)));
});
`);
console.log(`Web app ready in ${out}: ${files.length} files`);
