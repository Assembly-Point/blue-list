/*
 * Role: every panel that is not the left menu can be resized and folded the same way: right panels (Parcours
 * queue, Kanban detail, Mindmap card), bottom panels (Parcours detail) and top bars (page top bar, Parcours bar).
 * A drag handle on the edge facing the content resizes it, a small chevron on that handle folds or unfolds it,
 * double-click resets it, arrow keys resize. Size and fold are remembered per panel. The panel carries
 * data-pr-size="compact|regular|collapsed" so its CSS can show less or more.
 * Handles live in one fixed layer, so a panel with overflow, or one that a view redraws, keeps its handle.
 * Loaded by side-nav.js on every page that has the shell. Exposes window.PanelResize.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PanelResize = api;
})(typeof window !== 'undefined' ? window : globalThis, function (global) {
  'use strict';

  var PREFIX = 'tp-panel:';
  var GRIP = 8;

  // edge: the side of the panel that carries the handle. size: width for left/right, height for top/bottom.
  var PANELS = [
    { sel: '.jy-queue', key: 'jy-queue', edge: 'left', min: 200, max: 600, rail: 28, compactAt: 260 },
    { sel: '.kb-detail', key: 'kb-detail', edge: 'left', min: 240, max: 720, rail: 28, compactAt: 280 },
    { sel: '.mm-panel', key: 'mm-panel', edge: 'left', min: 240, max: 720, rail: 28, compactAt: 280 },
    { sel: '.dc-taskpanel', key: 'dc-taskpanel', edge: 'left', min: 260, max: 760, rail: 28, compactAt: 300 },
    { sel: '.dc-outline', key: 'dc-outline', edge: 'left', min: 160, max: 480, rail: 28, compactAt: 180 },
    { sel: '.dh-list', key: 'dh-list', edge: 'left', min: 200, max: 520, rail: 28, compactAt: 240 },
    { sel: '.cp-aside', key: 'cp-aside', edge: 'left', min: 220, max: 560, rail: 28, compactAt: 0, cssVar: '--cp-aside-w' },
    { sel: '.cp-rail', key: 'cp-rail', edge: 'right', min: 120, max: 320, rail: 28, compactAt: 0, cssVar: '--cp-rail-w' },
    { sel: '.cal-side', key: 'cal-side', edge: 'right', min: 200, max: 480, rail: 28, compactAt: 0 },
    { sel: '.tf-panel', key: 'tf-panel', edge: 'left', min: 280, max: 720, rail: 28, compactAt: 0, cssVar: '--tf-w', noFold: true },
    { sel: '.k-drawer', key: 'k-drawer', edge: 'right', min: 200, max: 480, rail: 28, compactAt: 0, cssVar: '--k-drawer-w' },
    { sel: '.agent-chats-layout > .agent-chats', key: 'agent-chats', edge: 'right', min: 180, max: 480, rail: 28, compactAt: 0 },
    { sel: '.jy-detail', key: 'jy-detail', edge: 'top', min: 56, max: 640, rail: 16, compactAt: 90 },
    { sel: '.jy-bar', key: 'jy-bar', edge: 'bottom', min: 44, max: 160, rail: 14, compactAt: 0 },
    { sel: '.sn-top', key: 'top', edge: 'bottom', min: 44, max: 96, rail: 14, compactAt: 0, cssVar: '--sn-h' }
  ];

  /** Pure: turns a dragged size into the size to show and whether the panel folds. */
  function resolve(size, spec, limit) {
    var n = Number(size);
    if (!isFinite(n)) n = spec.min;
    var hi = Math.max(spec.min, Math.min(spec.max, limit || spec.max));
    if (!spec.noFold && n < spec.min * 0.6) return { size: spec.rail, collapsed: true };
    return { size: Math.round(Math.max(spec.min, Math.min(hi, n))), collapsed: false };
  }

  /** Pure: the chevron of a panel's handle; it points where a click will move the edge. */
  function chevron(edge, collapsed) {
    var dir = { left: ['right', 'left'], right: ['left', 'right'], top: ['down', 'up'], bottom: ['up', 'down'] }[edge];
    return 'ti ti-chevron-' + dir[collapsed ? 1 : 0];
  }

  function density(size, spec, collapsed) {
    if (collapsed) return 'collapsed';
    return spec.compactAt && size < spec.compactAt ? 'compact' : 'regular';
  }

  function read(key) {
    try {
      var raw = global.localStorage && global.localStorage.getItem(PREFIX + key);
      var v = raw && JSON.parse(raw);
      return v && typeof v === 'object' ? v : null;
    } catch (e) { return null; }
  }
  function save(key, v) {
    try {
      if (!global.localStorage) return;
      if (v) global.localStorage.setItem(PREFIX + key, JSON.stringify(v));
      else global.localStorage.removeItem(PREFIX + key);
    } catch (e) {}
  }

  var doc = global.document;
  if (!doc || !doc.body) return { PANELS: PANELS, resolve: resolve, density: density, chevron: chevron };

  var layers = {}; // one for the page, one above dialogs
  var items = []; // { el, spec, grip, chev, st: { size, collapsed } | null }
  var queued = false;

  function vertical(spec) { return spec.edge === 'top' || spec.edge === 'bottom'; }
  function sizeOf(it) {
    var r = it.el.getBoundingClientRect();
    return Math.round(vertical(it.spec) ? r.height : r.width);
  }
  function limitOf(it) {
    var p = it.el.parentElement;
    var r = p ? p.getBoundingClientRect() : null;
    if (it.spec.cssVar) return it.spec.max;
    if (!r) return it.spec.max;
    return (vertical(it.spec) ? r.height - 160 : r.width - 240);
  }

  function paint(it) {
    var st = it.st, spec = it.spec, el = it.el;
    var sz = st ? st.size : null;
    el.classList.toggle('pr-collapsed', !!(st && st.collapsed));
    if (spec.cssVar) {
      if (sz == null) doc.documentElement.style.removeProperty(spec.cssVar);
      else doc.documentElement.style.setProperty(spec.cssVar, sz + 'px');
    } else if (sz == null) {
      ['width', 'height', 'flex', 'maxWidth', 'maxHeight'].forEach(function (p) { el.style[p] = ''; });
    } else if (vertical(spec)) {
      el.style.height = sz + 'px';
      el.style.maxHeight = 'none';
      el.style.flex = '0 0 auto';
    } else {
      el.style.width = sz + 'px';
      el.style.flex = '0 0 ' + sz + 'px';
    }
    el.setAttribute('data-pr-size', sz == null ? 'regular' : density(sz, spec, st.collapsed));
    it.chev.className = chevron(spec.edge, !!(st && st.collapsed));
    it.grip.setAttribute('aria-expanded', st && st.collapsed ? 'false' : 'true');
  }

  function commit(it, size, collapsed, persist) {
    var r = collapsed ? { size: it.spec.rail, collapsed: true } : resolve(size, it.spec, limitOf(it));
    var prev = it.st && !it.st.collapsed ? it.st.size : null;
    it.st = { size: r.size, collapsed: r.collapsed, last: r.collapsed ? (it.st && it.st.last) || prev : r.size };
    paint(it);
    if (persist) save(it.spec.key, it.st);
    place(it);
  }

  function toggle(it) {
    if (it.spec.noFold) return;
    if (it.st && it.st.collapsed) {
      var back = it.st.last;
      if (back) commit(it, back, false, true);
      else { it.st = null; paint(it); save(it.spec.key, null); place(it); }
    } else {
      var cur = it.st && it.st.size || sizeOf(it);
      it.st = { size: cur, collapsed: true, last: cur };
      commit(it, 0, true, true);
    }
  }

  function reset(it) {
    it.st = null;
    paint(it);
    save(it.spec.key, null);
    place(it);
  }

  /** For a view's own widen button: drops the dragged size so the view's CSS applies again. */
  function release(el) {
    items.forEach(function (it) { if (it.el === el) reset(it); });
  }

  function place(it) {
    var r = it.el.getBoundingClientRect();
    var g = it.grip;
    var hidden = !it.el.isConnected || it.el.hidden || (!r.width && !r.height) ||
      global.getComputedStyle(it.el).visibility === 'hidden' ||
      (global.matchMedia && global.matchMedia('(max-width: 760px), (pointer: coarse)').matches);
    g.hidden = !!hidden;
    if (hidden) return;
    var s = g.style, e = it.spec.edge;
    if (e === 'left' || e === 'right') {
      s.left = Math.round((e === 'left' ? r.left : r.right) - GRIP / 2) + 'px';
      s.top = Math.round(r.top) + 'px';
      s.width = GRIP + 'px';
      s.height = Math.round(r.height) + 'px';
    } else {
      s.left = Math.round(r.left) + 'px';
      s.top = Math.round((e === 'top' ? r.top : r.bottom) - GRIP / 2) + 'px';
      s.width = Math.round(r.width) + 'px';
      s.height = GRIP + 'px';
    }
  }

  function build(it) {
    var g = doc.createElement('div');
    g.className = 'pr-grip pr-' + it.spec.edge + (vertical(it.spec) ? ' is-row' : ' is-col');
    g.setAttribute('role', 'separator');
    g.setAttribute('aria-orientation', vertical(it.spec) ? 'horizontal' : 'vertical');
    g.setAttribute('aria-label', 'Redimensionner le panneau');
    g.tabIndex = 0;
    var b = doc.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.className = 'pr-chev';
    b.setAttribute('aria-label', 'Replier ou déplier le panneau');
    b.title = 'Replier ou déplier';
    var i = doc.createElement('i');
    b.appendChild(i);
    if (!it.spec.noFold) g.appendChild(b);
    it.grip = g;
    it.chev = i;

    var sign = { left: -1, top: -1, right: 1, bottom: 1 }[it.spec.edge];
    g.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      var v = vertical(it.spec);
      var start = v ? e.clientY : e.clientX;
      var base = it.st && it.st.collapsed ? it.spec.rail : sizeOf(it);
      var moved = false;
      var onChev = !!(e.target.closest && e.target.closest('.pr-chev'));
      g.classList.add('is-drag');
      doc.documentElement.classList.add('pr-resizing', v ? 'pr-row' : 'pr-col');
      try { g.setPointerCapture(e.pointerId); } catch (err) {}
      function move(ev) {
        moved = true;
        commit(it, base + sign * ((v ? ev.clientY : ev.clientX) - start), false, false);
      }
      function done() {
        g.removeEventListener('pointermove', move);
        g.removeEventListener('pointerup', done);
        g.removeEventListener('pointercancel', done);
        g.classList.remove('is-drag');
        doc.documentElement.classList.remove('pr-resizing', 'pr-row', 'pr-col');
        if (moved && it.st) save(it.spec.key, it.st);
        else if (onChev) toggle(it); // a click on the chevron, not a drag
      }
      g.addEventListener('pointermove', move);
      g.addEventListener('pointerup', done);
      g.addEventListener('pointercancel', done);
    });
    g.addEventListener('dblclick', function () { reset(it); });
    g.addEventListener('keydown', function (e) {
      var v = vertical(it.spec);
      var grow = v ? (it.spec.edge === 'top' ? 'ArrowUp' : 'ArrowDown') : (it.spec.edge === 'left' ? 'ArrowLeft' : 'ArrowRight');
      var shrink = v ? (it.spec.edge === 'top' ? 'ArrowDown' : 'ArrowUp') : (it.spec.edge === 'left' ? 'ArrowRight' : 'ArrowLeft');
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(it); return; }
      if (e.key !== grow && e.key !== shrink) return;
      e.preventDefault();
      if (it.st && it.st.collapsed) { toggle(it); return; }
      commit(it, sizeOf(it) + (e.key === grow ? 16 : -16), false, true);
    });
    var cls = it.el.closest('[role="dialog"]') ? 'pr-layer is-over' : 'pr-layer';
    if (!layers[cls]) {
      layers[cls] = doc.createElement('div');
      layers[cls].className = cls;
      doc.body.appendChild(layers[cls]);
    }
    layers[cls].appendChild(g);
  }

  function attach(el, spec) {
    for (var k = 0; k < items.length; k++) if (items[k].el === el) return items[k];
    var it = { el: el, spec: spec, grip: null, chev: null, st: null };
    build(it);
    items.push(it);
    var saved = read(spec.key);
    if (saved && isFinite(saved.size)) {
      it.st = { size: saved.size, collapsed: !!saved.collapsed, last: saved.last };
      paint(it);
    } else {
      paint(it);
    }
    place(it);
    return it;
  }

  function sync() {
    queued = false;
    PANELS.forEach(function (spec) {
      var found = doc.querySelectorAll(spec.sel);
      for (var n = 0; n < found.length; n++) attach(found[n], spec);
    });
    items = items.filter(function (it) {
      if (it.el.isConnected) return true;
      if (it.grip.parentNode) it.grip.parentNode.removeChild(it.grip);
      return false;
    });
    items.forEach(place);
  }
  function schedule() {
    if (queued) return;
    queued = true;
    (global.requestAnimationFrame || function (f) { return setTimeout(f, 16); })(sync);
  }

  function start() {
    var mo = new global.MutationObserver(function (records) {
      for (var n = 0; n < records.length; n++) {
        var el = records[n].target;
        if (!(el.closest && el.closest('.pr-layer'))) { schedule(); return; }
      }
    });
    mo.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
    global.addEventListener('resize', schedule);
    doc.addEventListener('scroll', schedule, true);
    if (global.ResizeObserver) new global.ResizeObserver(schedule).observe(doc.body);
    sync();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();

  return { PANELS: PANELS, resolve: resolve, density: density, chevron: chevron, attach: attach, sync: sync, release: release };
});
