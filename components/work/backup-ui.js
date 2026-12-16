/*
 * Role: the Google Drive part of the Sauvegardes section of Settings in the open app (https://bluelist.io/app/settings#sauvegardes).
 * Once Google is connected the board is saved to Drive by itself after every change. The section shows where, whether the
 * copy is up to date, switches the Google Sheet on or off, restores, exports or disconnects. Nothing here is needed
 * to use the app: the board lives in the app and these saves are copies in the person's own Drive.
 * Talks to /app/api/google/* (see workers/trello-sheet-sync/src/work/app.js). Browser only, no bundler.
 */
(function () {
  'use strict';

  var API = '/app/api/';
  var section = document.getElementById('sauvegardes');
  // Only the open app (bluelist.io/app) saves to Drive.
  if (!section || !window.__WORK__ || window.__WORK__.app !== 'app') return;
  section.hidden = false;
  if (window.location.hash === '#sauvegardes') {
    section.open = true;
    // The sections above fill in after this runs, so the scroll waits for them.
    setTimeout(function () { section.scrollIntoView(); }, 600);
  }

  /* ── text (French first, English when the page asks for it) ───────────── */
  var TEXT = {
    fr: {
      connect: 'Connecter Google Drive',
      reconnect: 'Reconnecter',
      retry: 'Réessayer',
      drive: 'Mon Drive › Blue List',
      full: 'Copie complète (Blue List.json)',
      cards: 'Une fiche par carte (cartes/)',
      images: 'Images (images/)',
      sheet: 'Feuille Google Sheets',
      restore: 'Restaurer',
      restoreConfirm: 'Confirmer la restauration',
      exportJson: 'Exporter (JSON)',
      disconnect: 'Déconnecter',
      open: 'Ouvrir',
      upToDate: 'Sauvegarde continue, à jour',
      saving: 'Sauvegarde en cours…',
      restored: 'Tableau restauré.',
      loading: 'Chargement…',
      errors: {
        declined: 'L’accès à Google Drive a été refusé.',
        connect: 'La connexion à Google Drive a échoué. Réessayez.',
        unconfigured: 'La connexion Google n’est pas configurée.',
        revoked: 'L’accès à Google Drive a été retiré.',
        failed: 'La dernière sauvegarde a échoué. Nouvel essai automatique.',
        load: 'Impossible de charger l’état de la sauvegarde.',
        action: 'L’action a échoué. Réessayez.',
        no_backup: 'Aucune copie dans Drive à restaurer.',
        backup_missing: 'La copie n’existe plus dans Drive.',
        not_a_backup: 'Ce fichier n’est pas une copie de Blue List.',
        backup_version: 'Cette copie vient d’une autre version de Blue List.',
        backup_other_account: 'Cette copie appartient à un autre compte.',
        backup_too_large: 'Cette copie est trop grande.',
        restore_failed: 'La restauration a échoué.',
      },
    },
    en: {
      connect: 'Connect Google Drive',
      reconnect: 'Reconnect',
      retry: 'Retry',
      drive: 'My Drive › Blue List',
      full: 'Full copy (Blue List.json)',
      cards: 'One file per card (cartes/)',
      images: 'Pictures (images/)',
      sheet: 'Google Sheet',
      restore: 'Restore',
      restoreConfirm: 'Confirm restore',
      exportJson: 'Export (JSON)',
      disconnect: 'Disconnect',
      open: 'Open',
      upToDate: 'Saving continuously, up to date',
      saving: 'Saving…',
      restored: 'Board restored.',
      loading: 'Loading…',
      errors: {
        declined: 'Access to Google Drive was declined.',
        connect: 'Connecting to Google Drive failed. Try again.',
        unconfigured: 'Google sign-in is not configured.',
        revoked: 'Access to Google Drive was removed.',
        failed: 'The last save failed. It will be retried automatically.',
        load: 'Could not load the backup status.',
        action: 'The action failed. Try again.',
        no_backup: 'There is no copy in Drive to restore.',
        backup_missing: 'The copy no longer exists in Drive.',
        not_a_backup: 'That file is not a Blue List copy.',
        backup_version: 'That copy comes from another version of Blue List.',
        backup_other_account: 'That copy belongs to another account.',
        backup_too_large: 'That copy is too large.',
        restore_failed: 'The restore failed.',
      },
    },
  };

  var query = new URLSearchParams(window.location.search);
  // French first, like the rest of the app; English only when the address asks for it (?lang=en).
  var language = query.get('lang') === 'en' ? 'en' : 'fr';
  var T = TEXT[language];

  var panel = document.getElementById('panel');
  var notice = document.getElementById('notice');
  var state = null;
  var restoreArmedUntil = 0;

  /* ── small helpers ────────────────────────────────────────────────────── */

  /** Builds an element with attributes and children in one call, so the render code reads top to bottom. */
  function el(tag, attributes, children) {
    var node = document.createElement(tag);
    Object.keys(attributes || {}).forEach(function (name) {
      if (name === 'text') node.textContent = attributes[name];
      else if (name === 'onclick') node.addEventListener('click', attributes[name]);
      else node.setAttribute(name, attributes[name]);
    });
    (children || []).forEach(function (child) {
      if (child) node.appendChild(child);
    });
    return node;
  }

  function say(message, kind) {
    notice.hidden = !message;
    notice.textContent = message || '';
    notice.setAttribute('data-kind', kind || 'info');
  }

  function errorText(code) {
    return T.errors[code] || T.errors.action;
  }

  /** A JSON call to the Worker. Sends the user back to sign in when the session has ended. */
  function call(path, method, body) {
    return fetch(API + path, {
      method: method || 'GET',
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (res) {
      if (res.status === 401) {
        window.location.assign('/app/');
        throw new Error('signed_out');
      }
      return res.json().then(function (data) {
        if (!res.ok) throw Object.assign(new Error((data && data.error) || 'action'), { code: (data && data.error) || 'action' });
        return data;
      });
    });
  }

  /** "il y a 2 minutes": how fresh the copy is. */
  function ago(iso) {
    var seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
    if (isNaN(seconds)) return '';
    var format = new Intl.RelativeTimeFormat(language === 'en' ? 'en-CA' : 'fr-CA', { numeric: 'auto' });
    if (seconds > -60) return format.format(0, 'second');
    if (seconds > -3600) return format.format(Math.round(seconds / 60), 'minute');
    if (seconds > -86400) return format.format(Math.round(seconds / 3600), 'hour');
    return format.format(Math.round(seconds / 86400), 'day');
  }

  /* ── render ───────────────────────────────────────────────────────────── */

  function icon(name) {
    return el('i', { class: 'ti ti-' + name, 'aria-hidden': 'true' });
  }

  function button(tag, iconName, label, attributes, modifier) {
    attributes.class = 'bk-btn' + (modifier ? ' bk-btn--' + modifier : '');
    if (tag === 'button') attributes.type = 'button';
    return el(tag, attributes, [icon(iconName), el('span', { text: label })]);
  }

  /** One copy: icon, name, link to the file and, for the optional one, its switch. Each in its own column. */
  function fileRow(iconName, label, url, toggle) {
    var link = url
      ? el('a', { class: 'bk-open', href: url, target: '_blank', rel: 'noopener' }, [el('span', { text: T.open }), icon('external-link')])
      : el('span');
    return el('div', { class: 'bk-row' }, [icon(iconName), el('span', { class: 'bk-name', text: label }), link, toggle || el('span')]);
  }

  /** Where the files are: the folder, then what is inside it. */
  function files(folderUrl, sheetUrl, sheetSwitch) {
    return el('div', { class: 'bk-files' }, [
      fileRow('folder', T.drive, folderUrl),
      fileRow('database', T.full, ''),
      fileRow('file-text', T.cards, ''),
      fileRow('photo', T.images, ''),
      fileRow('table', T.sheet, sheetUrl, sheetSwitch),
    ]);
  }

  /** The one line that matters: is the copy up to date? */
  function statusBar() {
    var kind = 'ok';
    var text = T.upToDate;
    var action = null;
    if (state.error === 'revoked') {
      kind = 'error';
      text = errorText('revoked');
      action = button('a', 'plug-connected', T.reconnect, { href: API + 'auth/google/connect', target: '_top' }, 'primary');
    } else if (state.error) {
      kind = 'error';
      text = errorText(state.error);
      action = button('button', 'refresh', T.retry, { onclick: saveNow }, 'primary');
    } else if (state.pending || !state.drive.savedAt) {
      kind = 'busy';
      text = T.saving;
    } else {
      text += ' · ' + ago(state.drive.savedAt);
    }
    return el('div', { class: 'bk-state', 'data-kind': kind }, [el('span', { class: 'bk-dot' }), el('span', { class: 'bk-state-text', text: text }), action]);
  }

  function render() {
    panel.replaceChildren();
    if (!state) return;
    var exportLink = button('a', 'download', T.exportJson, { href: API + 'export' });
    if (!state.connected) {
      var connect = button('a', 'brand-google-drive', T.connect, { href: API + 'auth/google/connect', target: '_top' }, 'primary');
      panel.appendChild(files('', ''));
      panel.appendChild(el('div', { class: 'bk-actions' }, [connect, exportLink]));
      return;
    }
    panel.appendChild(statusBar());
    var sheetSwitch = el('button', {
      type: 'button', class: 'bk-switch', role: 'switch', 'aria-checked': String(state.sheet.on), 'aria-label': T.sheet,
      onclick: function () { configure({ sheet: !state.sheet.on }); },
    });
    panel.appendChild(files(state.drive.url, state.sheet.on ? state.sheet.url : '', sheetSwitch));
    var armed = Date.now() < restoreArmedUntil;
    var restoreButton = button('button', 'history', armed ? T.restoreConfirm : T.restore, { onclick: restore }, armed ? 'danger' : '');
    restoreButton.disabled = !state.drive.url;
    var disconnectButton = button('button', 'plug-connected-x', T.disconnect, { onclick: disconnect });
    panel.appendChild(el('div', { class: 'bk-actions' }, [restoreButton, exportLink, disconnectButton]));
    if (state.email) panel.appendChild(el('div', { class: 'bk-account', text: state.email }));
  }

  function apply(next) {
    state = Object.assign({ configured: state && state.configured }, next);
    render();
  }

  /* ── actions ──────────────────────────────────────────────────────────── */

  function run(promise, control) {
    if (control) {
      control.setAttribute('aria-busy', 'true');
      control.disabled = true;
    }
    return promise.catch(function (err) {
      if (err && err.message !== 'signed_out') say(errorText(err.code), 'error');
      throw err;
    }).finally(function () {
      if (control) {
        control.removeAttribute('aria-busy');
        control.disabled = false;
      }
    });
  }

  function alreadyShown() { /* run() showed the error */ }

  function configure(change) {
    say('');
    run(call('google/config', 'POST', change)).then(apply, alreadyShown);
  }

  function saveNow(event) {
    say('');
    run(call('google/save', 'POST'), event.currentTarget).then(apply, alreadyShown);
  }

  function restore(event) {
    // Two clicks: restoring replaces the board, so the first click only arms the button for a few seconds.
    if (Date.now() >= restoreArmedUntil) {
      restoreArmedUntil = Date.now() + 5000;
      render();
      setTimeout(render, 5100);
      return;
    }
    restoreArmedUntil = 0;
    say('');
    run(call('google/restore', 'POST'), event.currentTarget).then(function () {
      render();
      say(T.restored);
    }, function () { render(); });
  }

  function disconnect(event) {
    say('');
    run(call('google/disconnect', 'POST'), event.currentTarget).then(function () {
      apply({ connected: false });
    }, alreadyShown);
  }

  /** Keeps the status true while the page is open. Skipped while a control has the focus, which a redraw would drop. */
  function refresh() {
    if (document.hidden || !state || !state.connected || panel.contains(document.activeElement)) return;
    call('google').then(apply, function () { /* the next tick tries again */ });
  }

  /* ── start ────────────────────────────────────────────────────────────── */

  // The page the person comes back to from Google says what went wrong; the address is cleaned so a refresh does not repeat it.
  if (query.get('error')) say(errorText(query.get('error')), 'error');
  if (query.has('connected') || query.has('error')) {
    query.delete('connected');
    query.delete('error');
    history.replaceState(null, '', window.location.pathname + (query.toString() ? '?' + query : '') + window.location.hash);
  }

  panel.textContent = T.loading;
  call('google').then(function (data) {
    apply(data);
    setInterval(refresh, 30000);
  }, function (err) {
    if (err && err.message !== 'signed_out') {
      panel.textContent = '';
      say(errorText('load'), 'error');
    }
  });
})();
