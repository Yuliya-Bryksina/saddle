// Keeps the app itself on the phone so it opens without signal. Map tiles are stored separately by the app.
const V = 'saddle-d35cce352088', FILES = ["app.css","app.js","fonts/barlow-400.woff2","fonts/barlow-400x.woff2","fonts/barlow-500.woff2","fonts/barlow-500i.woff2","fonts/barlow-500ix.woff2","fonts/barlow-500x.woff2","fonts/barlow-600.woff2","fonts/barlow-600x.woff2","fonts/barlow-700.woff2","fonts/barlow-700x.woff2","fonts/barlow-s-600.woff2","fonts/barlow-s-600x.woff2","fonts/barlow-s-700.woff2","fonts/barlow-s-700x.woff2","icon-180.png","icon-192.png","icon-512.png","./","manifest.webmanifest","maplibre-gl.css","maplibre-worker.js"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => e.data === 'go' && self.skipWaiting());
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async (c) => (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
