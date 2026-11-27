// Service worker: funcionamento offline (cache da interface). Lista gerada por tools/build.mjs.
importScripts('sw-assets.js');
const CACHE = 'orakion-' + self.ORAKION_VERSION;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(self.ORAKION_ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('orakion-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname === '/ws') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request).then((resp) => { const copy = resp.clone(); if (resp.ok) caches.open(CACHE).then((c) => c.put(e.request, copy)); return resp; })));
});
