/* Keeps the dashboard's own files on the device. Data is handled by the app (lib/offline), never here. */
const CACHE = 'ambrand-admin-__VERSION__';
const FILES = "__FILES__";
const KNOWN = new Set(FILES);

// The host sometimes answers with a browser-check page instead of the file. Never keep that.
async function fetchReal(url) {
  const r = await fetch(url, { cache: 'no-cache', credentials: 'same-origin' });
  const type = r.headers.get('content-type') || '';
  const page = url.endsWith('/');
  if (!r.ok || page !== type.includes('text/html')) throw new Error('Unexpected answer for ' + url);
  const body = await r.blob();
  if (page && !(await body.text()).includes('__BASE__/_next/')) throw new Error('Not the dashboard: ' + url);
  return new Response(body, { headers: { 'Content-Type': type } });
}

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const left = [];
  for (const u of FILES) if (!(await cache.match(u))) left.push(u);
  await Promise.all(Array.from({ length: 4 }, async () => { // four at a time: the host limits connections
    for (let u; (u = left.shift()); ) await cache.put(u, await fetchReal(u).catch(() => fetchReal(u)));
  }));
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('ambrand-admin-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const later = (ms) => new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    if (!url.pathname.startsWith('__BASE__/')) return;
    const key = url.pathname.replace(/index\.html$/, '').replace(/([^/])$/, '$1/');
    e.respondWith((async () => {
      const kept = async () => (await (await caches.open(CACHE)).match(KNOWN.has(key) ? key : '__BASE__/'));
      try {
        const net = fetch(e.request);
        const r = await ((await kept()) ? Promise.race([net, later(6000)]) : net);
        return r.status >= 500 ? (await kept()) || r : r;
      } catch (err) { const k = await kept(); if (k) return k; throw err; }
    })());
    return;
  }
  if (!KNOWN.has(url.pathname) || url.pathname.endsWith('/')) return;
  // Files with a hash in their name never change. The others are replaced with each version.
  e.respondWith((async () => (await (await caches.open(CACHE)).match(url.pathname)) || fetch(e.request))());
});
