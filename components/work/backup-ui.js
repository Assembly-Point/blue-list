/*
 * Role: the Google save page of the open app (https://bluelist.io/app/backup).
 * Shows whether Google is connected, lets the person switch the Drive backup, the Google Sheet and the automatic
 * saving on or off, save right now, restore from Drive, export a JSON file or disconnect. Nothing here is needed
 * to use the app: the board lives in the app and these saves are copies in the person's own Drive.
 * Talks to /app/api/google/* (see workers/trello-sheet-sync/src/work/app.js). Browser only, no bundler.
 */
(function () {
  'use strict';

  var API = '/app/api/';

  /* ── text (French first, English when the page asks for it) ───────────── */
  var TEXT = {
    fr: {
      back: 'Blue List',
      title: 'Sauvegarde Google',
      connect: 'Connecter Google Drive',
      reconnect: 'Reconnecter Google Drive',
      account: 'Compte',
      drive: 'Copie dans Google Drive',
      sheet: 'Feuille Google Sheets',
      autosave: 'Sauvegarde automatique',
      saveNow: 'Sauvegarder maintenant',
      restore: 'Restaurer depuis Drive',
      restoreConfirm: 'Confirmer la restauration',
      exportJson: 'Exporter (JSON)',
      disconnect: 'Déconnecter',
      open: 'Ouvrir',
      never: 'Jamais sauvegardée',
      savedAt: 'Sauvegardée le ',
      saving: 'Sauvegarde…',
      saved: 'Sauvegarde terminée.',
      restored: 'Tableau restauré.',
      connected: 'Google Drive est connecté.',
      loading: 'Chargement…',
      errors: {
        declined: 'L’accès à Google Drive a été refusé.',
        connect: 'La connexion à Google Drive a échoué. Réessayez.',
        unconfigured: 'La connexion Google n’est pas configurée.',
        revoked: 'L’accès à Google Drive a été retiré. Reconnectez-vous.',
        failed: 'La dernière sauvegarde a échoué. Elle sera retentée.',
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
      back: 'Blue List',
      title: 'Google backup',
      connect: 'Connect Google Drive',
      reconnect: 'Reconnect Google Drive',
      account: 'Account',
      drive: 'Copy in Google Drive',
      sheet: 'Google Sheet',
      autosave: 'Automatic saving',
      saveNow: 'Save now',
      restore: 'Restore from Drive',
      restoreConfirm: 'Confirm restore',
      exportJson: 'Export (JSON)',
      disconnect: 'Disconnect',
      open: 'Open',
      never: 'Never saved',
      savedAt: 'Saved on ',
      saving: 'Saving…',
      saved: 'Saved.',
      restored: 'Board restored.',
      connected: 'Google Drive is connected.',
      loading: 'Loading…',
      errors: {
        declined: 'Access to Google Drive was declined.',
        connect: 'Connecting to Google Drive failed. Try again.',
        unconfigured: 'Google sign-in is not configured.',
        revoked: 'Access to Google Drive was removed. Connect again.',
        failed: 'The last save failed. It will be retried.',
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
  document.documentElement.lang = language;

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

  function formatTime(iso) {
    var date = new Date(iso);
    return isNaN(date.getTime()) ? '' : date.toLocaleString(language === 'en' ? 'en-CA' : 'fr-CA', { dateStyle: 'medium', timeStyle: 'short' });
  }

  /** The line under a save: when it last ran (a data readout) and the link to the file. */
  function statusLine(save) {
    var parts = [];
    parts.push(el('span', { text: save.savedAt ? T.savedAt + formatTime(save.savedAt) : T.never }));
    if (save.url) {
      parts.push(el('span', { text: ' · ' }));
      parts.push(el('a', { href: save.url, target: '_blank', rel: 'noopener', text: T.open }));
    }
    return parts;
  }

  /* ── render ───────────────────────────────────────────────────────────── */

  function switchRow(label, checked, save, onToggle) {
    var button = el('button', { type: 'button', class: 'bk-switch', role: 'switch', 'aria-checked': String(checked), 'aria-label': label, onclick: onToggle });
    return el('div', { class: 'bk-row' }, [el('span', { class: 'bk-name', text: label }), button, save ? el('span', { class: 'bk-status' }, statusLine(save)) : null]);
  }

  function actionButton(label, onclick, modifier) {
    return el('button', { type: 'button', class: 'bk-btn' + (modifier ? ' bk-btn--' + modifier : ''), onclick: onclick, text: label });
  }

  function render() {
    panel.replaceChildren();
    if (!state) return;
    var exportLink = el('a', { class: 'bk-btn', href: API + 'export', text: T.exportJson });
    if (!state.connected) {
      panel.appendChild(el('div', { class: 'bk-actions' }, [el('a', { class: 'bk-btn bk-btn--primary', href: API + 'auth/google/connect', text: T.connect }), exportLink]));
      return;
    }
    if (state.email) panel.appendChild(el('div', { class: 'bk-account', text: T.account + (language === 'fr' ? '\u00a0: ' : ': ') + state.email }));
    if (state.error === 'revoked') {
      panel.appendChild(el('div', { class: 'bk-actions' }, [el('a', { class: 'bk-btn bk-btn--primary', href: API + 'auth/google/connect', text: T.reconnect })]));
    }
    panel.appendChild(switchRow(T.drive, state.drive.on, state.drive, function () { configure({ drive: !state.drive.on }); }));
    panel.appendChild(switchRow(T.sheet, state.sheet.on, state.sheet, function () { configure({ sheet: !state.sheet.on }); }));
    panel.appendChild(switchRow(T.autosave, state.autosave, null, function () { configure({ autosave: !state.autosave }); }));

    var armed = Date.now() < restoreArmedUntil;
    var canSave = (state.drive.on || state.sheet.on) && state.error !== 'revoked';
    var saveButton = actionButton(T.saveNow, saveNow, 'primary');
    saveButton.disabled = !canSave;
    var restoreButton = actionButton(armed ? T.restoreConfirm : T.restore, restore, armed ? 'danger' : '');
    restoreButton.disabled = !state.drive.url;
    panel.appendChild(el('div', { class: 'bk-actions' }, [saveButton, restoreButton, exportLink, actionButton(T.disconnect, disconnect)]));
    if (state.error && state.error !== 'revoked') say(errorText(state.error), 'error');
    else if (state.error === 'revoked') say(errorText('revoked'), 'error');
  }

  /* ── actions ──────────────────────────────────────────────────────────── */

  function run(promise, button, busyText) {
    var original = button && button.textContent;
    if (button) {
      button.setAttribute('aria-busy', 'true');
      button.disabled = true;
      if (busyText) button.textContent = busyText;
    }
    return promise.then(
      function (result) {
        return result;
      },
      function (err) {
        if (err && err.message !== 'signed_out') say(errorText(err.code), 'error');
        throw err;
      }
    ).finally(function () {
      if (button) {
        button.removeAttribute('aria-busy');
        button.disabled = false;
        button.textContent = original;
      }
    });
  }

  function configure(change) {
    say('');
    call('google/config', 'POST', change).then(function (next) {
      state = Object.assign({ configured: state.configured }, next);
      render();
    }, function (err) {
      if (err && err.message !== 'signed_out') say(errorText(err.code), 'error');
    });
  }

  function saveNow(event) {
    say('');
    run(call('google/save', 'POST'), event.currentTarget, T.saving).then(function (next) {
      state = Object.assign({ configured: state.configured }, next);
      render();
      say(next.error ? errorText(next.error) : T.saved, next.error ? 'error' : 'info');
    }, function () { /* run() already showed the error */ });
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
      state = { configured: state.configured, connected: false };
      render();
    }, function () { /* run() already showed the error */ });
  }

  /* ── start ────────────────────────────────────────────────────────────── */

  document.querySelectorAll('[data-text]').forEach(function (node) {
    node.textContent = T[node.getAttribute('data-text')];
  });
  document.title = T.title + ' · Blue List';

  // The page the person comes back to from Google says how it went; the address is cleaned so a refresh does not repeat it.
  if (query.get('connected')) say(T.connected);
  if (query.get('error')) say(errorText(query.get('error')), 'error');
  if (query.has('connected') || query.has('error')) {
    query.delete('connected');
    query.delete('error');
    history.replaceState(null, '', window.location.pathname + (query.toString() ? '?' + query : ''));
  }

  panel.textContent = T.loading;
  call('google').then(function (data) {
    state = data;
    render();
  }, function (err) {
    if (err && err.message !== 'signed_out') {
      panel.textContent = '';
      say(errorText('load'), 'error');
    }
  });
})();
