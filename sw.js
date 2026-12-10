/* Dnevnik kilaže: offline cache. The app opens from cache instantly and refreshes itself in the background. */
const CACHE = 'dk-2026.12.15';
/* 3D model je nepromjenjiv i velik: ima svoj cache koji preživi nove
   verzije aplikacije, pa se nakon ažuriranja ne preuzima ponovno. */
const M3D = 'dk-m3d-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

/* Slike likova vježbi: male, a trebaju i offline. Spremaju se u cache modela,
   pa ih nova verzija aplikacije ne baca. FIGREV se podigne kad se slike
   promijene (npr. ispravljeni mišići vježbe): tada se iste slike dohvate
   ponovno, a veliki model ostaje u cacheu. */
const FIGREV = '2026.12.14';
const REVKEY = 'm3d/fig/rev';
async function cacheFigures() {
  const cache = await caches.open(M3D);
  const res = await fetch('m3d/fig/index.json');
  if (!res.ok) return;
  await cache.put('m3d/fig/index.json', res.clone());
  const list = await res.json();
  const have = await cache.match(REVKEY);
  const stale = (have ? await have.text() : '') !== FIGREV;
  let ok = true;
  await Promise.all(list.files.map(async name => {
    const url = 'm3d/fig/' + name + '.webp';
    if (!stale && await cache.match(url)) return;
    try { const r = await fetch(url); if (r.ok) await cache.put(url, r); else ok = false; }
    catch (e) { ok = false; }
  }));
  /* Slike kojih više nema u popisu ne trebaju zauzimati mjesto. */
  const names = new Set(list.files);
  for (const req of await cache.keys()) {
    const p = new URL(req.url).pathname;
    if (!p.includes('/m3d/fig/') || !p.endsWith('.webp')) continue;
    const name = p.slice(p.lastIndexOf('/') + 1, -5);
    if (!names.has(name)) await cache.delete(req);
  }
  if (ok) await cache.put(REVKEY, new Response(FIGREV));
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(SHELL))
    .then(() => cacheFigures().catch(() => {}))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== M3D).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const fonts = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !fonts) return;

  /* Model: prvo cache, mreža samo kad ga nema. */
  if (sameOrigin && url.pathname.includes('/m3d/')) {
    e.respondWith(caches.open(M3D).then(async cache => {
      const cached = await cache.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }));
    return;
  }

  e.respondWith(caches.open(CACHE).then(async cache => {
    const key = req.mode === 'navigate' ? './index.html' : req;
    const cached = await cache.match(key, { ignoreSearch: req.mode === 'navigate' });
    const fresh = fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(key, res.clone());
      return res;
    }).catch(() => cached);
    return cached || fresh;
  }));
});
