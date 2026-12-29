const CACHE = 'impostor-pwa-003dc1a1b674';
const ASSETS = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
function matchCached(key) {
  return caches.open(CACHE).then(function (c) { return c.match(key); });
}
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) {
      return k.indexOf('impostor-pwa-') === 0 && k !== CACHE;
    }).map(function (k) {
      return caches.delete(k).catch(function () { return false; });
    }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(function (resp) {
      if (!resp.ok) return resp;
      var copy = resp.clone();
      return caches.open(CACHE).then(function (c) {
        return c.put('index.html', copy);
      }).catch(function () {
        // A cache-write failure must not discard a successful network response.
      }).then(function () {
        return resp;
      });
    }).catch(function () {
      return matchCached('index.html').then(function (hit) { return hit || matchCached('./'); });
    }));
    return;
  }
  e.respondWith(matchCached(e.request).then(function (hit) {
    if (hit) return hit;
    return fetch(e.request).then(function (resp) {
      if (!resp.ok) return resp;
      var copy = resp.clone();
      return caches.open(CACHE).then(function (c) {
        return c.put(e.request, copy);
      }).catch(function () {
        // A cache-write failure must not discard a successful network response.
      }).then(function () {
        return resp;
      });
    }).catch(function () { return Response.error(); });
  }));
});
