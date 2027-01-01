/* 27.1.1-317875 */
var NAME = 'kordon-27.1.1-317875', FILES = ["./","index.html","kordon.js","manifest.webmanifest","img/kokpit.png","img/oryginal-1.jpg","icons/icon-120.png","icons/icon-152.png","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png"], SIZE = [2992,2992,619203,651,29904,28124,7574,11112,13934,15656,52216], TOTAL = 784358, got = 0, told = 0;
/* postep pobierania dla otwartych okien gry; zapis plikow od niego nie zalezy */
function add(n) {
  got += n; var p = Math.min(1, got / TOTAL); if (p - told < 0.02 && p < 1) return; told = p;
  self.clients.matchAll({ includeUncontrolled: true, type: 'window' }).then(function (a) { a.forEach(function (c) { c.postMessage({ kordon: 'load', p: p }); }); })['catch'](function () {});
}
function count(r, size) { /* liczy bajty w kopii odpowiedzi; reszte dolicza na koncu */
  var n = 0, k = null; function done() { if (n < size) { add(size - n); n = size; } }
  try { if (r.body && r.body.getReader) k = r.clone().body.getReader(); } catch (e) { k = null; }
  function next() { k.read().then(function (q) { if (q.done) return; var m = Math.min(q.value.length, size - n); n += m; if (m > 0) add(m); next(); })['catch'](function () {}); }
  if (k) next(); return done;
}
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(NAME).then(function (c) {
    return Promise.all(FILES.map(function (f, i) {
      return fetch(new Request(f, { cache: 'reload' })).then(function (r) { if (!r.ok) throw new Error(f + ' ' + r.status); var done = count(r, SIZE[i]); return c.put(f, r).then(done); });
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
