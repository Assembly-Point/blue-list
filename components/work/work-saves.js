/*
 * Role: save status of the open app (bluelist.io/app), top right, and the local copy behind it.
 *   - Database icon: the change is kept on this device (IndexedDB). Green when kept, red when the browser refuses.
 *   - Drive icon: the change reached the server and the Google Drive copy. Green when both are up to date,
 *     amber with an hourglass badge while sending, amber when offline (changes wait on this device), red when a save failed.
 * Also holds the journal that makes "no change is ever lost" true: every write is stored here before it is sent,
 * removed only once the server accepted it, and replayed in order when the network is back (work-sdk.js drives it).
 * Browser only. Loaded before work-sdk.js; exposes window.WorkSaves (one core per tab, shared by the modals).
 */
(function () {
  'use strict';
  var CFG = window.__WORK__ || {};
  if (CFG.app !== 'app' || !CFG.user) return;

  function topWindow() {
    try {
      void window.top.document;
      return window.top;
    } catch (e) {
      return window;
    }
  }
  var TOP = topWindow();
  var BASE = '/app/';
  var UID = String(CFG.user.email || '');
  var MAX_CACHED_READ = 2000000;

  if (TOP.__workSavesCore) {
    window.WorkSaves = TOP.__workSavesCore;
    return;
  }

  /* ── state, shared by every chip ───────────────────────────────────────── */
  var S = { local: 'idle', localError: '', localAt: 0, pending: 0, offline: !!(navigator.onLine === false), syncError: '', drive: null, driveAt: 0 };
  var subscribers = [];
  var seq = 0;

  function emit() {
    subscribers.slice().forEach(function (fn) {
      try { fn(S); } catch (e) { /* a chip in a closed frame must not block the others */ }
    });
  }

  /* ── IndexedDB: ops (journal), kv (snapshot and cached reads), lost (remote values we replaced) ── */
  var dbPromise = null;
  function db() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('Stockage local indisponible'));
      var req = indexedDB.open('bluelist-saves', 1);
      req.onupgradeneeded = function () {
        var d = req.result;
        d.createObjectStore('ops', { keyPath: 'id' });
        d.createObjectStore('kv');
        d.createObjectStore('lost', { autoIncrement: true });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('Stockage local refusé')); };
      req.onblocked = function () { reject(new Error('Stockage local bloqué par un autre onglet')); };
    });
    dbPromise.catch(function () { dbPromise = null; });
    return dbPromise;
  }
  function tx(store, mode, work) {
    return db().then(function (d) {
      return new Promise(function (resolve, reject) {
        var t = d.transaction(store, mode);
        var out = work(t.objectStore(store));
        t.oncomplete = function () { resolve(out && 'result' in out ? out.result : undefined); };
        t.onerror = t.onabort = function () { reject(t.error || new Error('Écriture locale refusée')); };
      });
    });
  }

  /** Runs a local write and shows its outcome on the database icon. */
  function tracked(promise) {
    return promise.then(function (v) {
      S.local = 'saved';
      S.localAt = Date.now();
      S.localError = '';
      emit();
      return v;
    }, function (err) {
      S.local = 'error';
      S.localError = String((err && err.message) || err || 'erreur inconnue');
      emit();
      throw err;
    });
  }

  function nextId() {
    seq = (seq + 1) % 1000;
    return Date.now() * 1000 + seq;
  }
  function saveOp(op) {
    var row = Object.assign({}, op, { uid: UID });
    return tracked(tx('ops', 'readwrite', function (s) { return s.put(row); }));
  }
  function dropOp(id) {
    return tx('ops', 'readwrite', function (s) { return s.delete(id); }).catch(function () { /* replayed twice at worst: writes are idempotent */ });
  }
  /** Data erased from another device (Settings > Sécurité): what this one kept from before must not come back. */
  var ERASED_AT = Number(CFG.erasedAt) || 0;
  var purged = null;
  function purgeErased() {
    if (!purged) {
      purged = !ERASED_AT ? Promise.resolve() : tx('ops', 'readwrite', function (s) {
        s.openCursor().onsuccess = function (e) {
          var cursor = e.target.result;
          if (!cursor) return;
          // An op id is its time in microseconds (nextId).
          if (cursor.value.uid === UID && cursor.value.id < ERASED_AT * 1000) cursor.delete();
          cursor.continue();
        };
      }).catch(function () {});
    }
    return purged;
  }

  function loadOps() {
    return purgeErased().then(function () { return tx('ops', 'readonly', function (s) { return s.getAll(); }); }).then(function (rows) {
      return (rows || []).filter(function (r) { return r.uid === UID; }).sort(function (a, b) { return a.id - b.id; });
    }, function () { return []; });
  }

  var snapTimer = 0;
  var snapData = null;
  /** The whole local copy, written a moment after the last change. */
  function snapshot(data) {
    snapData = data;
    S.local = S.local === 'error' ? 'error' : 'saving';
    clearTimeout(snapTimer);
    snapTimer = setTimeout(function () {
      var copy = snapData;
      tracked(tx('kv', 'readwrite', function (s) { return s.put({ at: Date.now(), data: copy }, 'snap|' + UID); })).catch(function () { /* shown on the icon */ });
    }, 300);
    emit();
  }
  function loadSnapshot() {
    return tx('kv', 'readonly', function (s) { return s.get('snap|' + UID); }).then(function (v) { return v && v.data && !(v.at < ERASED_AT) ? v.data : null; }, function () { return null; });
  }

  function cacheRead(key, text) {
    if (typeof text !== 'string' || text.length > MAX_CACHED_READ) return;
    tx('kv', 'readwrite', function (s) { return s.put(text, 'read|' + UID + '|' + key); }).catch(function () { /* best effort */ });
  }
  function readCache(key) {
    return tx('kv', 'readonly', function (s) { return s.get('read|' + UID + '|' + key); }).then(function (v) { return typeof v === 'string' ? v : null; }, function () { return null; });
  }

  /** What another device saved and this device replaced on reconnect: kept, never silently dropped. */
  function keepLost(entry) {
    tx('lost', 'readwrite', function (s) { return s.add(Object.assign({ uid: UID, at: new Date().toISOString() }, entry)); }).catch(function () { /* best effort */ });
  }

  /** Everything this device keeps, for the Sauvegardes settings. Rejects when the browser refuses storage. */
  function localInfo() {
    var mine = function (rows) { return (rows || []).filter(function (r) { return r.uid === UID; }); };
    return Promise.all([
      tx('kv', 'readonly', function (s) { return s.get('snap|' + UID); }),
      tx('ops', 'readonly', function (s) { return s.getAll(); }),
      tx('lost', 'readonly', function (s) { return s.getAll(); }),
    ]).then(function (all) {
      return { snapshot: all[0] && all[0].data ? all[0] : null, pending: mine(all[1]), lost: mine(all[2]) };
    });
  }

  /** A short hash of a value (FNV-1a), enough to tell "the same as before" from "changed". */
  function sig(value) {
    var s = JSON.stringify(value === undefined ? null : value);
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36) + ':' + s.length;
  }

  /**
   * Before queued changes are replayed on a board that moved on, saves the server value of every key that was
   * edited here and elsewhere. This device wins (its change is the newest intent); the other value stays recoverable.
   */
  function reconcile(ops, serverData) {
    var seen = {};
    var clashes = 0;
    ops.forEach(function (op) {
      if (op.kind !== 'rpc' || !op.base || (op.method !== 'set' && op.method !== 'remove')) return;
      var bucket = op.bucket;
      Object.keys(op.base).forEach(function (k) {
        var id = bucket + '\u0000' + k;
        if (seen[id]) return;
        seen[id] = true;
        var bk = serverData[bucket] || {};
        var now = Object.prototype.hasOwnProperty.call(bk, k) ? bk[k] : null;
        if (sig(now) !== op.base[k]) {
          clashes += 1;
          keepLost({ bucket: bucket, key: k, remote: now });
        }
      });
    });
    return clashes;
  }

  function clearPrivate() {
    var tasks = [tx('kv', 'readwrite', function (s) { return s.clear(); }).catch(function () {})];
    if (window.caches) tasks.push(caches.delete('bluelist-shell-v1').catch(function () {}));
    return Promise.all(tasks);
  }

  /** Settings > Sécurité: forgets what this device keeps for this account, unsent changes included. */
  function wipeDevice() {
    var drop = function (store) {
      return tx(store, 'readwrite', function (s) {
        s.openCursor().onsuccess = function (e) {
          var cursor = e.target.result;
          if (!cursor) return;
          if (cursor.value.uid === UID) cursor.delete();
          cursor.continue();
        };
      }).catch(function () {});
    };
    clearTimeout(snapTimer);
    return Promise.all([drop('ops'), drop('lost'), clearPrivate()]);
  }

  /* ── network, Drive ────────────────────────────────────────────────────── */
  function isNetworkError(err) {
    if (navigator.onLine === false) return true;
    if (!err) return false;
    if (err.status) return false;
    return err.name === 'TypeError' || /failed to fetch|networkerror|load failed|network request failed/i.test(String(err.message || err));
  }

  var lastAlert = '';
  function alertOnce(message) {
    if (message === lastAlert) return;
    lastAlert = message;
    var host = TOP.__workHost;
    if (host && host.alert) host.alert({ message: message, duration: 6 });
  }

  /** work-sdk.js reports { pending, offline, error }; only the keys given change. */
  function report(next) {
    if (typeof next.pending === 'number') S.pending = next.pending;
    if (typeof next.offline === 'boolean') S.offline = next.offline;
    if (typeof next.error === 'string') {
      S.syncError = next.error;
      if (next.error) alertOnce(next.error);
      else lastAlert = '';
    }
    emit();
    if (S.pending === 0 && !S.offline) setTimeout(refreshDrive, 1200);
  }

  var driveBusy = false;
  function refreshDrive() {
    // Every view is a frame: only the one on screen asks.
    if (window.ViewStack && !window.ViewStack.isShown(window)) return;
    if (driveBusy || document.hidden || S.offline || navigator.onLine === false) return;
    driveBusy = true;
    fetch(BASE + 'api/google', { credentials: 'same-origin' }).then(function (res) {
      if (res.status === 401) return null;
      return res.ok ? res.json() : Promise.reject(new Error('http-' + res.status));
    }).then(function (view) {
      if (view) {
        S.drive = view;
        S.driveAt = Date.now();
        emit();
      }
    }, function () { /* the next tick tries again; being offline is shown by the sync state */ }).then(function () { driveBusy = false; });
  }
  setInterval(refreshDrive, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshDrive(); });
  window.addEventListener('online', function () { report({ offline: false }); refreshDrive(); });
  window.addEventListener('offline', function () { report({ offline: true }); });
  setTimeout(refreshDrive, 300);

  /* ── what the two icons say ────────────────────────────────────────────── */
  function clock(ms) {
    var d = new Date(ms);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function ago(iso) {
    var s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (!isFinite(s)) return '';
    if (s < 60) return 'à l’instant';
    if (s < 3600) return 'il y a ' + Math.round(s / 60) + ' min';
    if (s < 86400) return 'il y a ' + Math.round(s / 3600) + ' h';
    return 'il y a ' + Math.round(s / 86400) + ' j';
  }
  function localView() {
    if (S.local === 'error') return { kind: 'error', icon: 'alert-triangle', text: 'Erreur : impossible d’enregistrer sur cet appareil (' + S.localError + '). Les changements risquent d’être perdus.' };
    if (S.local === 'saving') return { kind: 'busy', icon: 'database', text: 'Enregistrement sur cet appareil…' };
    if (S.local === 'saved') return { kind: 'ok', icon: 'database', text: 'Enregistré sur cet appareil · ' + clock(S.localAt) };
    return { kind: 'idle', icon: 'database', text: 'Copie locale en préparation' };
  }
  // Drive states show the Drive logo; the small badge says what is happening to it.
  var DRIVE = 'brand-google-drive';
  function cloudView() {
    var d = S.drive;
    if (S.syncError) return { kind: 'error', icon: 'cloud', badge: 'x', text: 'Erreur : ' + S.syncError };
    if (S.offline) {
      return { kind: 'warn', icon: 'cloud-off', text: S.pending ? 'Hors ligne : ' + S.pending + ' changement' + (S.pending > 1 ? 's' : '') + ' gardé' + (S.pending > 1 ? 's' : '') + ' sur cet appareil, envoi au retour du réseau' : 'Hors ligne : tout est gardé sur cet appareil' };
    }
    if (S.pending) return { kind: 'busy', icon: 'cloud', badge: 'hourglass', text: 'Envoi au serveur…' };
    if (!d) return { kind: 'idle', icon: DRIVE, badge: 'hourglass', text: 'Vérification de Google Drive…' };
    if (!d.connected) return { kind: 'off', icon: DRIVE, text: 'Enregistré sur le serveur. Google Drive n’est pas connecté : cliquer pour le connecter' };
    if (d.error === 'revoked') return { kind: 'error', icon: DRIVE, badge: 'x', text: 'Erreur : l’accès à Google Drive a été retiré. Cliquer pour se reconnecter' };
    if (d.error) return { kind: 'error', icon: DRIVE, badge: 'x', text: 'Erreur : la copie Google Drive a échoué, nouvel essai en cours' };
    if (d.pending || !(d.drive && d.drive.savedAt)) return { kind: 'busy', icon: DRIVE, badge: 'hourglass', text: 'Enregistrement dans Google Drive…' };
    return { kind: 'ok', icon: DRIVE, text: 'Enregistré dans Google Drive · ' + ago(d.drive.savedAt) };
  }

  /** Phones have room for one icon only: the worse of the two, shown as a badge on a floppy disk. */
  function bothView() {
    var views = [localView(), cloudView()];
    function find(kinds) { return views.filter(function (v) { return kinds.indexOf(v.kind) >= 0; })[0]; }
    // Offline counts as an issue: the change has not reached the server.
    var issue = find(['error']) || find(['warn']);
    var busy = find(['busy']);
    var kind = issue ? 'error' : busy ? 'busy' : find(['idle']) ? 'idle' : 'ok';
    var text = issue ? issue.text : busy ? busy.text : views[0].text + '. ' + views[1].text;
    return { kind: kind, icon: 'device-floppy', text: text };
  }

  var CSS =
    '.wk-saves{display:inline-flex;align-items:center;gap:4px;margin-right:4px}' +
    '.wk-save{display:inline-flex;align-items:center;justify-content:center;width:var(--vt-btn,32px);height:var(--vt-btn,32px);border-radius:50%;font-size:18px;line-height:1;color:var(--tp-muted,#65676b);text-decoration:none;--wk-bg:var(--tp-surface,#fff);background:transparent;border:0;padding:0}' +
    '.wk-glyph{position:relative;display:inline-flex;flex:none}' +
    '.wk-glyph>i+i{position:absolute;right:-.45em;bottom:-.35em;padding:1px;border-radius:50%;font-size:.62em;background:var(--wk-bg)}.wk-glyph>i[hidden]{display:none}' +
    'a.wk-save{cursor:pointer}a.wk-save:hover,button.wk-save:hover{background:var(--tp-surface-hover,rgba(9,30,66,.06))}' +
    'html[data-color-mode="dark"] .wk-save{--wk-bg:var(--tp-surface,#22272b)}' +
    '.wk-save[data-kind="ok"]{color:#1f845a}.wk-save[data-kind="busy"],.wk-save[data-kind="warn"]{color:#b38600}.wk-save[data-kind="error"]{color:#c9372c}' +
    'html[data-color-mode="dark"] .wk-save[data-kind="ok"]{color:#4bce97}html[data-color-mode="dark"] .wk-save[data-kind="busy"],html[data-color-mode="dark"] .wk-save[data-kind="warn"]{color:#e2b203}html[data-color-mode="dark"] .wk-save[data-kind="error"]{color:#f87168}' +
    '.wk-save:not(.wk-save-both)[data-kind="busy"] .wk-glyph>i:not([hidden]):last-of-type,.wk-save:not(.wk-save-both)[data-kind="busy"] .wk-glyph>i:has(+i[hidden]){animation:wk-pulse 1s ease-in-out infinite}' +
    '@keyframes wk-pulse{50%{opacity:.35}}' +
    '@media (prefers-reduced-motion:reduce){.wk-save[data-kind="busy"] i{animation:none}}' +
    '.wk-save-berry{display:none}@media (max-width:640px){.wk-save-berry{display:block}}' +
    '.wk-saves button.wk-save-both{display:none}.wk-save-menu[hidden]{display:none}' +
    '.wk-save-menu{position:fixed;z-index:100000;box-sizing:border-box;width:min(280px,calc(100vw - 16px));padding:4px;border-radius:8px;--wk-bg:#fff;background:var(--wk-bg);color:#172b4d;box-shadow:0 8px 24px rgba(9,30,66,.28);font:13px/1.35 system-ui,sans-serif}' +
    '.wk-save-row{display:flex;gap:8px;align-items:flex-start;box-sizing:border-box;width:100%;padding:8px;border:0;border-radius:6px;background:none;color:inherit;font:inherit;text-align:left;text-decoration:none}' +
    '.wk-save-row>.wk-glyph{font-size:18px}a.wk-save-row:hover,button.wk-save-row:hover{background:rgba(128,128,128,.16);cursor:pointer}' +
    '.wk-save-row[data-kind="ok"]>.wk-glyph{color:#1f845a}.wk-save-row[data-kind="busy"]>.wk-glyph,.wk-save-row[data-kind="warn"]>.wk-glyph{color:#b38600}.wk-save-row[data-kind="error"]>.wk-glyph{color:#c9372c}' +
    'html[data-color-mode="dark"] .wk-save-menu{--wk-bg:#22272b;color:#dfe6ee}' +
    '@media (max-width:640px){.wk-saves .wk-save{display:none}.wk-saves button.wk-save-both{display:inline-flex;position:relative;cursor:pointer;color:var(--tp-text-muted,#626f86)}' +
      'body:has(.wk-saves) .vt-hist [data-nav="history"]{display:none}' +
      '.wk-save-both::after{position:absolute;right:1px;bottom:1px;box-sizing:border-box;width:13px;height:13px;border-radius:50%;font:700 9px/13px system-ui,sans-serif;text-align:center;color:#fff}' +
      '.wk-save-both[data-kind="ok"]::after{content:"✓";background:#1f845a}' +
      '.wk-save-both[data-kind="error"]::after{content:"✕";background:#c9372c}' +
      '.wk-save-berry{position:absolute;right:0;bottom:0;width:15px;height:15px}.wk-save-both:has(.wk-save-berry)::after{display:none}' +
      '.wk-save-both[data-kind="busy"]::after{content:"";border:2px solid rgba(179,134,0,.3);border-top-color:#b38600;animation:wk-spin .8s linear infinite}}' +
    '@keyframes wk-spin{to{transform:rotate(360deg)}}';

  function item(doc, tag) {
    var el = doc.createElement(tag);
    el.className = 'wk-save';
    el.setAttribute('role', 'status');
    el.appendChild(glyph(doc));
    return el;
  }
  /** An icon with an optional small badge at its bottom right (hourglass while it works, x on an error). */
  function glyph(doc, view) {
    var box = doc.createElement('span');
    box.className = 'wk-glyph';
    box.setAttribute('aria-hidden', 'true');
    box.appendChild(doc.createElement('i'));
    box.appendChild(doc.createElement('i'));
    if (view) setGlyph(box, view);
    return box;
  }
  function setGlyph(box, view) {
    box.firstChild.className = 'ti ti-' + view.icon;
    box.lastChild.className = view.badge ? 'ti ti-' + view.badge : '';
    box.lastChild.hidden = !view.badge;
  }
  function paint(el, view) {
    el.setAttribute('data-kind', view.kind);
    el.title = view.text;
    el.setAttribute('aria-label', view.text);
    setGlyph(el.firstChild, view);
  }

  /* The brand's berry badges (assets/badges, also on the brand page): flat at rest, they turn into a berry
     and back each time the state changes. Until the file is there, the CSS check or x stands in. */
  var BERRY = { ok: 'success', error: 'error' };
  var berryFiles = {};
  function berryFile(name) {
    if (!berryFiles[name]) {
      berryFiles[name] = fetch(BASE + 'assets/badges/' + name + '.svg').then(function (res) {
        if (!res.ok) throw new Error('badge');
        return res.text();
      }).then(function (text) {
        var svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
        if (svg.nodeName !== 'svg') throw new Error('badge');
        return svg;
      });
      berryFiles[name].catch(function () { delete berryFiles[name]; });
    }
    return berryFiles[name];
  }
  function paintBerry(el, kind) {
    if (el.getAttribute('data-berry') === kind) return;
    el.setAttribute('data-berry', kind);
    var old = el.querySelector('.wk-save-berry');
    if (old) old.remove();
    if (!BERRY[kind]) return;
    berryFile(BERRY[kind]).then(function (svg) {
      if (el.getAttribute('data-berry') !== kind || el.querySelector('.wk-save-berry')) return;
      var copy = el.ownerDocument.importNode(svg, true);
      copy.setAttribute('class', 'wk-save-berry');
      copy.setAttribute('aria-hidden', 'true');
      copy.removeAttribute('role');
      copy.removeAttribute('aria-label');
      el.appendChild(copy);
    }, function () { el.removeAttribute('data-berry'); });
  }

  /** The phone menu behind the floppy disk: both save states, then the page's Historique. */
  function saveMenu(doc, button) {
    var menu = doc.createElement('div');
    menu.className = 'wk-save-menu';
    menu.hidden = true;
    function row(tag, view) {
      var el = doc.createElement(tag);
      el.className = 'wk-save-row';
      el.setAttribute('data-kind', view.kind || 'idle');
      var label = doc.createElement('span');
      label.textContent = view.text;
      el.appendChild(glyph(doc, view));
      el.appendChild(label);
      menu.appendChild(el);
      return el;
    }
    function fill() {
      menu.textContent = '';
      row('div', localView());
      var link = row('a', cloudView());
      link.href = BASE + 'backup';
      link.target = '_top';
      // nav-tools.js owns the history button (hidden on phones): the row presses it.
      var history = doc.querySelector('.vt-hist [data-nav="history"]');
      if (history && !history.disabled) {
        var open = row('button', { icon: 'history', text: 'Historique' });
        open.type = 'button';
        open.addEventListener('click', function () { setOpen(false); history.click(); });
      }
    }
    function setOpen(open) {
      if (open) {
        fill();
        if (!menu.isConnected) doc.body.appendChild(menu);
        var rect = button.getBoundingClientRect();
        menu.style.top = rect.bottom + 6 + 'px';
        menu.style.right = Math.max(8, doc.documentElement.clientWidth - rect.right) + 'px';
      }
      menu.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
    }
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = menu.hidden;
      doc.body.click(); // closes the account menu, which listens on the document
      setOpen(open);
    });
    menu.addEventListener('click', function (e) { e.stopPropagation(); });
    doc.addEventListener('click', function () { setOpen(false); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
    return function () { if (!menu.hidden) fill(); };
  }

  /** The two icons, ready to be placed next to the account button. */
  function chip(doc) {
    if (!doc.getElementById('wk-saves-css')) {
      var style = doc.createElement('style');
      style.id = 'wk-saves-css';
      style.textContent = CSS;
      doc.head.appendChild(style);
    }
    var box = doc.createElement('span');
    box.className = 'wk-saves';
    var local = item(doc, 'span');
    var cloud = item(doc, 'a');
    cloud.href = BASE + 'settings?section=saves#sauvegardes';
    cloud.target = '_top';
    var both = item(doc, 'button');
    both.type = 'button';
    both.removeAttribute('role');
    both.classList.add('wk-save-both');
    var refreshMenu = saveMenu(doc, both);
    box.appendChild(local);
    box.appendChild(cloud);
    box.appendChild(both);
    function paintBoth() {
      var view = bothView();
      paint(both, view);
      paintBerry(both, view.kind);
    }
    function draw() {
      if (!box.isConnected) {
        subscribers = subscribers.filter(function (f) { return f !== draw; });
        return;
      }
      paint(local, localView());
      paint(cloud, cloudView());
      paintBoth();
      refreshMenu();
    }
    subscribers.push(draw);
    // The "ago" text moves on without a new event.
    setInterval(draw, 30000);
    paint(local, localView());
    paint(cloud, cloudView());
    paintBoth();
    return box;
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register(BASE + 'sw.js', { scope: BASE }).catch(function () { /* the app still works online */ });
    });
  }

  /* ── first visit: offer the Drive saves and say where the files go ──────── */
  var INTRO_KEY = 'bl:drive-intro';
  var INTRO_CSS = '.wk-intro{position:fixed;inset:0;margin:auto;height:fit-content;max-width:min(420px,calc(100vw - 32px));box-sizing:border-box;padding:20px;border:1px solid rgba(128,128,128,.35);border-radius:12px;background:Canvas;color:CanvasText;color-scheme:light dark;font:15px/1.45 system-ui,sans-serif}' +
    '.wk-intro::backdrop{background:rgba(0,0,0,.45)}' +
    '.wk-intro h2{margin:0 0 12px;font-size:18px}' +
    '.wk-intro ul{list-style:none;margin:0 0 16px;padding:0;display:grid;gap:8px}' +
    '.wk-intro li{display:grid;grid-template-columns:20px minmax(0,1fr);gap:10px;align-items:center}' +
    '.wk-intro div{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}' +
    '.wk-intro a,.wk-intro button{padding:8px 12px;border:0;border-radius:8px;font:inherit;text-decoration:none;cursor:pointer;background:rgba(128,128,128,.16);color:inherit}' +
    '.wk-intro a{background:#0b4fb3;color:#fff}';

  function node(tag, text, className) {
    var el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  function showIntro() {
    var style = node('style', INTRO_CSS);
    var box = node('dialog', '', 'wk-intro');
    var list = node('ul');
    [['folder', 'Vos fichiers vont dans Mon Drive › Blue List'],
      ['database', 'Une copie complète, pour tout restaurer'],
      ['file-text', 'Une fiche par carte, et les images'],
      ['brand-google-drive', 'Modifiable dans Paramètres › Sauvegardes']].forEach(function (row) {
      var li = node('li');
      var i = node('i', '', 'ti ti-' + row[0]);
      i.setAttribute('aria-hidden', 'true');
      li.appendChild(i);
      li.appendChild(node('span', row[1]));
      list.appendChild(li);
    });
    var later = node('button', 'Plus tard');
    later.type = 'button';
    later.addEventListener('click', function () { box.close(); });
    var connect = node('a', 'Connecter Google Drive');
    connect.href = BASE + 'api/auth/google/connect';
    var actions = node('div');
    actions.appendChild(later);
    actions.appendChild(connect);
    box.appendChild(node('h2', 'Sauvegarder dans Google Drive'));
    box.appendChild(list);
    box.appendChild(actions);
    box.addEventListener('close', function () { box.remove(); });
    document.head.appendChild(style);
    document.body.appendChild(box);
    box.showModal();
    try { localStorage.setItem(INTRO_KEY, '1'); } catch (e) { /* shown again next time */ }
  }

  function offerDrive() {
    // Settings already shows the same thing.
    if (window !== TOP || /\/settings$/.test(location.pathname)) return;
    try { if (localStorage.getItem(INTRO_KEY)) return; } catch (e) { return; }
    fetch(BASE + 'api/google', { credentials: 'same-origin' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (s) { if (s && s.configured && !s.connected) showIntro(); })
      .catch(function () { /* offline: asked another time */ });
  }
  window.addEventListener('load', offerDrive);

  TOP.__workSavesCore = window.WorkSaves = {
    state: S,
    chip: chip,
    report: report,
    nextId: nextId,
    saveOp: saveOp,
    dropOp: dropOp,
    loadOps: loadOps,
    snapshot: snapshot,
    loadSnapshot: loadSnapshot,
    cacheRead: cacheRead,
    readCache: readCache,
    localInfo: localInfo,
    reconcile: reconcile,
    sig: sig,
    clearPrivate: clearPrivate,
    wipeDevice: wipeDevice,
    isNetworkError: isNetworkError,
    refreshDrive: refreshDrive,
  };
  // Opens the database now, so a browser that refuses it shows red from the first second.
  tracked(db().then(function () { return null; })).catch(function () { /* shown on the icon */ });
})();
