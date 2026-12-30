/* Offline-Speicher der Web-App. Erst Netz, dann Speicher. Räumt nur eigene Caches auf,
   weil Upcurve unter derselben Adresse läuft. Bei jeder Version CACHE anheben. */
const CACHE = 'planer-v1.9.0';
const CORE = ['./', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  ...['abi', 'acts', 'app', 'areas', 'bank', 'cash', 'ctx', 'dates', 'events', 'examplan', 'extra', 'form', 'grades', 'hamster', 'life', 'mail', 'message', 'money', 'parse', 'people', 'places', 'receipt', 'remind', 'scan', 'sheets', 'spend', 'store', 'sync', 'untis', 'upcurve', 'views', 'weather'].map(f => 'js/' + f + '.js'),
  ...['inter-latin-400', 'inter-latin-500', 'inter-latin-600', 'barlow-condensed-latin-600', 'barlow-condensed-latin-700'].map(f => 'fonts/' + f + '-normal.woff2')];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('planer-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => fetch(r).then(x => { if (x.ok) c.put(r, x.clone()); return x; }).catch(() => c.match(r, { ignoreSearch: true }).then(m => m || (r.mode === 'navigate' ? c.match('./') : Response.error())))));
});
