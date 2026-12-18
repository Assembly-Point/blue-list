/*
 * Open app only: the account's notifications in the header bell (notices.js). Loaded once in the top window by
 * work-account.js. Reads /app/api/notifications/inbox at start, when a push arrives (the service worker says so)
 * and when the tab comes back after a while; never on a timer, so an idle tab costs nothing.
 */
(function () {
  'use strict';
  var CFG = window.__WORK__ || {};
  if (CFG.app !== 'app' || window.WorkNotify) return;

  var API = '/app/api/notifications';
  var STALE_MS = 5 * 60 * 1000;
  var ICONS = { due: 'calendar-due', timer: 'hourglass', automation: 'bolt', digest: 'sun', test: 'bell' };
  var shown = {};
  var last = 0;

  function post(path, body) {
    return fetch(API + path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (res) { return res.ok ? res.json() : null; });
  }

  function markRead(id) {
    delete shown[id];
    if (window.TpNotices) window.TpNotices.remove('note:' + id);
    post('/read', { ids: [id] }).catch(function () { /* offline: it comes back unread next time */ });
  }

  function show(list) {
    var bell = window.TpNotices;
    if (!bell) return;
    var live = {};
    // Oldest first: the bell puts each new one on top.
    list.slice().reverse().forEach(function (item) {
      live[item.id] = true;
      if (shown[item.id]) return;
      shown[item.id] = true;
      bell.add({
        id: 'note:' + item.id,
        kind: 'info',
        icon: ICONS[item.kind] || 'bell',
        title: item.title,
        text: item.body,
        action: 'Ouvrir',
        run: function () {
          markRead(item.id);
          window.location.assign(item.url);
        },
        dismiss: function () { markRead(item.id); }
      });
    });
    // Read on another device: gone here too.
    Object.keys(shown).forEach(function (id) {
      if (live[id]) return;
      delete shown[id];
      bell.remove('note:' + id);
    });
  }

  function refresh() {
    last = Date.now();
    return fetch(API + '/inbox', { credentials: 'same-origin' }).then(function (res) { return res.ok ? res.json() : null; }).then(function (body) {
      if (body && body.items) show(body.items);
    }, function () { /* offline: the bell keeps what it has */ });
  }

  if (navigator.serviceWorker) {
    navigator.serviceWorker.addEventListener('message', function (event) {
      if (event.data && event.data.type === 'bl-notification') refresh();
    });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && Date.now() - last > STALE_MS) refresh();
  });

  window.WorkNotify = { refresh: refresh };
  refresh();
})();
