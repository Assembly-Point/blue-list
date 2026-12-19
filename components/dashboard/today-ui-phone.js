/**
 * today-ui: the saved boards and the phone preview.
 * One board for the computer, one for the phone (used under 640px and in the preview), kept in the
 * member's private data so the phone shows what was arranged on the computer. localStorage is the cache.
 * Order and shared names: see today-ui.parts.json and docs/architecture.md.
 */
(function (global) {
  'use strict';

  var S = (global.TodayUiParts = global.TodayUiParts || {});
  var P = (global.TodayUiPartsMountCreate = global.TodayUiPartsMountCreate || { list: [] });

  var DATA_KEY = 'todayLayout';
  var PHONE_MAX = 640;
  var SIZE = { w: [320, 500, 390], h: [420, 1000, 600] }; // min, max, default (px)

  function clampSize(axis, value) {
    var s = SIZE[axis];
    var n = Math.round(Number(value)) || s[2];
    return Math.max(s[0], Math.min(s[1], n));
  }

  function asStore(raw) {
    if (!raw || typeof raw !== 'object') return { desk: null, phone: null };
    if (Array.isArray(raw.items)) return { desk: raw, phone: null }; // saved before the phone board
    return { desk: raw.desk || null, phone: raw.phone || null };
  }

  P.list.push({
    define: function (M) {
    M.store = function store() {
      if (M.ui.store) return M.ui.store;
      var parsed = null;
      try { parsed = JSON.parse(S.recall(S.KEYS.layout)); } catch (e) { parsed = null; }
      M.ui.store = asStore(parsed);
      return M.ui.store;
    };
    M.pullLayout = function pullLayout() {
      var t = M.api.t;
      if (M.ui.pulled || !t || typeof t.get !== 'function') return;
      M.ui.pulled = true;
      Promise.resolve(t.get('member', 'private', DATA_KEY)).then(function (saved) {
        if (!saved || M.ui.edited) return;
        var next = asStore(saved);
        if (JSON.stringify(next) === JSON.stringify(M.store())) return;
        M.ui.store = next;
        S.remember(S.KEYS.layout, JSON.stringify(next));
        if (M.api.section() === 'today' && !M.isBusy()) M.api.rerender();
      }).catch(function () { /* the cached board stays */ });
    };
    M.saveStore = function saveStore() {
      M.ui.edited = true;
      var store = M.store();
      S.remember(S.KEYS.layout, JSON.stringify(store));
      var t = M.api.t;
      if (!t || typeof t.set !== 'function') return;
      Promise.resolve(t.set('member', 'private', DATA_KEY, store)).catch(function () {
        if (M.api.setStatus) M.api.setStatus('Disposition gardée sur cet appareil seulement.', 'error');
      });
    };
    M.loadLayout = function loadLayout() {
      var L = S.TM().layout;
      var store = M.store();
      if (!M.ui.phone) M.ui.layout = L.normalize(store.desk);
      else if (store.phone) M.ui.layout = L.normalize(store.phone);
      else {
        // Never arranged for the phone: the computer board, stacked.
        var desk = L.normalize(store.desk);
        M.ui.layout = { v: desk.v, titles: desk.titles, items: L.present(desk, true) };
      }
      return M.ui.layout;
    };
    M.commitLayout = function commitLayout(next) {
      M.ui.layout = S.TM().layout.normalize(next);
      M.store()[M.ui.phone ? 'phone' : 'desk'] = M.ui.layout;
      M.saveStore();
      M.api.rerender();
    };
    M.resetLayoutEntry = function resetLayoutEntry() {
      var L = S.TM().layout;
      if (M.ui.phone ? !M.store().phone : L.same(M.ui.layout, L.defaults())) return null;
      return {
        id: 'layout:reset',
        label: M.ui.phone ? 'Comme à l’ordinateur' : 'Disposition d’origine',
        icon: 'rotate',
        action: function () {
          M.store()[M.ui.phone ? 'phone' : 'desk'] = null;
          M.saveStore();
          M.api.rerender();
        },
      };
    };
    /** Sets M.ui.phone and M.ui.narrow from the preview switch and the room there is. */
    M.measure = function measure(width) {
      M.ui.realPhone = width > 0 && width < PHONE_MAX;
      M.ui.phone = M.ui.framed || M.ui.realPhone;
      M.ui.narrow = M.ui.phone || (width > 0 && width < 900);
    };
    /** Stacked board shorter than the screen: its last widget grows over the room left, instead of a blank band. */
    M.fillHeight = function fillHeight() {
      var page = M.ui.root;
      var board = M.ui.boardEl;
      if (!page || !board || !page.isConnected || !M.ui.narrow || M.ui.framed || M.ui.arrange || M.ui.widgetGesture) return;
      var last = null;
      board.querySelectorAll('.td-widget').forEach(function (w) { if (w._geom && (!last || w._geom.r > last._geom.r)) last = w; });
      if (!last) return;
      last.style.gridRow = (last._geom.r + 1) + ' / span ' + last._geom.h;
      var pad = global.getComputedStyle(page);
      var room = page.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom) - board.offsetHeight;
      var rows = Math.floor(room / S.TM().layout.ROW);
      if (rows > 0) last.style.gridRow = (last._geom.r + 1) + ' / span ' + (last._geom.h + rows);
    };
    M.watchWidth = function watchWidth(container) {
      if (M.ui.watched || !global.ResizeObserver) return;
      M.ui.watched = true;
      new ResizeObserver(function () {
        if (M.ui.widgetGesture || M.ui.editing) return;
        var was = M.ui.phone + ' ' + M.ui.narrow;
        M.measure(container.clientWidth || 0);
        if (was !== M.ui.phone + ' ' + M.ui.narrow && M.ui.root && M.ui.root.isConnected && M.api.section() === 'today') M.api.rerender();
        else M.fillHeight();
      }).observe(container);
    };
    M.readFrame = function readFrame() {
      var q = new URLSearchParams(global.location.search);
      M.ui.framed = q.get('phone') === '1';
      var size = String(S.recall(S.KEYS.phone) || '').split('x');
      M.ui.phoneW = clampSize('w', size[0]);
      M.ui.phoneH = clampSize('h', size[1]);
    };
    M.toggleFrame = function toggleFrame() {
      M.ui.framed = !M.ui.framed;
      var url = new URL(global.location.href);
      if (M.ui.framed) url.searchParams.set('phone', '1');
      else url.searchParams.delete('phone');
      global.history.replaceState(global.history.state, '', url.href);
      M.api.rerender();
    };
    M.phoneButton = function phoneButton() {
      if (M.ui.realPhone) return null;
      var label = M.ui.framed ? 'Vue ordinateur' : 'Vue mobile';
      return S.h('button', {
        class: 'td-icon td-arrange' + (M.ui.framed ? ' is-on' : ''),
        type: 'button',
        title: label,
        'aria-label': label,
        'aria-pressed': M.ui.framed ? 'true' : 'false',
        onclick: function (e) { e.stopPropagation(); M.toggleFrame(); },
      }, [S.icon('device-mobile')]);
    };
    /** The board inside a phone-sized frame, resized from its corner. */
    M.frame = function frame(board) {
      var screen = S.h('div', { class: 'td-frame-screen' }, [board]);
      var grip = S.h('span', { class: 'td-frame-grip', title: 'Changer la taille' });
      var size = S.h('span', { class: 'td-frame-size', text: M.ui.phoneW + ' × ' + M.ui.phoneH });
      var box = S.h('div', { class: 'td-frame', style: 'width:' + M.ui.phoneW + 'px;height:' + M.ui.phoneH + 'px' }, [screen, grip]);
      grip.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        e.preventDefault();
        var x0 = e.clientX;
        var y0 = e.clientY;
        var w0 = box.offsetWidth;
        var h0 = box.offsetHeight;
        M.ui.widgetGesture = true;
        function move(ev) {
          M.ui.phoneW = clampSize('w', w0 + 2 * (ev.clientX - x0)); // centred: both sides move
          M.ui.phoneH = clampSize('h', h0 + (ev.clientY - y0));
          box.style.width = M.ui.phoneW + 'px';
          box.style.height = M.ui.phoneH + 'px';
          size.textContent = M.ui.phoneW + ' × ' + M.ui.phoneH;
        }
        function up() {
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', up);
          document.removeEventListener('pointercancel', up);
          M.ui.widgetGesture = false;
          S.remember(S.KEYS.phone, M.ui.phoneW + 'x' + M.ui.phoneH);
        }
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up);
        document.addEventListener('pointercancel', up);
      });
      return S.h('div', { class: 'td-stage' }, [size, box]);
    };
    },
    run: function () {},
  });
})(typeof window !== 'undefined' ? window : this);
