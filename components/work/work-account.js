/*
 * Open app only: the account circle at the top right, with Google-style account switching.
 * view-tabs.js calls WorkAccount.mount(parent) to seat it in the tab strip; a page without one gets it pinned.
 */
(function () {
  'use strict';
  var CFG = window.__WORK__ || {};
  if (CFG.app !== 'app' || !CFG.user) return;

  var BASE = '/app/';
  var API = BASE + 'api/auth/';
  var TOP = window;
  try { void window.top.document; TOP = window.top; } catch (e) { /* cross-origin frame */ }

  var TEXT = {
    account: 'Compte', profile: 'Mon profil', backup: 'Sauvegarde Google', add: 'Ajouter un compte',
    signOut: 'Se déconnecter', signOutAll: 'Se déconnecter de tous les comptes', failed: 'Impossible de changer de compte. Réessayez.',
  };

  var CSS =
    '.wk-acct{position:relative;display:flex;align-items:center;margin-left:4px;font:14px var(--tp-font,Lexend,system-ui,sans-serif)}' +
    '.wk-acct.is-floating{position:fixed;right:12px;top:11px;z-index:2147481000}' +
    '.wk-avatar{flex:none;border-radius:50%;background:#0b4fb3;color:#fff;font-weight:600;overflow:hidden;display:flex;align-items:center;justify-content:center;width:32px;height:32px}' +
    '.wk-avatar img{width:100%;height:100%;object-fit:cover}' +
    '.wk-acct-btn{width:var(--vt-btn,32px);height:var(--vt-btn,32px);border:1px solid rgba(128,128,128,.4);font:600 14px var(--tp-font,Lexend,system-ui,sans-serif);cursor:pointer;padding:0}' +
    '.wk-acct-btn:hover{background:#0a3f8f}' +
    '.wk-acct-menu{position:fixed;font:14px var(--tp-font,Lexend,system-ui,sans-serif);z-index:2147482000;width:300px;max-width:calc(100vw - 16px);max-height:calc(100vh - 72px);overflow-y:auto;background:#fff;color:#172b4d;border-radius:12px;box-shadow:0 8px 24px rgba(9,30,66,.3)}' +
    '.wk-acct-menu[hidden]{display:none}' +
    '.wk-acct-menu a,.wk-acct-menu button{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;text-align:left;padding:10px 16px;border:0;background:none;color:inherit;font:inherit;text-decoration:none;cursor:pointer}' +
    '.wk-acct-menu i{font-size:18px;width:32px;text-align:center;flex:none}' +
    '.wk-acct-menu a:hover,.wk-acct-menu button:hover{background:#f1f2f4}' +
    '.wk-acct-who{display:flex;align-items:center;gap:12px;padding:14px 16px}' +
    '.wk-acct-id{display:flex;flex-direction:column;min-width:0;overflow-wrap:anywhere}' +
    '.wk-acct-id b{font-weight:600}.wk-acct-id small{font-size:12px;opacity:.7}' +
    '.wk-acct-group{border-top:1px solid #dfe1e6;padding:4px 0}' +
    'html[data-color-mode="dark"] .wk-acct-menu{background:#22272b;color:#dfe6ee}' +
    'html[data-color-mode="dark"] .wk-acct-group{border-top-color:#38414a}' +
    'html[data-color-mode="dark"] .wk-acct-menu a:hover,html[data-color-mode="dark"] .wk-acct-menu button:hover{background:#2c333a}';

  function node(doc, tag, className, text) {
    var el = doc.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function avatar(doc, tag, user, className) {
    var el = node(doc, tag, 'wk-avatar' + (className ? ' ' + className : ''));
    if (user.picture) {
      var photo = doc.createElement('img');
      photo.src = user.picture;
      photo.alt = '';
      photo.referrerPolicy = 'no-referrer';
      el.appendChild(photo);
    } else {
      el.textContent = String(user.name || user.email || '?').charAt(0).toUpperCase();
    }
    return el;
  }

  function identity(doc, user) {
    var id = node(doc, 'span', 'wk-acct-id');
    if (user.name) id.appendChild(node(doc, 'b', '', user.name));
    id.appendChild(node(doc, 'small', '', user.email || ''));
    return id;
  }

  function item(doc, tag, icon, label) {
    var el = node(doc, tag);
    var i = node(doc, 'i', 'ti ti-' + icon);
    i.setAttribute('aria-hidden', 'true');
    el.appendChild(i);
    el.appendChild(doc.createTextNode(label));
    if (tag === 'a') el.target = '_top';
    else el.type = 'button';
    return el;
  }

  function group(doc) {
    return node(doc, 'div', 'wk-acct-group');
  }

  /** The offline copy of the pages carries the identity: drop it before the account changes. */
  function dropShell() {
    return window.caches ? window.caches.delete('bluelist-shell-v1').catch(function () {}) : Promise.resolve();
  }

  function post(route, body) {
    return fetch(API + route, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(function (res) {
      if (!res.ok) throw new Error('http-' + res.status);
      return res.json();
    });
  }

  /** Reloads on the new account. A card address belongs to the old board, so it lands on the dashboard. */
  function reload() {
    dropShell().then(function () { TOP.location.assign(BASE); });
  }

  function failed() {
    TOP.alert(TEXT.failed);
  }

  function signOut(all) {
    var saves = window.WorkSaves;
    var cleared = saves ? saves.clearPrivate() : dropShell();
    cleared.then(function () { return post('logout', all ? { all: true } : {}); }).then(reload, failed);
  }

  function mount(parent) {
    var doc = parent ? parent.ownerDocument : document;
    if (doc.getElementById('wk-acct')) return;
    var style = node(doc, 'style');
    style.textContent = CSS;
    doc.head.appendChild(style);
    var box = node(doc, 'div', parent ? 'wk-acct' : 'wk-acct is-floating');
    box.id = 'wk-acct';
    // Save status (this device, cloud) sits left of the account button.
    if (window.WorkSaves) box.appendChild(window.WorkSaves.chip(doc));
    // Notification bell (notices.js fills the slot, now or when it loads).
    box.appendChild(node(doc, 'span', 'tp-bell-slot'));
    if (window.TpNotices) window.TpNotices.mount(box.lastChild);
    // The account's notifications fill that bell (work-notify.js, loaded once in the top window).
    if (!TOP.WorkNotify && !TOP.document.getElementById('wk-notify-js')) {
      var feed = TOP.document.createElement('script');
      feed.id = 'wk-notify-js';
      feed.src = BASE + 'components/work/work-notify.js';
      TOP.document.head.appendChild(feed);
    }
    var button = avatar(doc, 'button', CFG.user, 'wk-acct-btn');
    button.type = 'button';
    button.setAttribute('aria-label', TEXT.account);
    button.setAttribute('aria-expanded', 'false');

    var menu = node(doc, 'div', 'wk-acct-menu');
    menu.hidden = true;
    var who = node(doc, 'div', 'wk-acct-who');
    who.appendChild(avatar(doc, 'span', CFG.user));
    who.appendChild(identity(doc, CFG.user));
    var links = group(doc);
    var profile = item(doc, 'a', 'user', TEXT.profile);
    profile.href = BASE + 'settings#profileSettingsSection';
    var backup = item(doc, 'a', 'brand-google-drive', TEXT.backup);
    backup.href = BASE + 'settings?section=saves#sauvegardes';
    links.appendChild(profile);
    links.appendChild(backup);
    var others = group(doc);
    var add = item(doc, 'a', 'user-plus', TEXT.add);
    add.href = API + 'google/add';
    others.appendChild(add);
    var exits = group(doc);
    var out = item(doc, 'button', 'logout', TEXT.signOut);
    out.addEventListener('click', function () { signOut(false); });
    var outAll = item(doc, 'button', 'door', TEXT.signOutAll);
    outAll.hidden = true;
    outAll.style.display = 'none';
    outAll.addEventListener('click', function () { signOut(true); });
    exits.appendChild(out);
    exits.appendChild(outAll);
    [who, links, others, exits].forEach(function (part) { menu.appendChild(part); });

    function showAccounts(accounts) {
      Array.prototype.forEach.call(others.querySelectorAll('[data-account]'), function (el) { el.remove(); });
      var rest = accounts.filter(function (a) { return !a.active; });
      rest.forEach(function (account) {
        var row = node(doc, 'button');
        row.type = 'button';
        row.setAttribute('data-account', account.email);
        row.appendChild(avatar(doc, 'span', account));
        row.appendChild(identity(doc, account));
        row.addEventListener('click', function () {
          post('switch', { email: account.email }).then(reload, failed);
        });
        others.insertBefore(row, add);
      });
      outAll.hidden = !rest.length;
      outAll.style.display = rest.length ? '' : 'none';
    }

    function setOpen(open) {
      menu.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      if (!open) return;
      // Fixed on the body: the tab strip and table headers would cover it otherwise.
      var rect = button.getBoundingClientRect();
      menu.style.top = rect.bottom + 6 + 'px';
      menu.style.right = Math.max(8, doc.documentElement.clientWidth - rect.right) + 'px';
      // Read at each opening: an account may have been added or signed out in another tab.
      fetch(API + 'accounts', { credentials: 'same-origin' }).then(function (res) { return res.ok ? res.json() : null; }).then(function (body) {
        if (body) showAccounts(body.accounts || []);
      }, function () { /* offline: the current account is still shown */ });
    }
    button.addEventListener('click', function (e) { e.stopPropagation(); setOpen(menu.hidden); });
    menu.addEventListener('click', function (e) { e.stopPropagation(); });
    doc.addEventListener('click', function () { setOpen(false); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
    box.appendChild(button);
    doc.body.appendChild(menu);
    (parent || doc.body).appendChild(box);
  }

  window.WorkAccount = { mount: mount };
  // After the page scripts: a page with no tab strip still needs its way to the account.
  if (TOP === window) window.addEventListener('load', function () { mount(); });
})();
