// Writes dist/sw.js: the app works offline from the first full load.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => relative('dist', join(f.parentPath, f.name)).split(sep).join('/'))
  .filter((f) => !/^(_headers|sw\.js|robots\.txt|sitemap\.xml)$/.test(f) && !/(cyrillic|greek|vietnamese|latin-ext)/.test(f))
  .sort();
const leaks = files.filter((f) => /reviewed_(by|on)/.test(readFileSync(join('dist', f), 'latin1')));
if (leaks.length) throw new Error(`Who read the prayers must stay out of the public files: ${leaks.join(', ')}`);
// Saved pages keep the security headers they arrived with, so new headers must also count as a new version.
const hash = createHash('sha256').update(readFileSync('dist/_headers'));
for (const f of files) hash.update(f).update(readFileSync(join('dist', f)));
const urls = files.filter((f) => !f.endsWith('.map')).map((f) => '/' + f.replace(/(^|\/)index\.html$/, '$1'));

writeFileSync(
  'dist/sw.js',
  `const CACHE = 'little-amen-${hash.digest('hex').slice(0, 12)}';
const URLS = ${JSON.stringify(urls)};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(URLS.map((u) => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('little-amen-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
// A new version never takes over while someone is looking at any page of the site.
self.addEventListener('message', (e) => {
  if (e.data === 'claim') e.waitUntil(self.clients.claim());
  if (e.data === 'update') e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => { if (!all.some((c) => c.visibilityState === 'visible')) return self.skipWaiting(); }));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const page = e.request.mode === 'navigate';
  const key = page && !url.pathname.endsWith('/') && !url.pathname.endsWith('.html') ? url.pathname + '/' : url.pathname;
  const cached = () => caches.open(CACHE).then((c) => c.match(key));
  // The journal opens from the device. Public pages prefer the network.
  if (page && !key.startsWith('/app/')) {
    e.respondWith(fetch(e.request).catch(async () => (await cached()) || Response.error()));
  } else {
    e.respondWith(cached().then((r) => r || fetch(e.request)));
  }
});
`,
);
console.log(`sw.js: ${urls.length} files cached for offline use`);
