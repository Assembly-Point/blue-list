/*
 * Role: service worker of the open app (bluelist.io/app). Keeps the pages, scripts and fonts that were loaded
 * once, so the app opens and works offline (data and edits come from the local copy, see work-saves.js).
 * Network first: online, the newest version is always used; the copy is only the fallback.
 */
'use strict';
var CACHE = 'bluelist-shell-v1';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()); });

function cacheable(url) {
  if (url.origin === self.location.origin) return url.pathname.indexOf('/app/') === 0 && url.pathname.indexOf('/app/api/') !== 0;
  return /(^|\.)(jsdelivr\.net|googleapis\.com|gstatic\.com)$/.test(url.hostname);
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (!cacheable(url)) return;
  event.respondWith(
    fetch(req).then(function (res) {
      // Only a good answer is kept: a sign-in page (401) must never replace the app.
      if (res.ok || res.type === 'opaque') {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { return cache.put(req, copy); });
      }
      return res;
    }, function (err) {
      return caches.match(req, { ignoreSearch: false }).then(function (hit) {
        return hit || caches.match(req, { ignoreSearch: true }).then(function (loose) {
          if (loose) return loose;
          throw err;
        });
      });
    })
  );
});
