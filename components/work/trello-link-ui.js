/*
 * Role: the "Synchronisation Trello" section of Settings in the open app (https://bluelist.io/app/settings).
 * Optional: connect Trello, pick one board, and cards stay the same on both sides. Talks to /app/api/trello-link/*
 * (workers/trello-sheet-sync/src/work/trello-routes.js). Browser only, no bundler.
 */
(function () {
  'use strict';

  var API = '/app/api/trello-link';
  // The public key of the Power-Up (blue-list.config.json via brand.js). Trello only returns to origins allowed for it.
  var KEY = (window.PriorityBrand && window.PriorityBrand.trelloAppKey) || '';
  var section = document.getElementById('trello-sync');
  if (!section || !window.__WORK__ || window.__WORK__.app !== 'app') return;
  section.hidden = false;

  var EN = /^en/i.test(document.documentElement.lang || '');
  var T = EN ? {
    connect: 'Connect Trello', pick: 'Board to sync', choose: 'Choose a board…', sync: 'Sync now', off: 'Disconnect',
    never: 'Not synced yet', loading: 'Loading…', last: 'Last sync',
    note: 'Titles, descriptions, dates, lists, labels and completion go both ways. Priorities are only copied from Trello.',
    errors: { revoked: 'Trello access was withdrawn. Connect again.', board_missing: 'This Trello board can no longer be reached.', failed: 'The sync failed. It will be retried.', bad_token: 'Trello did not give access.' }
  } : {
    connect: 'Connecter Trello', pick: 'Tableau à synchroniser', choose: 'Choisir un tableau…', sync: 'Synchroniser', off: 'Déconnecter',
    never: 'Pas encore synchronisé', loading: 'Chargement…', last: 'Dernière synchronisation',
    note: 'Titres, descriptions, dates, listes, étiquettes et état terminé vont dans les deux sens. Les priorités sont seulement copiées depuis Trello.',
    errors: { revoked: 'L’accès à Trello a été retiré. Connectez de nouveau.', board_missing: 'Ce tableau Trello n’est plus accessible.', failed: 'La synchronisation a échoué. Nouvel essai automatique.', bad_token: 'Trello n’a pas donné l’accès.' }
  };

  var panel = document.getElementById('trelloPanel');
  var notice = document.getElementById('trelloNotice');

  function say(code) {
    notice.hidden = !code;
    notice.dataset.kind = code ? 'error' : '';
    notice.textContent = code ? T.errors[code] || T.errors.failed : '';
  }

  function call(path, body) {
    return fetch(API + path, {
      method: body ? 'POST' : 'GET', credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(data.error || 'failed');
        return data;
      });
    });
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function fill(node, icon, label) {
    var i = el('i', 'ti ti-' + icon);
    i.setAttribute('aria-hidden', 'true');
    node.append(i, ' ' + label);
    return node;
  }

  function button(label, icon, path) {
    var b = fill(el('button', 'bk-btn'), icon, label);
    b.type = 'button';
    b.addEventListener('click', function () {
      b.disabled = true;
      say('');
      call(path, {}).then(render, function (err) { b.disabled = false; say(err.message); });
    });
    return b;
  }

  function authorizeUrl() {
    return 'https://trello.com/1/authorize?' + new URLSearchParams({
      key: KEY, name: 'Blue List', scope: 'read,write', expiration: 'never', response_type: 'token',
      callback_method: 'fragment', return_url: window.location.origin + '/app/settings?section=trello'
    });
  }

  function render(state) {
    panel.textContent = '';
    say(state.error || '');
    panel.append(el('p', 'bk-account', T.note));
    var row = el('div', 'bk-actions');
    panel.append(row);
    if (!state.linked || state.error === 'revoked') {
      var link = fill(el('a', 'bk-btn'), 'brand-trello', T.connect);
      link.href = authorizeUrl();
      link.target = '_top';
      row.append(link);
      return;
    }
    var select = el('select', 'bk-select');
    select.setAttribute('aria-label', T.pick);
    select.append(new Option(state.boardName || T.choose, state.boardId || ''));
    call('/boards').then(function (data) {
      select.textContent = '';
      if (!state.boardId) select.append(new Option(T.choose, ''));
      data.boards.forEach(function (b) { select.append(new Option(b.name, b.id, false, b.id === state.boardId)); });
    }, function (err) { say(err.message); });
    select.addEventListener('change', function () {
      if (!select.value) return;
      select.disabled = true;
      call('/board', { boardId: select.value }).then(render, function (err) { select.disabled = false; say(err.message); });
    });
    row.append(select);
    if (state.boardId) row.append(button(T.sync, 'refresh', '/sync'));
    row.append(button(T.off, 'unlink', '/disconnect'));
    var when = state.syncedAt ? T.last + ' : ' + new Date(state.syncedAt).toLocaleString(EN ? 'en-CA' : 'fr-CA') : T.never;
    panel.append(el('p', 'bk-account', when));
  }

  // Trello returns here with #token=... (or #error=...): hand it to the server and clean the address.
  var hash = new URLSearchParams(window.location.hash.slice(1));
  var token = hash.get('token');
  var refused = hash.has('error');
  if (token || refused) history.replaceState(null, '', window.location.pathname + window.location.search);
  if (token || refused || /section=trello/.test(window.location.search)) section.open = true;

  panel.textContent = T.loading;
  (token ? call('/token', { token: token }) : call('')).then(function (state) {
    render(state);
    if (refused) say('bad_token');
  }, function (err) {
    panel.textContent = '';
    say(err.message);
  });
})();
