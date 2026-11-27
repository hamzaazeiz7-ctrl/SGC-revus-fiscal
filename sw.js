/* SGC Repère Fiscal — service worker : réseau d'abord, cache en secours (hors ligne). Incrémenter CACHE à chaque livraison. */
const CACHE = 'sgc-reperefiscal-v2';
const SHELL = ['./', 'index.html', 'style.css', 'theme.js', 'core.js', 'calc.js', 'search.js', 'app.js', 'manifest.webmanifest',
  'vendor/minisearch.min.js', 'data/fiches.json', 'data/sources.json', 'data/baremes.json', 'data/manifest.json',
  'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // jamais d'appel tiers
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
});
