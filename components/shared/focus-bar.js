/*
 * Role: the focus bar, top centre of the app (in the side-nav top bar). It shows the task in hand and how far it
 * is; when a step is done, from any view, the bar moves like a boss losing life, and the star on the right
 * counts the points that completion earned (focus-bar-model.js says how much). Opening another task shows it.
 *
 *   FocusBar.mount(slot)            side-nav.js calls it with its empty slot
 *   FocusBar.before(t, scope)       CompletionTrello calls it before a progress save: { id, data } as it was
 *   FocusBar.after(t, before, data) and after it: moves the bar, gives or takes back points
 *   FocusBar.focus(id, name)        shows another task (ItemUrl.set('task') calls it too)
 *
 * The task in hand and the points live in localStorage, so every view (and every frame of /app) agrees.
 */
(function (global) {
  'use strict';

  var FOCUS_KEY = 'bl-focus';
  var POINTS_PREFIX = 'bl-points:';
  var KEY = 'cardCompletion';
  var PRIORITY_KEY = 'cardPriority';
  var WON_MS = 2400;

  var M = global.FocusBarModel;
  var state = { t: null, tPromise: null, board: '', id: '', name: '', data: null, cards: {}, names: null, shownPoints: null };
  var ui = null;

  /* ── storage ─────────────────────────────────────────────────────────── */

  function readJson(key, fallback) {
    try {
      var raw = global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function writeJson(key, value) {
    try { global.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode: the bar still works for this page */ }
  }
  function ledger() {
    return readJson(POINTS_PREFIX + (state.board || 'local'), { entries: {} });
  }

  /* ── Trello ──────────────────────────────────────────────────────────── */

  function remember(t) {
    if (!t || state.t) return;
    state.t = t;
    try {
      var ctx = typeof t.getContext === 'function' ? t.getContext() : null;
      if (ctx && ctx.board && ctx.board !== state.board) {
        // A task kept from another board is not in hand on this one.
        if (state.board && state.id) {
          state.id = '';
          state.name = '';
          state.data = null;
          render(false);
        }
        state.board = ctx.board;
        renderPoints(false);
      }
    } catch (e) { /* no context yet */ }
  }

  /** The page's own client when a view already gave one, else a client of the bar's own. */
  function client() {
    if (state.t) return Promise.resolve(state.t);
    if (state.tPromise) return state.tPromise;
    var PT = global.PriorityTrello;
    var make = PT && typeof PT.createIframeClientDeferred === 'function'
      ? PT.createIframeClientDeferred()
      : Promise.resolve(global.TrelloPowerUp && global.TrelloPowerUp.iframe ? global.TrelloPowerUp.iframe() : null);
    state.tPromise = make.then(function (t) { remember(t); return state.t; }, function () { return null; });
    return state.tPromise;
  }

  function resolveId(t, scope) {
    if (scope && scope !== 'card') return String(scope);
    try {
      var ctx = t && typeof t.getContext === 'function' ? t.getContext() : null;
      return ctx && ctx.card ? String(ctx.card) : '';
    } catch (e) { return ''; }
  }

  function normalize(data) {
    var CT = global.CompletionTrello;
    if (!data) return { items: [] };
    try { return CT && CT.normalizeCompletionData ? CT.normalizeCompletionData(data) : data; } catch (e) { return data; }
  }

  function percentOf(data) {
    var CT = global.CompletionTrello;
    try {
      if (CT && CT.computeCardProgress) {
        var p = CT.computeCardProgress(data);
        if (p && typeof p.percent === 'number') return Math.round(p.percent);
      }
    } catch (e) { /* the model's reading below */ }
    return M.percentOf(data);
  }

  function loadCard(t, id) {
    return Promise.resolve(t.get(id, 'shared', KEY)).then(function (d) {
      var data = normalize(d);
      state.cards[id] = data;
      return data;
    });
  }

  function nameOf(t, id) {
    if (state.names && state.names[id]) return Promise.resolve(state.names[id]);
    if (!t || typeof t.cards !== 'function') return Promise.resolve('');
    return Promise.resolve(t.cards('id', 'name')).then(function (list) {
      state.names = state.names || {};
      (list || []).forEach(function (c) { if (c && c.id) state.names[c.id] = c.name || ''; });
      return state.names[id] || '';
    }, function () { return ''; });
  }

  /* ── what the completion layer calls ─────────────────────────────────── */

  function before(t, scope) {
    remember(t);
    var id = resolveId(t, scope);
    if (!id) return Promise.resolve(null);
    if (state.cards[id]) return Promise.resolve({ id: id, data: state.cards[id] });
    return Promise.resolve(t.get(scope, 'shared', KEY)).then(
      // A card that never had progress saved starts at 0, so finishing it in one go still earns its points.
      function (d) { return { id: id, data: normalize(d) }; },
      function () { return { id: id, data: null }; }
    );
  }

  function after(t, prev, data) {
    if (!prev || !prev.id) return;
    remember(t);
    var id = prev.id;
    var next = normalize(data);
    state.cards[id] = next;
    // A save of a task that was already finished (a sync, a re-save) is not work in hand: it must not take the bar.
    var finishedBefore = prev.data && percentOf(prev.data) >= 100 && percentOf(next) >= 100;
    if (!finishedBefore || state.id === id) show(t, id, next);
    if (state.id) writeJson(FOCUS_KEY, { board: state.board, id: state.id, name: state.name, at: Date.now() });
    Promise.resolve(t.get(id, 'shared', PRIORITY_KEY)).catch(function () { return null; }).then(function (priority) {
      return nameOf(t, id).then(function (name) {
        var book = ledger();
        var change = M.diff(id, prev.data, next, priority || {}, book, name);
        if (!change.gains.length && !change.revokes.length) return;
        writeJson(POINTS_PREFIX + (state.board || 'local'), M.apply(book, change));
        var gained = change.gains.reduce(function (s, g) { return s + g.points; }, 0);
        renderPoints(true, gained);
      });
    });
  }

  var lastGesture = 0;
  ['pointerdown', 'keydown'].forEach(function (n) { if (global.addEventListener) global.addEventListener(n, function () { lastGesture = Date.now(); }, true); });

  /** The bar shows the task that moved, or its parent when the task is a linked step of the one in hand. */
  function show(t, id, next) {
    var pct = percentOf(next);
    // Only a person at work takes the bar for another task: a save made by a sync or a page load does not.
    if (state.id !== id && Date.now() - lastGesture > 6000) return;
    if (state.id === id) {
      setData(next, true);
      return;
    }
    if (state.data && M.parentOf(id, { focus: state.data }) === 'focus') {
      setData(M.withLinkedProgress(state.data, id, pct), true);
      return;
    }
    var parent = M.parentOf(id, state.cards);
    if (parent) {
      nameOf(t, parent).then(function (name) {
        setFocus(parent, name, M.withLinkedProgress(state.cards[parent], id, pct));
      });
      return;
    }
    nameOf(t, id).then(function (name) { setFocus(id, name, next); });
  }

  /* ── focus ───────────────────────────────────────────────────────────── */

  function setFocus(id, name, data) {
    var changed = id !== state.id;
    state.id = id;
    if (name) state.name = name;
    else if (changed) state.name = '';
    writeJson(FOCUS_KEY, { board: state.board, id: id, name: state.name });
    if (changed) state.shownPct = null;
    setData(data || state.cards[id] || null, !changed);
    if (!data && !state.cards[id]) {
      client().then(function (t) {
        if (!t || state.id !== id) return null;
        return Promise.all([loadCard(t, id), state.name ? state.name : nameOf(t, id)]).then(function (r) {
          if (state.id !== id) return;
          if (r[1]) state.name = r[1];
          setData(r[0], false);
        });
      }).catch(function () { /* the bar keeps its name only */ });
    }
  }

  function focus(id, name) {
    if (!id) return;
    if (id === state.id) {
      if (name && name !== state.name) { state.name = name; render(false); }
      return;
    }
    setFocus(String(id), name || (state.names && state.names[id]) || '', null);
    dropIfDone(String(id));
  }

  function setData(data, animate) {
    state.data = data;
    render(animate);
  }

  /* ── drawing ─────────────────────────────────────────────────────────── */

  function el(tag, cls, text) {
    var n = global.document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function build(slot) {
    var root = el('div', 'fb');
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', 'Tâche en cours');
    var main = el('div', 'fb-main');
    var head = el('div', 'fb-head');
    var name = el('button', 'fb-name');
    name.type = 'button';
    var count = el('span', 'fb-count');
    head.appendChild(name);
    head.appendChild(count);
    var track = el('div', 'fb-track');
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    var chip = el('div', 'fb-chip');
    var fill = el('div', 'fb-fill');
    track.appendChild(chip);
    track.appendChild(fill);
    main.appendChild(head);
    main.appendChild(track);
    var pct = el('span', 'fb-pct');
    var star = el('button', 'fb-star');
    star.type = 'button';
    star.setAttribute('aria-haspopup', 'dialog');
    var icon = el('i', 'ti ti-star-filled');
    icon.setAttribute('aria-hidden', 'true');
    var points = el('span', 'fb-points', '0');
    star.appendChild(icon);
    star.appendChild(points);
    var gain = el('span', 'fb-gain');
    gain.setAttribute('aria-live', 'polite');
    root.appendChild(main);
    root.appendChild(pct);
    root.appendChild(star);
    root.appendChild(gain);
    slot.appendChild(root);

    // With no task in hand, the name says how to pick one: the search finds it.
    name.addEventListener('click', function () {
      if (state.id) { openCard(state.id); return; }
      var field = global.document.querySelector('.sn-search-input');
      if (field && field.offsetParent) { field.focus(); return; }
      var phone = global.document.querySelector('.mn-search'); // phones: the search of the bottom bar
      if (phone) phone.click();
    });
    star.addEventListener('click', function (e) {
      e.stopPropagation();
      togglePop();
    });
    track.addEventListener('pointerdown', dragProgress);
    ui = { root: root, name: name, count: count, track: track, chip: chip, fill: fill, pct: pct, star: star, points: points, gain: gain, pop: null, wonTimer: 0 };
  }

  /** The task's card back, in the same modal every view opens. */
  function openCard(id) {
    client().then(function (t) { return t && typeof t.showCard === 'function' ? t.showCard(id) : null; }).catch(function () { /* no card back here */ });
  }

  /** Click or drag on the bar sets the progress (same write as the Table bar); release saves, 100 % completes the card. */
  function dragProgress(e) {
    var CQ = global.CardQuick;
    if (e.button !== 0 || !state.id || !CQ || typeof CQ.setCardProgress !== 'function') return;
    e.preventDefault();
    var id = state.id;
    var from = percentOf(state.data || { items: [] });
    var pct = from;
    var track = ui.track;
    function at(ev) {
      var r = track.getBoundingClientRect();
      pct = CQ.pctFromX(r.left, r.width, ev.clientX, pct);
      ui.pct.textContent = pct + '\u00a0%';
      ui.root.classList.toggle('is-done', pct >= 100);
      setWidth(pct, false);
    }
    function end(ev) {
      global.document.removeEventListener('pointermove', at);
      global.document.removeEventListener('pointerup', end);
      global.document.removeEventListener('pointercancel', end);
      ui.root.classList.remove('is-dragging');
      // pointercancel is the browser taking the gesture, not the person letting go: put the value back.
      if (ev.type === 'pointercancel' || pct === from || state.id !== id) { state.shownPct = null; render(false); return; }
      client().then(function (t) { return t ? CQ.setCardProgress(t, id, pct) : null; }).then(function () {
        // The completion save moved the bar through after(); this only covers a save that never reached it.
        if (state.id === id && state.shownPct !== pct) { state.shownPct = null; render(false); }
      }, function () { state.shownPct = null; render(false); });
    }
    ui.root.classList.add('is-dragging');
    try { track.setPointerCapture(e.pointerId); } catch (err) { /* the document listeners still follow */ }
    at(e);
    global.document.addEventListener('pointermove', at);
    global.document.addEventListener('pointerup', end);
    global.document.addEventListener('pointercancel', end);
  }

  function render(animate) {
    if (!ui) return;
    var has = !!state.id;
    ui.root.classList.toggle('is-empty', !has);
    if (!has) ui.root.classList.remove('is-done');
    ui.name.tabIndex = 0;
    ui.name.textContent = has ? state.name || 'Tâche' : 'Choisir une tâche';
    ui.name.title = has ? (state.name || 'Tâche') + ' · ouvrir la carte' : 'Chercher une tâche (Ctrl K)';
    if (!has) {
      ui.name.insertBefore(el('i', 'ti ti-pencil'), ui.name.firstChild);
      ui.count.textContent = '';
      ui.pct.textContent = '';
      setWidth(0, false);
      return;
    }
    var data = state.data || { items: [] };
    var pct = percentOf(data);
    var c = M.counts(data);
    ui.count.textContent = c.total ? c.done + ' / ' + c.total : '';
    ui.count.title = c.total ? c.done + ' étape' + (c.done > 1 ? 's' : '') + ' terminée' + (c.done > 1 ? 's' : '') + ' sur ' + c.total : '';
    ui.pct.textContent = pct + '\u00a0%';
    ui.track.setAttribute('aria-valuenow', String(pct));
    ui.track.setAttribute('aria-label', (state.name || 'Tâche') + ' : ' + pct + ' %');
    var prevPct = state.shownPct;
    state.shownPct = pct;
    setWidth(pct, animate && prevPct != null && prevPct !== pct);
    var won = pct >= 100;
    ui.root.classList.toggle('is-done', won);
    if (animate && won && prevPct != null && prevPct < 100) celebrate();
  }

  /** The chip (light) jumps to the new value at once and the fill catches up: each step reads as a hit. */
  function setWidth(pct, hit) {
    var w = Math.max(0, Math.min(100, pct)) + '%';
    if (!hit) {
      ui.root.classList.add('no-anim');
      ui.chip.style.width = w;
      ui.fill.style.width = w;
      void ui.root.offsetWidth;
      ui.root.classList.remove('no-anim');
      return;
    }
    ui.chip.style.width = w;
    ui.track.classList.remove('is-hit');
    void ui.track.offsetWidth;
    ui.track.classList.add('is-hit');
    global.setTimeout(function () { ui.fill.style.width = w; }, 180);
  }

  function celebrate() {
    global.clearTimeout(ui.wonTimer);
    ui.root.classList.add('is-won');
    ui.wonTimer = global.setTimeout(function () { ui.root.classList.remove('is-won'); }, WON_MS);
  }

  function renderPoints(animate, gained) {
    if (!ui) return;
    var to = M.total(ledger());
    var from = state.shownPoints == null ? to : state.shownPoints;
    state.shownPoints = to;
    ui.star.title = to + ' points';
    ui.star.setAttribute('aria-label', to + ' points, voir le détail');
    if (ui.pop) fillPop();
    if (!animate || from === to || reducedMotion()) {
      ui.points.textContent = String(to);
      return;
    }
    if (gained) floatGain('+' + gained);
    ui.star.classList.remove('is-gain');
    void ui.star.offsetWidth;
    ui.star.classList.add('is-gain');
    var start = null;
    var dur = 900;
    var step = function (now) {
      if (start == null) start = now;
      var k = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - k, 3);
      ui.points.textContent = String(Math.round(from + (to - from) * eased));
      if (k < 1) global.requestAnimationFrame(step);
    };
    global.requestAnimationFrame(step);
  }

  function floatGain(text) {
    ui.gain.textContent = text;
    ui.gain.classList.remove('is-up');
    void ui.gain.offsetWidth;
    ui.gain.classList.add('is-up');
  }

  function reducedMotion() {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* ── the star's detail ───────────────────────────────────────────────── */

  function togglePop() {
    if (ui.pop) { closePop(); return; }
    ui.pop = el('div', 'fb-pop');
    ui.pop.setAttribute('role', 'dialog');
    ui.pop.setAttribute('aria-label', 'Points');
    ui.root.appendChild(ui.pop);
    ui.star.setAttribute('aria-expanded', 'true');
    fillPop();
    global.document.addEventListener('click', outside, true);
    global.document.addEventListener('keydown', onKey, true);
  }
  function closePop() {
    if (!ui.pop) return;
    ui.pop.remove();
    ui.pop = null;
    ui.star.setAttribute('aria-expanded', 'false');
    global.document.removeEventListener('click', outside, true);
    global.document.removeEventListener('keydown', onKey, true);
  }
  function outside(e) {
    if (ui.pop && !ui.root.contains(e.target)) closePop();
  }
  function onKey(e) {
    if (e.key === 'Escape') closePop();
  }

  function fillPop() {
    var book = ledger();
    var pop = ui.pop;
    pop.textContent = '';
    var head = el('div', 'fb-pop-total');
    head.appendChild(el('i', 'ti ti-star-filled'));
    head.appendChild(el('strong', null, String(M.total(book))));
    head.appendChild(el('span', null, 'points sur ce tableau'));
    pop.appendChild(head);
    var list = M.recent(book);
    if (!list.length) {
      pop.appendChild(el('p', 'fb-pop-empty', 'Terminez une étape pour gagner vos premiers points.'));
    } else {
      var ul = el('ul', 'fb-pop-list');
      list.forEach(function (g) {
        var li = el('li', g.kind === 'task' ? 'is-task' : '');
        li.appendChild(el('span', 'fb-pop-p', '+' + g.p));
        li.appendChild(el('i', 'ti ti-' + (g.kind === 'task' ? 'flag' : 'circle-check')));
        li.appendChild(el('span', 'fb-pop-label', g.label || (g.kind === 'task' ? 'Tâche terminée' : 'Étape terminée')));
        ul.appendChild(li);
      });
      pop.appendChild(ul);
    }
    pop.appendChild(el('p', 'fb-pop-how', 'Calculés à chaque étape ou tâche terminée : estimation, difficulté (facilité), portée (impact) et urgence. Une tâche entière vaut plus que ses étapes. Annuler une complétion retire ses points.'));
  }

  /* ── wiring ──────────────────────────────────────────────────────────── */

  function clearFocus(save) {
    state.id = '';
    state.name = '';
    state.data = null;
    state.shownPct = null;
    if (save) writeJson(FOCUS_KEY, { board: state.board, id: '', name: '' });
    render(false);
  }

  /** A remembered task that was finished since is not "the task in hand": the bar goes back to its empty state. */
  function dropIfDone(id) {
    client().then(function (t) {
      if (!t || state.id !== id) return null;
      return loadCard(t, id).then(function (d) {
        if (state.id !== id || !d || percentOf(d) < 100) return;
        clearFocus(true);
      });
    }).catch(function () { /* keep the remembered task */ });
  }

  function mount(slot) {
    if (!slot || ui || !M) return;
    build(slot);
    var saved = readJson(FOCUS_KEY, null);
    var fromUrl = global.ItemUrl && global.ItemUrl.read ? global.ItemUrl.read('task') : '';
    if (fromUrl) focus(fromUrl, '');
    else if (saved && saved.id) {
      state.board = saved.board || state.board;
      focus(saved.id, saved.name || '');
      dropIfDone(saved.id);
    } else render(false);
    renderPoints(false);
    client().then(function () { renderPoints(false); });
  }

  if (global.ItemUrl && typeof global.ItemUrl.listen === 'function') {
    global.ItemUrl.listen(function (kind, id, name) {
      if (kind === 'task') focus(id, name);
    });
  }

  // Another view (or frame of /app) moved the focus or earned points.
  if (global.addEventListener) {
    global.addEventListener('storage', function (e) {
      if (!ui || !e.key) return;
      if (e.key === FOCUS_KEY) {
        var f = readJson(FOCUS_KEY, null);
        if (!f || !f.id) { if (state.id) clearFocus(false); return; }
        delete state.cards[f.id]; // read it fresh: the other view just saved it
        if (f.id !== state.id) { setFocus(f.id, f.name || '', null); dropIfDone(f.id); }
        else client().then(function (t) {
          if (t && state.id === f.id) return loadCard(t, f.id).then(function (d) { if (state.id === f.id) setData(d, true); });
        }).catch(function () {});
      } else if (e.key.indexOf(POINTS_PREFIX) === 0) {
        renderPoints(true);
      }
    });
  }

  global.FocusBar = { mount: mount, before: before, after: after, focus: focus };
})(typeof window !== 'undefined' ? window : globalThis);
