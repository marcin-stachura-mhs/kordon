/* 27.1.1-810e5c */
var NAME = 'kordon-27.1.1-810e5c', FILES = ["./","index.html","kordon.js","manifest.webmanifest","img/kokpit.png","icons/icon-120.png","icons/icon-152.png","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png"];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(NAME).then(function (c) {
    return Promise.all(FILES.map(function (f) {
      return fetch(new Request(f, { cache: 'reload' })).then(function (r) { if (!r.ok) throw new Error(f + ' ' + r.status); return c.put(f, r); });
    }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) {
    return Promise.all(k.map(function (n) { return n !== NAME && /^(kordon|latarnik)-/.test(n) ? caches.delete(n) : null; }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(NAME).then(function (c) {
    return c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true }).then(function (r) { return r || fetch(e.request); });
  }));
});
