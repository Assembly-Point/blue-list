/*
 * Role: the "Sécurité" section of Settings in the open app (https://bluelist.io/app/settings): delete all data,
 * or delete the account. Talks to /app/api/erase and /app/api/delete-account (workers/.../work/app.js).
 * Browser only, no bundler.
 */
(function () {
  'use strict';

  var section = document.getElementById('securitySettingsSection');
  if (!section || !window.__WORK__ || window.__WORK__.app !== 'app') return;
  section.hidden = false;

  var EN = /^en/i.test(document.documentElement.lang || '');
  var T = EN ? {
    word: 'delete', type: 'Type "delete"', cancel: 'Cancel', failed: 'Nothing was deleted. Try again.',
    data: { label: 'Delete all data', icon: 'trash', path: 'erase', warn: 'Cards, lists and settings are erased for good. Files in your Google Drive stay.' },
    account: { label: 'Delete my account', icon: 'user', path: 'delete-account', warn: 'Your account and everything in it are erased for good, and you are signed out. Files in your Google Drive stay.' }
  } : {
    word: 'supprimer', type: 'Écrire « supprimer »', cancel: 'Annuler', failed: 'Rien n’a été supprimé. Réessayez.',
    data: { label: 'Supprimer toutes les données', icon: 'trash', path: 'erase', warn: 'Cartes, listes et réglages sont effacés pour de bon. Les fichiers de votre Google Drive restent.' },
    account: { label: 'Supprimer mon compte', icon: 'user', path: 'delete-account', warn: 'Votre compte et tout son contenu sont effacés pour de bon, puis vous êtes déconnecté. Les fichiers de votre Google Drive restent.' }
  };

  var panel = document.getElementById('securityPanel');
  var notice = document.getElementById('securityNotice');

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function button(label, icon, cls) {
    var b = el('button', 'bk-btn' + (cls ? ' ' + cls : ''));
    b.type = 'button';
    if (icon) {
      var i = el('i', 'ti ti-' + icon);
      i.setAttribute('aria-hidden', 'true');
      b.append(i, ' ');
    }
    b.append(label);
    return b;
  }

  /** What this browser keeps for the account: unsent changes, offline copy, preferences. */
  function wipeBrowser() {
    var saves = window.WorkSaves;
    return Promise.resolve(saves && saves.wipeDevice()).then(function () {
      try { window.localStorage.clear(); window.sessionStorage.clear(); } catch (e) { /* storage refused: nothing kept */ }
    });
  }

  function erase(path) {
    return fetch('/app/api/' + path, {
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ confirm: 'supprimer' })
    }).then(function (res) {
      if (!res.ok) throw new Error('http-' + res.status);
      return wipeBrowser();
    }).then(function () { window.top.location.assign('/app/'); });
  }

  function row(action) {
    var box = el('div', 'bk-danger');
    var open = button(action.label, action.icon);
    var form = el('form', 'bk-confirm');
    form.hidden = true;
    var input = el('input', 'bk-input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.placeholder = T.type;
    input.setAttribute('aria-label', T.type);
    var go = button(action.label, action.icon, 'bk-btn--danger');
    go.type = 'submit';
    go.disabled = true;
    var cancel = button(T.cancel);
    var actions = el('div', 'bk-actions');
    actions.append(go, cancel);
    form.append(el('p', 'bk-warn', action.warn), input, actions);

    function toggle(show) {
      form.hidden = !show;
      open.hidden = show;
      input.value = '';
      go.disabled = true;
      notice.hidden = true;
      (show ? input : open).focus();
    }
    open.addEventListener('click', function () { toggle(true); });
    cancel.addEventListener('click', function () { toggle(false); });
    input.addEventListener('input', function () { go.disabled = input.value.trim().toLowerCase() !== T.word; });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (go.disabled) return;
      go.disabled = true;
      go.setAttribute('aria-busy', 'true');
      erase(action.path).catch(function () {
        go.disabled = false;
        go.removeAttribute('aria-busy');
        notice.textContent = T.failed;
        notice.dataset.kind = 'error';
        notice.hidden = false;
      });
    });
    box.append(open, form);
    return box;
  }

  panel.append(row(T.data), row(T.account));
})();
