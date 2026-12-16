/*
 * Role: stand-in for https://p.trellocdn.com/power-up.min.js on https://alderoberge.com/work, /life and
 * https://bluelist.io/app (the open app: same stand-in, but the Worker answers from a board of its own).
 * The views are unchanged: they call TrelloPowerUp.iframe() and get a client `t`. Here the client does
 * not talk to a Trello host window but to the Worker:
 *   - plugin data (t.get / t.set / t.getAll) is kept in memory and loaded once in one request, so a read
 *     never waits for the network; writes update memory first and are sent in order in the background;
 *   - t.board / t.lists / t.cards / t.card ... go to POST /work/api/rpc (answered from Trello, cached 20 s);
 *   - REST calls to https://api.trello.com/1/... are rewritten to /work/api/trello/1/... (the Worker adds
 *     the key and token, so the browser never holds them);
 *   - t.modal / t.popup / t.alert / t.showCard are drawn by this window (the top one), like Trello's host.
 * The Worker injects window.__WORK__ = { board, member, user } before this file.
 * Browser only. Exposes window.TrelloPowerUp (same shape as the real SDK for what the app uses).
 */
(function () {
  'use strict';
  var CFG = window.__WORK__ || { board: '', member: '', user: null };
  var nativeFetch = window.fetch ? window.fetch.bind(window) : null;
  var REST_BASE = 'https://api.trello.com/1/';
  var BASE = window.location.pathname.indexOf('/app') === 0 ? '/app/' : window.location.pathname.indexOf('/life') === 0 ? '/life/' : '/work/';
  // The open app has no Trello Sheet sync: its saves to Google live in Settings.
  var IS_OPEN_APP = CFG.app === 'app';
  var API = BASE + 'api/';
  var COLOR_KEY = 'trello-priority-powerup/color-mode';
  // Open app only: work-saves.js keeps a local journal, so a change is never lost offline or on a failed save.
  var SAVES = IS_OPEN_APP && window.WorkSaves ? window.WorkSaves : null;
  function noop() { /* nothing to do */ }

  function topWindow() {
    try {
      void window.top.document;
      return window.top;
    } catch (e) {
      return window;
    }
  }
  var TOP = topWindow();
  var DOC = TOP.document;
  // One state per tab, shared by the page and the modals it opens (same origin).
  var STATE = TOP.__workState || (TOP.__workState = { data: null, ready: null, since: 0, writes: Promise.resolve(), reads: {}, calls: [], ops: [] });

  function theme() {
    try {
      var m = localStorage.getItem(COLOR_KEY);
      if (m === 'dark' || m === 'light') return m;
    } catch (e) { /* storage blocked */ }
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  /* ── REST rewrite ────────────────────────────────────────────────────── */
  function rewrite(url) {
    return typeof url === 'string' && url.indexOf(REST_BASE) === 0 ? API + 'trello/1/' + url.slice(REST_BASE.length) : url;
  }
  function isWrite(method) {
    method = String(method || 'GET').toUpperCase();
    return method !== 'GET' && method !== 'HEAD';
  }
  if (nativeFetch) {
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : input && input.url;
      if (typeof url === 'string' && url.indexOf(REST_BASE) === 0) {
        var method = (init && init.method) || (input && input.method) || 'GET';
        if (isWrite(method)) STATE.reads = {}; // what was read may have changed
        var target = rewrite(url);
        var send = function () { return typeof input === 'string' ? nativeFetch(target, init) : nativeFetch(new Request(target, input), init); };
        var p = window.__workOnChange && typeof input === 'string' && isWrite(method) ? recorded(target, method, send) : send();
        if (SAVES && target.indexOf(API) === 0) p = offlineAware(p, target, method, init);
        return p.then(function (res) {
          if (res.status === 401 && target.indexOf(API) === 0) signedOut();
          if (res.ok && isWrite(method)) wrote();
          return res;
        });
      }
      return nativeFetch(input, init);
    };
  }
  /**
   * Open app: a card read keeps its last answer for offline use, and a card edit (PUT, DELETE) that cannot be sent
   * is journaled and replayed when the network is back. A creation (POST) needs the server's id, so it still fails.
   */
  function offlineAware(p, target, method, init) {
    var verb = String(method).toUpperCase();
    return p.then(function (res) {
      if (verb === 'GET' && res.ok) res.clone().text().then(function (text) { SAVES.cacheRead('GET ' + target, text); }, noop);
      return res;
    }, function (err) {
      if (!SAVES.isNetworkError(err)) throw err;
      var json = { status: 200, headers: { 'Content-Type': 'application/json' } };
      if (verb === 'GET') {
        return SAVES.readCache('GET ' + target).then(function (text) {
          if (text == null) throw err;
          SAVES.report({ offline: true });
          scheduleRetry();
          return new Response(text, json);
        });
      }
      var body = init && init.body ? init.body : '';
      if ((verb !== 'PUT' && verb !== 'DELETE') || typeof body !== 'string') throw err;
      var parsed = {};
      try { parsed = body ? JSON.parse(body) : {}; } catch (e) { parsed = {}; }
      var id = target.split('?')[0].slice((API + 'trello/1/').length).split('/')[1] || '';
      enqueue({ kind: 'rest', url: target, method: verb, body: body, type: body && body.charAt(0) !== '{' ? 'application/x-www-form-urlencoded' : 'application/json' }).catch(noop);
      return new Response(JSON.stringify(verb === 'PUT' ? Object.assign({ id: id }, parsed) : {}), json);
    });
  }
  function cardUrl(id) {
    return API + 'trello/1/cards/' + encodeURIComponent(id);
  }
  function readCard(id) {
    return nativeFetch(cardUrl(id), { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }, function () { return null; });
  }
  /** A card write, reported to auto-history.js with what the card held before. Other writes are only sent. */
  function recorded(target, method, send) {
    var path = target.split('?')[0].slice((API + 'trello/1/').length).split('/');
    var verb = String(method).toUpperCase();
    var report = function (change) { if (window.__workOnChange) window.__workOnChange(change); };
    if (path[0] !== 'cards' || (verb === 'POST' && path.length > 1) || (verb === 'PUT' && path.length !== 2) || (verb !== 'PUT' && verb !== 'POST')) return send();
    var before = verb === 'PUT' ? readCard(path[1]) : Promise.resolve(null);
    return before.then(function (old) {
      return send().then(function (res) {
        if (!res.ok) return res;
        // Reported before the caller resumes, so entries keep the order of the writes.
        return res.clone().json().then(function (card) {
          if (verb === 'POST') return report({ type: 'created', id: card.id, name: card.name, before: {}, after: {} });
          if (!old) return;
          var change = { type: 'card', id: card.id, name: card.name, before: {}, after: {} };
          ['name', 'desc', 'idList', 'pos', 'closed', 'due', 'dueComplete', 'idMembers', 'idLabels'].forEach(function (k) {
            if (JSON.stringify(old[k]) === JSON.stringify(card[k])) return;
            change.before[k] = old[k] === undefined ? null : old[k];
            change.after[k] = card[k] === undefined ? null : card[k];
          });
          if (Object.keys(change.after).length) report(change);
        }).then(function () { return res; }, function () { return res; });
      });
    });
  }

  var xhrOpen = window.XMLHttpRequest && XMLHttpRequest.prototype.open;
  if (xhrOpen) {
    XMLHttpRequest.prototype.open = function (method, url) {
      var args = Array.prototype.slice.call(arguments);
      args[1] = rewrite(String(url));
      if (isWrite(method)) STATE.reads = {};
      return xhrOpen.apply(this, args);
    };
  }

  /** Tells the view stack which page changed the board, so the other open views reload. */
  function wrote() {
    if (typeof TOP.__workOnWrite === 'function') TOP.__workOnWrite(window);
  }

  function signedOut() {
    if (TOP.__workSignedOut) return;
    TOP.__workSignedOut = true;
    TOP.location.assign(BASE);
  }

  function api(path, init) {
    return nativeFetch(API + path, Object.assign({ credentials: 'same-origin' }, init || {})).then(function (res) {
      if (res.status === 401) {
        signedOut();
        throw new Error('Session expirée');
      }
      return res.json().then(function (body) {
        if (!res.ok) throw Object.assign(new Error((body && body.error) || 'http-' + res.status), { status: res.status });
        return body;
      }, function (err) {
        if (!res.ok) throw Object.assign(new Error('http-' + res.status), { status: res.status });
        throw err;
      });
    });
  }
  function post(path, body) {
    return api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }
  /** A board read; the open app keeps the last answer and serves it when the network is down. */
  function rpcRead(name, a, ctx) {
    var p = post('rpc', { method: name, args: a, ctx: ctx });
    if (!SAVES) return p;
    var key = 'rpc ' + name + JSON.stringify([a, ctx.card, ctx.list]);
    return p.then(function (r) {
      if (r && !r.error) SAVES.cacheRead(key, JSON.stringify(r));
      return r;
    }, function (err) {
      if (!SAVES.isNetworkError(err)) throw err;
      return SAVES.readCache(key).then(function (text) {
        if (text == null) throw err;
        SAVES.report({ offline: true });
        scheduleRetry();
        return JSON.parse(text);
      });
    });
  }

  /* ── plugin data, in memory ──────────────────────────────────────────── */
  function bucketKey(scope, visibility, ctx) {
    var key;
    if (scope === 'board') key = 'board:' + ctx.board;
    else if (scope === 'member') key = 'member:' + ctx.member;
    else if (scope === 'organization') key = 'organization:o';
    else if (scope === 'card') key = 'card:' + (ctx.card || '');
    else key = 'card:' + scope;
    return visibility === 'private' ? key + '|private' : key + '|shared';
  }
  function clone(v) {
    return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  }
  function loadData() {
    if (STATE.ready) return STATE.ready;
    STATE.ready = api('data').then(function (r) {
      STATE.data = r.buckets || {};
      pointSheetAtThisSite();
      STATE.since = r.now || Date.now();
      return restoreJournal(false);
    }, function (err) {
      // Offline at start: the last local copy, plus the changes that never reached the server.
      if (!SAVES || !SAVES.isNetworkError(err)) throw err;
      return SAVES.loadSnapshot().then(function (snap) {
        if (!snap) throw err;
        STATE.data = snap;
        STATE.fromSnapshot = true;
        SAVES.report({ offline: true });
        scheduleRetry();
        return restoreJournal(true);
      });
    });
    STATE.ready.catch(function () { STATE.ready = null; });
    return STATE.ready;
  }
  // Start now: the page script asks for data a moment later and finds it already on its way.
  if (CFG.board) loadData().catch(function () { /* the first t.get reports it */ });

  /** The Sheet sync is reached through this site (the session replaces the shared secret), whatever URL was saved. */
  function pointSheetAtThisSite() {
    if (IS_OPEN_APP) return;
    var url = location.origin + API + 'sheet';
    var shared = STATE.data['board:' + CFG.board + '|shared'];
    var priv = STATE.data['board:' + CFG.board + '|private'] = STATE.data['board:' + CFG.board + '|private'] || {};
    if (shared && shared.googleSheetsSettings) shared.googleSheetsSettings.workerUrl = url;
    priv.googleSheetsSecretUrl = url;
    priv.googleSheetsSecret = 'work-session';
  }

  /** Merges what changed elsewhere (another tab, the Sheet sync) when the tab comes back. */
  function catchUp() {
    if (!STATE.data) return;
    api('changes?since=' + STATE.since).then(function (r) {
      STATE.since = r.now || STATE.since;
      (r.changes || []).forEach(function (c) {
        STATE.data[c.bucket] = STATE.data[c.bucket] || {};
        STATE.data[c.bucket][c.key] = c.value;
      });
      pointSheetAtThisSite();
    }).catch(function () { /* next time */ });
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) catchUp();
  });

  /* ── journal: every write is kept on this device until the server accepted it (open app) ── */
  function persistable(op) {
    var o = {};
    Object.keys(op).forEach(function (k) { if (k !== 'resolve' && k !== 'reject') o[k] = op[k]; });
    return o;
  }
  function enqueue(op) {
    op.id = SAVES.nextId();
    return new Promise(function (resolve, reject) {
      op.resolve = resolve;
      op.reject = reject;
      STATE.ops.push(op);
      var go = function () { SAVES.report({ pending: STATE.ops.length }); pump(); };
      SAVES.saveOp(persistable(op)).then(go, go);
    });
  }
  function sendOp(op) {
    if (op.kind === 'rest') {
      var init = { method: op.method, credentials: 'same-origin' };
      if (op.body) { init.body = op.body; init.headers = { 'Content-Type': op.type || 'application/json' }; }
      return nativeFetch(op.url, init).then(function (res) {
        if (res.status === 401) { signedOut(); throw Object.assign(new Error('Session expirée'), { status: 401 }); }
        if (!res.ok) throw Object.assign(new Error('http-' + res.status), { status: res.status });
        STATE.reads = {};
        return null;
      });
    }
    return post('rpc', { method: op.method, args: op.args, ctx: op.ctx }).then(function (r) {
      if (r && r.error) throw Object.assign(new Error(r.error.message), { name: r.error.name || 'Error', status: 400 });
      return null;
    });
  }
  function scheduleRetry() {
    if (STATE.timer) return;
    STATE.retry = Math.min(60000, (STATE.retry || 1500) * 2);
    STATE.timer = setTimeout(tick, STATE.retry);
  }
  function tick() {
    STATE.timer = 0;
    if (STATE.ops.length) return pump();
    if (STATE.fromSnapshot) return resync();
    return nativeFetch(API + 'me', { credentials: 'same-origin' }).then(function () { SAVES.report({ offline: false }); }, scheduleRetry);
  }
  /** Back online after starting from the local copy: take what other devices saved meanwhile. */
  function resync() {
    return api('data').then(function (r) {
      STATE.data = r.buckets || {};
      STATE.since = r.now || Date.now();
      STATE.fromSnapshot = false;
      STATE.retry = 0;
      SAVES.snapshot(STATE.data);
      SAVES.report({ offline: false, error: '' });
      wrote();
    }, function (err) {
      if (SAVES.isNetworkError(err)) scheduleRetry();
    });
  }
  /** Sends the journal in order. A network failure or a server error keeps every change and tries again later. */
  function pump() {
    if (STATE.pumping || !STATE.ops.length) return;
    STATE.pumping = true;
    (function next() {
      var op = STATE.ops[0];
      if (!op) {
        STATE.pumping = false;
        SAVES.report({ pending: 0, offline: false, error: Date.now() < (STATE.keepErrorUntil || 0) ? undefined : '' });
        if (STATE.fromSnapshot) resync();
        return;
      }
      sendOp(op).then(function () {
        STATE.ops.shift();
        SAVES.dropOp(op.id);
        STATE.retry = 0;
        SAVES.report({ pending: STATE.ops.length, offline: false });
        wrote();
        if (op.resolve) op.resolve(null);
        next();
      }, function (err) {
        var status = err && err.status;
        if (SAVES.isNetworkError(err) || status >= 500 || status === 429 || status === 408) {
          STATE.pumping = false;
          var down = SAVES.isNetworkError(err);
          SAVES.report({ offline: down, error: down ? '' : 'le serveur n’a pas pu enregistrer, nouvel essai en cours', pending: STATE.ops.length });
          if (op.resolve) { op.resolve(null); op.resolve = null; } // kept on this device: the view carries on
          scheduleRetry();
          return;
        }
        if (status === 401) { STATE.pumping = false; return; }
        // The server refused this change for good: drop it, say so, and go on with the others.
        STATE.ops.shift();
        SAVES.dropOp(op.id);
        STATE.keepErrorUntil = Date.now() + 20000;
        SAVES.report({ pending: STATE.ops.length, error: 'un changement a été refusé (' + String((err && err.message) || 'erreur') + ')' });
        setTimeout(function () { if (Date.now() >= STATE.keepErrorUntil && !STATE.ops.length) SAVES.report({ error: '' }); }, 20500);
        if (op.reject) op.reject(err);
        next();
      });
    })();
  }
  window.addEventListener('online', function () { if (SAVES) tick(); });
  document.addEventListener('visibilitychange', function () { if (SAVES && !document.hidden && STATE.ops.length) pump(); });

  /** Puts what the journal holds back on top of the board, once per tab, and starts sending it. */
  function restoreJournal(fromSnapshot) {
    if (!SAVES || STATE.restored) return null;
    STATE.restored = true;
    return SAVES.loadOps().then(function (ops) {
      if (ops.length && !fromSnapshot) {
        var clashes = SAVES.reconcile(ops, STATE.data);
        if (clashes) getHost().alert({ message: clashes + ' valeur(s) modifiée(s) ailleurs ont été remplacées par vos changements (une copie est gardée sur cet appareil).', duration: 8 });
      }
      ops.forEach(function (op) {
        applyLocal(op);
        STATE.ops.push(op);
      });
      SAVES.snapshot(STATE.data);
      SAVES.report({ pending: STATE.ops.length });
      pump();
    });
  }
  function applyLocal(op) {
    if (op.kind !== 'rpc' || (op.method !== 'set' && op.method !== 'remove')) return;
    var b = STATE.data[op.bucket] = STATE.data[op.bucket] || {};
    if (op.method === 'remove') [].concat(op.args[2]).forEach(function (k) { delete b[k]; });
    else Object.keys(op.args[2] || {}).forEach(function (k) {
      var v = op.args[2][k];
      if (v === undefined || v === null) delete b[k];
      else b[k] = clone(v);
    });
  }

  /** What each key held before an edit (a short hash), so a replay can tell another device changed it meanwhile. */
  function signatures(bucket, keys) {
    var out = {};
    keys.forEach(function (k) { out[k] = SAVES ? SAVES.sig(Object.prototype.hasOwnProperty.call(bucket, k) ? bucket[k] : null) : ''; });
    return out;
  }

  function queueWrite(method, args, ctx, base) {
    if (SAVES) {
      SAVES.snapshot(STATE.data);
      var op = { kind: 'rpc', method: method, args: args, ctx: ctx };
      if (method === 'set' || method === 'remove') {
        op.bucket = bucketKey(args[0], args[1], ctx);
        op.base = base || null;
      }
      return enqueue(op).then(function (r) { return r; });
    }
    var run = function () { return post('rpc', { method: method, args: args, ctx: ctx }); };
    STATE.writes = STATE.writes.then(run, run);
    return STATE.writes.then(function (r) {
      wrote();
      if (r && r.error) throw Object.assign(new Error(r.error.message), { name: r.error.name || 'Error' });
      return null;
    });
  }

  /** Undoes (back) or redoes one change reported to auto-history.js. */
  window.__workReplay = function (change, back) {
    var values = back ? change.before : change.after;
    if (change.type === 'data') {
      return loadData().then(function () {
        var bk = bucketKey(change.scope, change.visibility, change.ctx);
        var b = STATE.data[bk] = STATE.data[bk] || {};
        Object.keys(values).forEach(function (k) {
          if (values[k] === null) delete b[k];
          else b[k] = clone(values[k]);
        });
        return queueWrite('set', [change.scope, change.visibility, values], change.ctx);
      });
    }
    var body = {};
    if (change.type === 'created') body.closed = back;
    else Object.keys(values).forEach(function (k) { body[k] = Array.isArray(values[k]) ? values[k].join(',') : values[k]; });
    return nativeFetch(cardUrl(change.id), { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (res) {
      if (!res.ok) throw new Error('http-' + res.status);
      STATE.reads = {};
      wrote();
    });
  };

  /* ── Host: modals, popups, alerts (drawn by the top window) ───────────── */
  var HOST_CSS =
    '.wk-backdrop{position:fixed;inset:0;background:rgba(9,30,66,.54);z-index:2147483000;display:flex;align-items:center;justify-content:center}' +
    '.wk-modal{background:#fff;color:#172b4d;border-radius:8px;box-shadow:0 8px 24px rgba(9,30,66,.4);display:flex;flex-direction:column;overflow:hidden;max-width:100vw;max-height:100vh}' +
    '.wk-modal.wk-full{width:min(1400px,calc(100vw - 32px));height:calc(100vh - 32px)}' +
    '@media (max-width:760px){.wk-backdrop{align-items:flex-end}.wk-modal.wk-full{width:100vw;height:calc(100% - 56px);border-radius:16px 16px 0 0}}' +
    '.wk-head{display:flex;align-items:center;justify-content:space-between;padding:6px 6px 6px 16px;font:600 14px var(--tp-font,Lexend,system-ui,sans-serif);background:#22272b;color:#fff}' +
    '.wk-x{background:transparent;border:0;color:inherit;font-size:20px;line-height:1;cursor:pointer;padding:4px 8px;border-radius:4px}' +
    '.wk-x:hover{background:rgba(255,255,255,.14)}' +
    '.wk-modal iframe{border:0;flex:1;width:100%;min-height:0;background:#fff}' +
    'html[data-color-mode="dark"] .wk-modal iframe{background:#1d2125}' +
    '.wk-pop{position:fixed;z-index:2147483100;background:#fff;color:#172b4d;border-radius:8px;box-shadow:0 8px 16px rgba(9,30,66,.25);width:304px;font:14px var(--tp-font,Lexend,system-ui,sans-serif);overflow:hidden}' +
    '.wk-pop h4{margin:0;padding:10px 12px;font-size:14px;border-bottom:1px solid #dfe1e6;display:flex;justify-content:space-between}' +
    '.wk-pop button.wk-item{display:block;width:100%;text-align:left;padding:8px 12px;border:0;background:none;cursor:pointer;font:inherit}' +
    '.wk-pop button.wk-item:hover{background:#f1f2f4}.wk-pop iframe{border:0;width:100%;display:block}' +
    '.wk-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#172b4d;color:#fff;padding:10px 16px;border-radius:6px;z-index:2147483200;font:14px var(--tp-font,Lexend,system-ui,sans-serif)}';

  function Host() {
    this.modal = null;
    this.popup = null;
  }
  Host.prototype.ensureStyle = function () {
    if (DOC.getElementById('wk-host-css')) return;
    var s = DOC.createElement('style');
    s.id = 'wk-host-css';
    s.textContent = HOST_CSS;
    DOC.head.appendChild(s);
  };
  Host.prototype.frameName = function (opts, kind) {
    return 'work-t:' + JSON.stringify({ args: opts.args || {}, ctx: opts.ctx || {}, fullscreen: !!opts.fullscreen, kind: kind });
  };
  Host.prototype.openModal = function (opts) {
    this.ensureStyle();
    this.closeModal(true);
    var self = this;
    var back = DOC.createElement('div');
    back.className = 'wk-backdrop';
    var box = DOC.createElement('div');
    box.className = 'wk-modal' + (opts.fullscreen ? ' wk-full' : '');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', opts.title || 'Modal');
    if (!opts.fullscreen) {
      box.style.width = 'min(768px, 100vw)';
      box.style.height = Math.min(opts.height || 600, TOP.innerHeight - 16) + 'px';
    }
    var head = DOC.createElement('div');
    head.className = 'wk-head';
    var title = DOC.createElement('span');
    title.textContent = opts.title || '';
    var x = DOC.createElement('button');
    x.className = 'wk-x';
    x.type = 'button';
    x.setAttribute('aria-label', 'Fermer');
    x.innerHTML = '<i class="ti ti-x" aria-hidden="true"></i>';
    x.addEventListener('click', function () { self.closeModal(false); });
    head.appendChild(title);
    head.appendChild(x);
    var frame = DOC.createElement('iframe');
    frame.setAttribute('title', opts.title || 'modal');
    frame.name = this.frameName(opts, 'modal');
    frame.src = opts.url;
    box.appendChild(head);
    box.appendChild(frame);
    back.appendChild(box);
    back.addEventListener('mousedown', function (e) { if (e.target === back) self.closeModal(false); });
    DOC.body.appendChild(back);
    this.modal = { el: back, titleEl: title, callback: opts.callback };
    return Promise.resolve();
  };
  Host.prototype.closeModal = function (silent) {
    var m = this.modal;
    if (!m) return Promise.resolve();
    this.modal = null;
    if (m.el.parentNode) m.el.parentNode.removeChild(m.el);
    if (!silent && typeof m.callback === 'function') {
      try { m.callback(); } catch (e) { console.error('modal callback failed', e); }
    }
    return Promise.resolve();
  };
  Host.prototype.openPopup = function (opts, makeClient) {
    this.ensureStyle();
    this.closePopup();
    var self = this;
    var pop = DOC.createElement('div');
    pop.className = 'wk-pop';
    var h = DOC.createElement('h4');
    h.textContent = opts.title || '';
    var x = DOC.createElement('button');
    x.className = 'wk-x';
    x.type = 'button';
    x.setAttribute('aria-label', 'Fermer');
    x.innerHTML = '<i class="ti ti-x" aria-hidden="true"></i>';
    x.style.color = 'inherit';
    x.addEventListener('click', function () { self.closePopup(); });
    h.appendChild(x);
    pop.appendChild(h);
    if (opts.url) {
      var f = DOC.createElement('iframe');
      f.name = this.frameName(opts, 'popup');
      f.src = opts.url;
      f.style.height = (opts.height || 200) + 'px';
      pop.appendChild(f);
    } else if (opts.items) {
      opts.items.forEach(function (item) {
        var b = DOC.createElement('button');
        b.type = 'button';
        b.className = 'wk-item';
        b.textContent = item.text || '';
        b.addEventListener('click', function () {
          if (typeof item.callback === 'function') item.callback(makeClient(), opts);
        });
        pop.appendChild(b);
      });
    } else if (opts.type === 'confirm') {
      var msg = DOC.createElement('p');
      msg.style.cssText = 'margin:0;padding:12px';
      msg.textContent = opts.message || '';
      pop.appendChild(msg);
      var ok = DOC.createElement('button');
      ok.type = 'button';
      ok.className = 'wk-item';
      ok.textContent = opts.confirmText || 'Confirmer';
      ok.addEventListener('click', function () {
        self.closePopup();
        if (typeof opts.onConfirm === 'function') opts.onConfirm(makeClient());
      });
      pop.appendChild(ok);
    }
    var rect = opts.element && opts.element.getBoundingClientRect ? opts.element.getBoundingClientRect() : null;
    pop.style.left = Math.max(8, Math.min(TOP.innerWidth - 312, rect ? rect.left : TOP.innerWidth / 2 - 152)) + 'px';
    pop.style.top = Math.max(8, rect ? rect.bottom + 4 : 80) + 'px';
    DOC.body.appendChild(pop);
    this.popup = { el: pop };
    return Promise.resolve();
  };
  Host.prototype.closePopup = function () {
    if (this.popup && this.popup.el.parentNode) this.popup.el.parentNode.removeChild(this.popup.el);
    this.popup = null;
    return Promise.resolve();
  };
  Host.prototype.alert = function (opts) {
    this.ensureStyle();
    var el = DOC.createElement('div');
    el.className = 'wk-toast';
    el.setAttribute('role', 'status');
    el.textContent = (opts && opts.message) || '';
    DOC.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, (opts && opts.duration ? opts.duration : 4) * 1000);
    return Promise.resolve();
  };
  function getHost() {
    if (!TOP.__workHost) TOP.__workHost = new Host();
    return TOP.__workHost;
  }
  if (TOP === window) getHost(); // built by the top page, so it outlives any modal
  function hostCall(name, args) {
    var h = getHost();
    if (TOP === window) return h[name].apply(h, args);
    return h[name].apply(h, args);
  }

  /* ── account chip (open app only) ────────────────────────────────────── */
  // Who is signed in, their profile, the Google saves and sign out. Sits at the right end of the tab strip
  // (view-tabs.js calls WorkAccount.mount); a page without one gets it pinned top right.
  var ACCOUNT_TEXT = { profile: 'Mon profil', backup: 'Sauvegarde Google', signOut: 'Se déconnecter', account: 'Compte' };
  var ACCOUNT_CSS =
    '.wk-acct{position:relative;display:flex;align-items:center;margin-left:4px;font:14px var(--tp-font,Lexend,system-ui,sans-serif)}' +
    '.wk-acct.is-floating{position:fixed;right:12px;top:11px;z-index:2147482000}' +
    '.wk-acct-btn{width:var(--vt-btn,32px);height:var(--vt-btn,32px);flex:none;border-radius:50%;border:1px solid rgba(128,128,128,.4);background:#0b4fb3;color:#fff;font:600 14px var(--tp-font,Lexend,system-ui,sans-serif);cursor:pointer;padding:0;overflow:hidden;display:flex;align-items:center;justify-content:center}' +
    '.wk-acct-btn:hover{background:#0a3f8f}.wk-acct-btn img{width:100%;height:100%;object-fit:cover}' +
    '.wk-acct-menu{position:fixed;font:14px var(--tp-font,Lexend,system-ui,sans-serif);z-index:2147482000;min-width:220px;background:#fff;color:#172b4d;border-radius:8px;box-shadow:0 8px 16px rgba(9,30,66,.25);overflow:hidden}' +
    '.wk-acct-menu[hidden]{display:none}' +
    '.wk-acct-who{padding:10px 12px;border-bottom:1px solid #dfe1e6;overflow-wrap:anywhere}' +
    '.wk-acct-menu a,.wk-acct-menu button{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;text-align:left;padding:8px 12px;border:0;background:none;color:inherit;font:inherit;text-decoration:none;cursor:pointer}' +
    '.wk-acct-menu i{font-size:16px}' +
    '.wk-acct-menu a:hover,.wk-acct-menu button:hover{background:#f1f2f4}' +
    'html[data-color-mode="dark"] .wk-acct-menu{background:#22272b;color:#dfe6ee}' +
    'html[data-color-mode="dark"] .wk-acct-who{border-bottom-color:#38414a}' +
    'html[data-color-mode="dark"] .wk-acct-menu a:hover,html[data-color-mode="dark"] .wk-acct-menu button:hover{background:#2c333a}';

  function menuItem(doc, tag, icon, label) {
    var el = doc.createElement(tag);
    var i = doc.createElement('i');
    i.className = 'ti ti-' + icon;
    i.setAttribute('aria-hidden', 'true');
    el.appendChild(i);
    el.appendChild(doc.createTextNode(label));
    if (tag === 'a') el.target = '_top';
    return el;
  }

  function mountAccountChip(parent) {
    var doc = parent ? parent.ownerDocument : DOC;
    if (!IS_OPEN_APP || !CFG.user || doc.getElementById('wk-acct')) return;
    var style = doc.createElement('style');
    style.textContent = ACCOUNT_CSS;
    doc.head.appendChild(style);
    var box = doc.createElement('div');
    box.className = parent ? 'wk-acct' : 'wk-acct is-floating';
    box.id = 'wk-acct';
    // Save status (this device, cloud) sits left of the account button.
    if (window.WorkSaves) box.appendChild(window.WorkSaves.chip(doc));
    var button = doc.createElement('button');
    button.type = 'button';
    button.className = 'wk-acct-btn';
    button.setAttribute('aria-label', ACCOUNT_TEXT.account);
    button.setAttribute('aria-expanded', 'false');
    if (CFG.user.picture) {
      var photo = doc.createElement('img');
      photo.src = CFG.user.picture;
      photo.alt = '';
      photo.referrerPolicy = 'no-referrer';
      button.appendChild(photo);
    } else {
      button.textContent = String(CFG.user.name || CFG.user.email || '?').charAt(0).toUpperCase();
    }
    var menu = doc.createElement('div');
    menu.className = 'wk-acct-menu';
    menu.hidden = true;
    var who = doc.createElement('div');
    who.className = 'wk-acct-who';
    who.textContent = CFG.user.email || '';
    var profile = menuItem(doc, 'a', 'user', ACCOUNT_TEXT.profile);
    profile.href = BASE + 'settings#profileSettingsSection';
    var backup = menuItem(doc, 'a', 'brand-google-drive', ACCOUNT_TEXT.backup);
    backup.href = BASE + 'settings?section=saves#sauvegardes';
    var out = menuItem(doc, 'button', 'logout', ACCOUNT_TEXT.signOut);
    out.type = 'button';
    out.addEventListener('click', function () {
      if (SAVES) SAVES.clearPrivate();
      nativeFetch(API + 'auth/logout', { method: 'POST', credentials: 'same-origin' }).then(function () { TOP.location.assign(BASE); }, function () { TOP.location.assign(BASE); });
    });
    menu.appendChild(who);
    menu.appendChild(profile);
    menu.appendChild(backup);
    menu.appendChild(out);
    function setOpen(open) {
      menu.hidden = !open;
      // Fixed on the body: the tab strip and table headers would cover it otherwise.
      if (open) {
        var rect = button.getBoundingClientRect();
        menu.style.top = rect.bottom + 6 + 'px';
        menu.style.right = Math.max(8, doc.documentElement.clientWidth - rect.right) + 'px';
      }
      button.setAttribute('aria-expanded', String(open));
    }
    button.addEventListener('click', function (e) { e.stopPropagation(); setOpen(menu.hidden); });
    doc.addEventListener('click', function () { setOpen(false); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
    box.appendChild(button);
    doc.body.appendChild(menu);
    (parent || doc.body).appendChild(box);
  }
  if (IS_OPEN_APP) {
    window.WorkAccount = { mount: mountAccountChip };
    // After the page scripts: a page with no tab strip still needs its way to the account.
    if (TOP === window) window.addEventListener('load', function () { mountAccountChip(); });
  }

  /* ── client (what TrelloPowerUp.iframe() returns) ────────────────────── */
  function frameSetup() {
    if (typeof window.name === 'string' && window.name.indexOf('work-t:') === 0) {
      try { return JSON.parse(window.name.slice(7)); } catch (e) { /* fall through */ }
    }
    var q = new URLSearchParams(location.search);
    var card = q.get('__card');
    try {
      if (card) sessionStorage.setItem('work.card', card);
      else card = sessionStorage.getItem('work.card');
    } catch (e) { /* storage blocked */ }
    // A page opened directly is a full-screen view, like the modals Trello opens for the views.
    return { args: {}, ctx: { card: card || null }, fullscreen: true, kind: 'page' };
  }

  function makeClient(setup) {
    setup = setup || {};
    var ctx = Object.assign({ board: CFG.board, member: CFG.member, card: null, list: null }, setup.ctx || {});
    var args = setup.args || {};
    var base = setup.base || location.href;
    var themeListeners = [];
    var t = {};

    // The real client returns Bluebird promises: t.card('id').get('id'), .spread(), .tap().
    function chain(p) {
      p.get = function (key) { return chain(p.then(function (v) { return v == null ? v : v[key]; })); };
      p.spread = function (fn) { return chain(p.then(function (v) { return fn.apply(null, v); })); };
      p.tap = function (fn) { return chain(p.then(function (v) { return Promise.resolve(fn(v)).then(function () { return v; }); })); };
      return p;
    }
    function remote(name) {
      return function () {
        var a = Array.prototype.slice.call(arguments);
        var cacheable = ['board', 'lists', 'cards', 'card', 'list', 'member', 'organization'].indexOf(name) >= 0;
        var key = cacheable ? name + JSON.stringify([a, ctx.card, ctx.list]) : '';
        if (cacheable && STATE.reads[key]) return chain(STATE.reads[key].then(clone));
        var p = rpcRead(name, a, ctx).then(function (r) {
          if (r.error) throw Object.assign(new Error(r.error.message), { name: r.error.name || 'Error' });
          return r.result;
        });
        if (cacheable) {
          STATE.reads[key] = p;
          // Short on purpose: another tab or the Sheet may change the board.
          setTimeout(function () { if (STATE.reads[key] === p) delete STATE.reads[key]; }, 3000);
          p.catch(function () { if (STATE.reads[key] === p) delete STATE.reads[key]; });
          return chain(p.then(clone));
        }
        return chain(p);
      };
    }
    ['board', 'lists', 'cards', 'card', 'list', 'member', 'organization', 'isMemberSignedIn', 'memberCanWriteToModel'].forEach(function (name) {
      t[name] = remote(name);
    });

    t.get = function (scope, visibility, key, def) {
      return chain(loadData().then(function () {
        var b = STATE.data[bucketKey(scope, visibility, ctx)];
        var v = b && Object.prototype.hasOwnProperty.call(b, key) ? b[key] : undefined;
        return clone(v === undefined ? (def === undefined ? null : def) : v);
      }));
    };
    /** Tells auto-history.js what a plugin data write replaces. */
    function report(scope, visibility, values) {
      if (!window.__workOnChange) return;
      var held = STATE.data[bucketKey(scope, visibility, ctx)] || {};
      var before = {};
      var after = {};
      Object.keys(values).forEach(function (k) {
        before[k] = held[k] === undefined ? null : clone(held[k]);
        after[k] = values[k] === undefined || values[k] === null ? null : clone(values[k]);
      });
      window.__workOnChange({ type: 'data', scope: scope, visibility: visibility, ctx: clone(ctx), before: before, after: after });
    }
    t.set = function (scope, visibility, key, value) {
      var values = key && typeof key === 'object' ? key : (function () { var o = {}; o[key] = value; return o; })();
      return chain(loadData().then(function () {
        var bk = bucketKey(scope, visibility, ctx);
        report(scope, visibility, values);
        var b = STATE.data[bk] = STATE.data[bk] || {};
        var base = signatures(b, Object.keys(values));
        Object.keys(values).forEach(function (k) {
          if (values[k] === undefined || values[k] === null) delete b[k];
          else b[k] = clone(values[k]);
        });
        return queueWrite('set', [scope, visibility, values], ctx, base);
      }));
    };
    t.remove = function (scope, visibility, keys) {
      return chain(loadData().then(function () {
        var bk = bucketKey(scope, visibility, ctx);
        var b = STATE.data[bk];
        var gone = {};
        [].concat(keys).forEach(function (k) { gone[k] = null; });
        report(scope, visibility, gone);
        var base = signatures(b || {}, [].concat(keys));
        [].concat(keys).forEach(function (k) { if (b) delete b[k]; });
        return queueWrite('remove', [scope, visibility, keys], ctx, base);
      }));
    };
    t.getAll = function () {
      return chain(loadData().then(function () {
        var out = {};
        ['board', 'card', 'member'].forEach(function (scope) {
          ['shared', 'private'].forEach(function (vis) {
            var b = STATE.data[bucketKey(scope, vis, ctx)];
            if (b && Object.keys(b).length) (out[scope] = out[scope] || {})[vis] = clone(b);
          });
        });
        return out;
      }));
    };
    t.loadSecret = function (key) { return chain(post('rpc', { method: 'loadSecret', args: [key], ctx: ctx }).then(function (r) { return r.result; })); };
    t.storeSecret = function (key, value) { return chain(post('rpc', { method: 'storeSecret', args: [key, value], ctx: ctx }).then(function () { return null; })); };

    t.getContext = function () {
      var c = { board: ctx.board, member: ctx.member, card: ctx.card, list: ctx.list, theme: theme(), initialTheme: theme(), locale: 'fr', permissions: { board: 'write', card: 'write', organization: 'write' } };
      if (setup.fullscreen) c.fullscreen = true;
      return c;
    };
    t.arg = function (key) { return args[key]; };
    t.args = args;
    t.render = function (fn) {
      setTimeout(function () {
        try {
          var r = fn();
          if (r && typeof r.then === 'function') r.then(null, function (e) { console.error('t.render callback rejected', e); });
        } catch (e) {
          console.error('t.render callback threw', e);
        }
      }, 0);
    };
    t.sizeTo = function () { return Promise.resolve(); };
    t.subscribeToThemeChanges = function (fn) { themeListeners.push(fn); };
    t.signUrl = function (url) { return new URL(url, base).href; };
    t.localizeKey = function (key) { return key; };
    t.localizeKeys = function () { return {}; };
    t.notifyParent = function () { return Promise.resolve(); };
    t.hideAlert = function () { return Promise.resolve(); };
    t.closeBoardBar = function () { return Promise.resolve(); };
    t.hideCard = function () { return hostCall('closeModal', [false]); };
    t.updateModal = function (o) {
      var m = getHost().modal;
      if (m && o && o.title) m.titleEl.textContent = o.title;
      return Promise.resolve();
    };

    t.modal = function (opts) {
      opts = Object.assign({}, opts);
      opts.url = new URL(opts.url, base).href;
      opts.ctx = ctx;
      return hostCall('openModal', [opts]);
    };
    t.closeModal = function () { return hostCall('closeModal', [false]); };
    t.popup = function (opts) {
      opts = Object.assign({}, opts);
      if (opts.url) opts.url = new URL(opts.url, base).href;
      opts.ctx = ctx;
      return hostCall('openPopup', [opts, function () { return makeClient({ ctx: ctx, args: args, base: base }); }]);
    };
    t.closePopup = function () { return hostCall('closePopup', []); };
    t.alert = function (opts) { return hostCall('alert', [opts]); };
    // The card back is the task page, in a full-screen modal over the current view.
    t.showCard = function (id) {
      var open = function (name) {
        return hostCall('openModal', [{ title: name || '', url: new URL('./popup.html', base).href, fullscreen: true, args: { cardName: name || '', openSection: 'priority' }, ctx: Object.assign({}, ctx, { card: id }) }]);
      };
      return t.cards('id', 'name').then(function (all) {
        var c = (all || []).filter(function (x) { return x.id === id; })[0];
        return open(c && c.name);
      }, function () { return open(''); });
    };
    t.navigate = function (opts) {
      if (opts && opts.url) TOP.open(opts.url, '_blank', 'noopener');
      return Promise.resolve();
    };

    // REST: the Worker holds the token, the page only needs to believe it is signed in.
    var restApi = {
      isAuthorized: function () { return Promise.resolve(true); },
      getToken: function () { return Promise.resolve('work-session'); },
      authorize: function () { return Promise.resolve('work-session'); },
      clearToken: function () { return Promise.resolve(); },
      storeToken: function () { return Promise.resolve(); },
    };
    t.getRestApi = function () { return restApi; };
    t.authorize = function () { return Promise.resolve('work-session'); };
    t.__setTheme = function (th) { themeListeners.forEach(function (fn) { fn(th); }); };
    return t;
  }

  function AuthDeniedError() {
    var e = new Error('Authorization denied');
    e.name = 'AuthDeniedError';
    return e;
  }

  var sdk = {
    iframe: function () {
      var t = makeClient(frameSetup());
      window.__workClient = t;
      return t;
    },
    // The connector (index.html) is not used here: the views are opened directly.
    initialize: function () {},
    util: { relativeUrl: function (path) { return new URL(path, location.href).href; } },
    restApiError: { AuthDeniedError: AuthDeniedError, InvalidTokenError: AuthDeniedError },
    Promise: Promise,
    __work: true,
  };
  // power-up.min.js, if some page still loads it, must not replace the stand-in.
  try {
    Object.defineProperty(window, 'TrelloPowerUp', { configurable: true, get: function () { return sdk; }, set: function () { /* ignored */ } });
  } catch (e) {
    window.TrelloPowerUp = sdk;
  }
})();
