/*
 * Role: card timers ("Minuteur"). One timer per card, stored board-level in Trello plugin data so it
 * follows the user across devices, fired in the open tab (chime, Notification, toast) and, when no tab
 * handled it, by the Worker's minute cron (email).
 *
 *   Timers.parseDuration('2 h 30')            → minutes (number) or null
 *   Timers.formatRemaining(ms)                → '12 min', '2 h 05', '45 s'
 *   Timers.list(t) / set(t, card, minutes, label) / cancel(t, cardId) → Promise
 *   Timers.pause(t, cardId) / resume(t, cardId) / extend(t, cardId, minutes) → Promise<timer>
 *   Timers.stateOf(timer, now)                → 'running' | 'paused' | 'finished'
 *   Timers.remainingMs(timer, now) / progressOf(timer, now) / formatClock(ms)   (pure)
 *   Timers.start(t, { onFire(timer), onChange(list) })  → stop()   (1 s ticker, fires each timer once)
 *   Timers.menuItem(ctx)                      → context-menu item opening the popover (ctx: t, cardId, cardName, anchor)
 *
 * Record: { id, cardId, title, endsAt, label, startedAt, durationMs, pausedAt?, remainingMs?, firedAt? }.
 * Paused: pausedAt + remainingMs hold the real time left and endsAt is parked 30 days ahead, so the Worker (which
 * only reads endsAt and firedAt) never emails a paused timer. Old records (endsAt only) stay valid.
 * The finish goes through BlueNotify.send once per timer (notify-client.js).
 * Pure helpers are exported for unit tests.
 */
(function (global) {
  'use strict';

  var KEY = 'cardTimers';
  var MAX_MINUTES = 60 * 24 * 30;
  var UNIT = { s: 1 / 60, sec: 1 / 60, m: 1, min: 1, mn: 1, h: 60, hr: 60, j: 1440, d: 1440 };

  /** "2 h 30", "45 min", "1h", "90", "1 j", "1,5 h" → minutes. A bare number is minutes. */
  function parseDuration(text) {
    var s = String(text == null ? '' : text).toLowerCase().replace(/,/g, '.').replace(/\b(heures?|minutes?|jours?|secondes?)\b/g, function (w) {
      return { h: 'h', m: 'min', j: 'j', s: 's' }[w.charAt(0)];
    }).trim();
    if (!s) return null;
    var hm = s.match(/^(\d+):(\d{1,2})$/);
    if (hm) return clamp(Number(hm[1]) * 60 + Number(hm[2]));
    if (/^\d+(\.\d+)?$/.test(s)) return clamp(Number(s));
    var re = /(\d+(?:\.\d+)?)\s*(sec|min|mn|hr|[smhjd])(?![a-z])\s*/g;
    var total = 0;
    var used = 0;
    var m;
    while ((m = re.exec(s))) {
      total += Number(m[1]) * UNIT[m[2]];
      used += m[0].length;
    }
    // "2 h 30": a trailing bare number continues in the next smaller unit.
    var tail = s.slice(used).trim().match(/^(\d+)$/);
    if (tail && used) {
      if (/h(r)?\s*$/.test(s.slice(0, used).trim())) total += Number(tail[1]);
      else return null;
      used = s.length;
    }
    if (!used || s.slice(used).trim()) return null;
    return clamp(total);
  }

  function clamp(min) {
    if (!isFinite(min) || min <= 0) return null;
    return Math.min(MAX_MINUTES, Math.max(1 / 60, min));
  }

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function formatRemaining(ms) {
    var sec = Math.max(0, Math.ceil(ms / 1000));
    if (sec < 90) return sec + ' s';
    var min = Math.ceil(sec / 60);
    if (min < 60) return min + ' min';
    var h = Math.floor(min / 60);
    if (h < 24) return h + ' h ' + pad(min % 60);
    var d = Math.floor(h / 24);
    return d + ' j' + (h % 24 ? ' ' + (h % 24) + ' h' : '');
  }

  function norm(raw) {
    var map = raw && typeof raw === 'object' ? raw : {};
    var out = {};
    Object.keys(map).forEach(function (id) {
      var x = map[id];
      if (x && x.endsAt && !isNaN(Date.parse(x.endsAt))) out[id] = x;
    });
    return out;
  }

  /** Timers whose end has passed and that nobody announced yet. */
  function dueTimers(map, now) {
    return Object.keys(map || {}).map(function (id) { return map[id]; }).filter(function (x) {
      return !x.firedAt && !isPaused(x) && Date.parse(x.endsAt) <= now;
    });
  }

  function upsert(map, timer) {
    var out = Object.assign({}, map);
    out[timer.cardId] = timer;
    return out;
  }

  function without(map, cardId) {
    var out = Object.assign({}, map);
    delete out[cardId];
    return out;
  }

  var PARK_MS = 30 * 86400000;

  function isPaused(x) { return !!(x && x.pausedAt && x.remainingMs != null); }

  /** Milliseconds left: the stored remainder while paused, else time to endsAt (never negative). */
  function remainingMs(x, now) {
    if (isPaused(x)) return Math.max(0, Number(x.remainingMs) || 0);
    return Math.max(0, Date.parse(x.endsAt) - (now == null ? Date.now() : now));
  }

  function stateOf(x, now) {
    if (isPaused(x)) return 'paused';
    if (x.firedAt || Date.parse(x.endsAt) <= (now == null ? Date.now() : now)) return 'finished';
    return 'running';
  }

  /** 0..1 of the countdown already spent. Old records without durationMs read as 0. */
  function progressOf(x, now) {
    var total = Number(x.durationMs) || 0;
    if (total <= 0) return stateOf(x, now) === 'finished' ? 1 : 0;
    return Math.min(1, Math.max(0, 1 - remainingMs(x, now) / total));
  }

  /** "12:05" under an hour, "1:02:05" above. */
  function formatClock(ms) {
    var sec = Math.max(0, Math.ceil(ms / 1000));
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    return h ? h + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s);
  }

  function pauseRecord(x, now) {
    if (stateOf(x, now) !== 'running') return x;
    return Object.assign({}, x, { pausedAt: new Date(now).toISOString(), remainingMs: remainingMs(x, now), endsAt: new Date(now + PARK_MS).toISOString() });
  }

  function resumeRecord(x, now) {
    if (!isPaused(x)) return x;
    var next = Object.assign({}, x, { endsAt: new Date(now + remainingMs(x, now)).toISOString() });
    delete next.pausedAt;
    delete next.remainingMs;
    return next;
  }

  /**
   * Adds time. Running or paused: the countdown grows. Finished: a new countdown of that length starts,
   * with a new id so it is announced (and mailed by the Worker) on its own.
   */
  function extendRecord(x, minutes, now) {
    var add = Math.round(minutes * 60000);
    if (!(add > 0)) return x;
    var st = stateOf(x, now);
    if (st === 'finished') {
      return {
        id: x.cardId + ':' + now,
        cardId: x.cardId,
        title: x.title,
        label: x.label || '',
        startedAt: new Date(now).toISOString(),
        durationMs: add,
        endsAt: new Date(now + add).toISOString(),
      };
    }
    var base = Number(x.durationMs) || remainingMs(x, now);
    if (st === 'paused') return Object.assign({}, x, { remainingMs: remainingMs(x, now) + add, durationMs: base + add });
    return Object.assign({}, x, { endsAt: new Date(Date.parse(x.endsAt) + add).toISOString(), durationMs: base + add });
  }

  /* ── Storage ─────────────────────────────────────────────────────── */

  var cache = {};
  var cacheSig = '';

  /** Running or paused timer of a card from the last read (no I/O), for the chips views draw. */
  function running(cardId) {
    var x = cache[cardId];
    return x && !x.firedAt ? x : null;
  }

  /** Any timer of a card (running, paused or finished) from the last read (no I/O). */
  function forCard(cardId) {
    return cache[cardId] || null;
  }

  /** "14 h 30", "demain 14 h 30", or "3/11 14 h 30". */
  function endLabel(timer) {
    var d = new Date(timer.endsAt);
    if (isPaused(timer)) return 'en pause';
    var hm = d.getHours() + ' h ' + pad(d.getMinutes());
    var n = new Date();
    var days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 86400000);
    if (days === 1) return 'demain ' + hm;
    if (days > 1) return d.getDate() + '/' + (d.getMonth() + 1) + ' ' + hm;
    return hm;
  }

  function remember(map) {
    cache = map;
    var sig = Object.keys(map).sort().map(function (k) { return map[k].id + '@' + map[k].endsAt + (map[k].pausedAt ? '~' : '') + (map[k].firedAt ? '!' : ''); }).join('|');
    if (sig !== cacheSig) {
      var initial = cacheSig === '' && sig === '';
      cacheSig = sig;
      if (!initial && global.dispatchEvent && typeof global.CustomEvent === 'function') global.dispatchEvent(new CustomEvent('timers-changed'));
    }
    return map;
  }

  function load(t) {
    return Promise.resolve(t.get('board', 'shared', KEY)).then(norm).then(remember);
  }

  function noteFor(timer, url) {
    return {
      kind: 'timer',
      title: 'Minuteur terminé : ' + (timer.title || 'carte'),
      body: timer.label || '',
      url: url,
      key: 'timer:' + timer.cardId,
      cardId: timer.cardId,
    };
  }

  /**
   * In the open app the server announces the end (push, email, Telegram...), even with every tab closed: each
   * change made here plans the running timers again and takes back the ones paused, stopped or removed.
   * A finished timer is left alone: the server is announcing it at that very moment.
   */
  function plan(before, map) {
    var N = global.BlueNotify;
    if (!N || !N.remote) return;
    var now = Date.now();
    Object.keys(map).forEach(function (cardId) {
      var x = map[cardId];
      var old = before[cardId];
      var state = stateOf(x, now);
      var was = old ? stateOf(old, now) : '';
      if (state === 'running') {
        if (was !== 'running' || old.id !== x.id || old.endsAt !== x.endsAt) N.schedule(noteFor(x, '/app/popup?__card=' + encodeURIComponent(cardId)), Date.parse(x.endsAt));
      } else if (state === 'paused' && was !== 'paused') N.cancel('timer:' + cardId);
    });
    Object.keys(before).forEach(function (cardId) {
      if (!map[cardId] && stateOf(before[cardId], now) === 'running') N.cancel('timer:' + cardId);
    });
  }

  function save(t, map) {
    var before = cache || {};
    return Promise.resolve(t.set('board', 'shared', KEY, map)).then(function () {
      plan(before, map);
      return remember(map);
    });
  }

  function list(t) {
    return load(t).then(function (map) {
      return Object.keys(map).map(function (id) { return map[id]; }).sort(function (a, b) {
        return Date.parse(a.endsAt) - Date.parse(b.endsAt);
      });
    });
  }

  function set(t, card, minutes, label) {
    var ms = Math.round(minutes * 60000);
    return load(t).then(function (map) {
      var now = Date.now();
      var timer = {
        id: card.id + ':' + now,
        cardId: card.id,
        title: card.name || '',
        endsAt: new Date(now + ms).toISOString(),
        label: label || '',
        startedAt: new Date(now).toISOString(),
        durationMs: ms,
      };
      return save(t, upsert(map, timer)).then(function () { return timer; });
    });
  }

  function cancel(t, cardId) {
    return load(t).then(function (map) {
      if (!map[cardId]) return map;
      return save(t, without(map, cardId));
    });
  }

  /** Applies fn(record, now) to the card's record and saves it; resolves with the new record. */
  function change(t, cardId, fn) {
    return load(t).then(function (map) {
      var cur = map[cardId];
      if (!cur) throw new Error('Minuteur introuvable');
      var next = fn(cur, Date.now());
      if (next === cur) return cur;
      return save(t, upsert(map, next)).then(function () { return next; });
    });
  }

  function pause(t, cardId) { return change(t, cardId, pauseRecord); }
  function resume(t, cardId) { return change(t, cardId, resumeRecord); }
  function extend(t, cardId, minutes) {
    return change(t, cardId, function (x, now) { return extendRecord(x, minutes, now); });
  }

  /** Marks the timer fired. Resolves true only for the call that did it (another frame may have been first). */
  function markFired(t, id) {
    return load(t).then(function (map) {
      var key = Object.keys(map).filter(function (k) { return map[k].id === id; })[0];
      if (!key || map[key].firedAt || isPaused(map[key])) return false;
      var next = Object.assign({}, map);
      next[key] = Object.assign({}, map[key], { firedAt: new Date().toISOString() });
      return save(t, next).then(function () { return true; });
    });
  }

  /* ── Announcing ──────────────────────────────────────────────────── */

  var announced = {};

  /** Chime, then the one notification call (BlueNotify.send) for this timer. */
  function announce(timer) {
    if (announced[timer.id]) return;
    announced[timer.id] = true;
    var AG = global.AgentGuides;
    if (AG && typeof AG.chime === 'function') AG.chime(true);
    // In the open app the server already announces it at its time (see plan): the page only chimes and shows its toast.
    if (!global.BlueNotify || global.BlueNotify.remote) return;
    var note = noteFor(timer, timer.cardId ? '?task=' + encodeURIComponent(timer.cardId) : '');
    note.key = timer.id;
    global.BlueNotify.send(note).catch(function () { /* delivery is best effort */ });
  }

  function askPermission() {
    try {
      if (global.Notification && Notification.permission === 'default' && Notification.requestPermission) Notification.requestPermission();
    } catch (err) { /* ignore */ }
  }

  /**
   * Looks at the local copy every second and re-reads the store every 5 s and on tab focus. Each due timer is
   * claimed (firedAt written) first; only the claimer announces it, so two frames of the app never both do.
   * onFire(timer) lets the host show a toast; onChange(list) runs after each store change.
   */
  function start(t, hooks) {
    hooks = hooks || {};
    var busy = false;
    var n = 0;
    function tick(force) {
      if (busy) return;
      if (!force && n++ % 5 !== 0 && !dueTimers(cache, Date.now()).length) return;
      busy = true;
      load(t).then(function (map) {
        var due = dueTimers(map, Date.now());
        if (!due.length) return null;
        return Promise.all(due.map(function (x) {
          return markFired(t, x.id).then(function (mine) {
            if (!mine) return;
            announce(x);
            if (typeof hooks.onFire === 'function') hooks.onFire(x);
          });
        })).then(function () {
          if (typeof hooks.onChange === 'function') return list(t).then(hooks.onChange);
          return null;
        });
      }).then(function () { busy = false; }, function () { busy = false; });
    }
    var iv = setInterval(tick, 1000);
    var onVis = function () { if (!document.hidden) tick(true); };
    if (global.document && document.addEventListener) document.addEventListener('visibilitychange', onVis);
    tick(true);
    return function stop() {
      clearInterval(iv);
      if (global.document && document.removeEventListener) document.removeEventListener('visibilitychange', onVis);
    };
  }

  /** Marks the card done through the shared complete path (CardQuick.setProgress: progress 100 and the done list). */
  function completeCard(t, cardId) {
    var CQ = global.CardQuick;
    if (!CQ || typeof CQ.completeCard !== 'function') return Promise.reject(new Error('Carte indisponible'));
    return CQ.completeCard(t, cardId);
  }

  function toast(timer, t) {
    if (!global.document || !document.body) return;
    var n = document.createElement('div');
    n.className = 'tm-toast';
    n.setAttribute('role', 'status');
    var text = document.createElement('div');
    text.className = 'tm-toast-text';
    text.textContent = 'Minuteur terminé : ' + (timer.title || 'carte');
    var actions = document.createElement('div');
    actions.className = 'tm-toast-actions';
    function close() {
      if (global.removeEventListener) global.removeEventListener('timers-changed', onChanged);
      if (n.parentNode) n.parentNode.removeChild(n);
    }
    // Handled from the card (extended, completed, cleared): the toast has nothing left to offer.
    function onChanged() {
      var cur = forCard(timer.cardId);
      if (!cur || cur.id !== timer.id) close();
    }
    if (global.addEventListener) global.addEventListener('timers-changed', onChanged);
    function act(label, run) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tm-toast-btn';
      b.textContent = label;
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        b.disabled = true;
        run().then(close, function () {
          b.disabled = false;
          text.textContent = 'Action impossible, réessayez';
        });
      });
      actions.appendChild(b);
    }
    act('+5 min', function () { return extend(t, timer.cardId, 5); });
    act('Marquer terminée', function () {
      return completeCard(t, timer.cardId).then(function () { return cancel(t, timer.cardId); });
    });
    n.appendChild(text);
    n.appendChild(actions);
    text.addEventListener('click', function () {
      try { if (t && t.showCard) t.showCard(timer.cardId); } catch (err) { /* not in Trello */ }
      close();
    });
    document.body.appendChild(n);
    setTimeout(close, 30000);
  }

  // Not named `running`: that would overwrite the running(cardId) function above (Kanban failed to load).
  var tickerStarted = false;

  /** Starts the ticker once per page, with a built-in toast. Safe to call from every view. */
  function ensure(t) {
    if (tickerStarted || !t || typeof t.get !== 'function') return;
    tickerStarted = true;
    start(t, { onFire: function (x) { toast(x, t); } });
  }

  /** Menu item shared by every view; the popover itself is CardFields kind 'timer'. */
  function menuItem(ctx) {
    return {
      icon: 'alarm',
      label: 'Minuteur…',
      action: function () {
        if (global.CardFields) global.CardFields.open('timer', ctx);
      },
    };
  }

  global.Timers = {
    KEY: KEY,
    PRESETS: [['5 min', 5], ['15 min', 15], ['30 min', 30], ['1 h', 60]],
    parseDuration: parseDuration,
    formatRemaining: formatRemaining,
    dueTimers: dueTimers,
    upsert: upsert,
    without: without,
    list: list,
    running: running,
    endLabel: endLabel,
    set: set,
    cancel: cancel,
    pause: pause,
    resume: resume,
    extend: extend,
    forCard: forCard,
    stateOf: stateOf,
    remainingMs: remainingMs,
    progressOf: progressOf,
    formatClock: formatClock,
    pauseRecord: pauseRecord,
    resumeRecord: resumeRecord,
    extendRecord: extendRecord,
    completeCard: completeCard,
    start: start,
    ensure: ensure,
    askPermission: askPermission,
    menuItem: menuItem,
  };
})(typeof window !== 'undefined' ? window : this);
