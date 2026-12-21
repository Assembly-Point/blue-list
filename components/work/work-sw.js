/*
 * Role: service worker of the open app (bluelist.io/app). Keeps the pages, scripts and fonts that were loaded
 * once, so the app opens and works offline (data and edits come from the local copy, see work-saves.js).
 * Network first: online, the newest version is always used; the copy is only the fallback.
 * Also shows the notifications the server pushes (workers/.../work/notify) and opens their link on a click.
 */
'use strict';
var CACHE = 'bluelist-shell-v1';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()); });

function cacheable(url) {
  if (url.origin === self.location.origin) return url.pathname.indexOf('/app/') === 0 && url.pathname.indexOf('/app/api/') !== 0 && url.pathname.indexOf('/app/oauth/') !== 0;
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

/* ── notifications pushed by the server ──────────────────────────────────── */

self.addEventListener('push', function (event) {
  var note = {};
  try { note = event.data ? event.data.json() : {}; } catch (e) { /* an empty push still shows something */ }
  event.waitUntil(
    self.registration.showNotification(note.title || 'Blue List', {
      body: note.body || '',
      // The same subject replaces its older notification instead of stacking.
      tag: note.tag || undefined,
      icon: '/app/assets/icon.png',
      badge: '/app/assets/icon.png',
      data: { url: note.url || '/app/' }
    }).then(function () {
      // Open tabs refresh their bell.
      return self.clients.matchAll({ type: 'window' });
    }).then(function (tabs) {
      tabs.forEach(function (tab) { tab.postMessage({ type: 'bl-notification' }); });
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = new URL((event.notification.data && event.notification.data.url) || '/app/', self.location.origin);
  // Only this app is ever opened from a notification.
  if (target.origin !== self.location.origin || target.pathname.indexOf('/app/') !== 0) target = new URL('/app/', self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (tabs) {
      var open = tabs.filter(function (tab) { return new URL(tab.url).pathname.indexOf('/app/') === 0; })[0];
      if (!open) return self.clients.openWindow(target.href);
      return open.focus().then(function (tab) { return tab.navigate ? tab.navigate(target.href) : tab; });
    })
  );
});
