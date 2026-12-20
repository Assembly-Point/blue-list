/*
 * Role: the one toolbar layout of every view, like Google Docs. Left: search, page tools, grouping.
 * Right: filters, refresh, undo, redo, history, more. Views pass their own nodes; this only places them.
 * Exposes window.PageToolbar.
 */
(function (global) {
  'use strict';

  /** items: DOM nodes; '|' is a separator, 'history' the shared undo / redo / history group. Falsy entries are skipped. */
  function zone(cls, items) {
    var doc = global.document;
    var z = doc.createElement('div');
    z.className = cls;
    var sep = false;
    (items || []).forEach(function (item) {
      var node = item;
      if (item === '|') { sep = z.childNodes.length > 0; return; }
      if (item === 'history') node = global.NavTools && global.NavTools.historyGroup ? global.NavTools.historyGroup() : null;
      if (!node) return;
      if (sep) {
        var s = doc.createElement('span');
        s.className = 'pt-sep';
        z.appendChild(s);
        sep = false;
      }
      z.appendChild(node);
    });
    return z;
  }

  /* ── phones: what does not fit moves into one "more" panel (the nodes keep their handlers) ─────────── */

  // A phone held sideways (short, touch) has the width but not the height for wrapped rows: same treatment.
  var PHONE = '(max-width: 640px), (max-height: 500px) and (pointer: coarse)';
  var ACTIVE = '.is-active, .is-on, [aria-pressed="true"]';

  function zonesOf(bar) { return Array.prototype.filter.call(bar.children, function (c) { return c.classList.contains('pt-left') || c.classList.contains('pt-right'); }); }

  function widthOf(n) {
    if (n.classList.contains('pt-sep') || global.getComputedStyle(n).position === 'fixed') return 0;
    return n.getBoundingClientRect().width;
  }

  /** Puts every moved node back where it was, in order. */
  function restore(st) {
    var moved = st.moved;
    for (var i = moved.length - 1; i >= 0; i--) {
      var n = moved[i];
      if (n.__ptHome && n.__ptHome.isConnected) n.__ptHome.insertBefore(n, n.__ptNext && n.__ptNext.parentNode === n.__ptHome ? n.__ptNext : null);
    }
    st.moved = [];
    zonesOf(st.bar).forEach(function (z) { Array.prototype.forEach.call(z.querySelectorAll(':scope > .pt-sep'), function (x) { x.hidden = false; }); });
  }

  function fit(bar) {
    var st = bar.__pt;
    if (!st || st.busy || !bar.isConnected) return;
    st.busy = true;
    try {
      restore(st);
      st.more.hidden = true;
      var zs = zonesOf(bar);
      // In the top bar (side-nav.js) the room is shared with the brand, the search and the focus bar: same overflow rule.
      if ((global.matchMedia(PHONE).matches || bar.classList.contains('pt-bar--top')) && bar.clientWidth > 0) {
        var cs = global.getComputedStyle(bar);
        var left = bar.getBoundingClientRect().left + parseFloat(cs.paddingLeft);
        var room = bar.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        var items = [];
        // A group of buttons (Gantt) is taken apart so its buttons move one by one.
        var add = function (n) { if (n.classList.contains('gantt-tb-group')) Array.prototype.forEach.call(n.children, add); else if (widthOf(n) > 0) items.push(n); };
        zs.forEach(function (z) { Array.prototype.forEach.call(z.children, add); });
        var edge = function (n) { return n.getBoundingClientRect().right - left; };
        if (items.length > 1 && edge(items[items.length - 1]) > room + 1) {
          st.more.hidden = false;
          var limit = room - st.more.getBoundingClientRect().width - 6;
          while (items.length > 1 && edge(items[items.length - 1]) > limit) {
            var n = items.pop();
            n.__ptHome = n.parentNode;
            n.__ptNext = n.nextSibling;
            st.moved.push(n);
            st.panel.insertBefore(n, st.panel.firstChild);
          }
          zs.forEach(function (z) {
            var prevSep = true;
            Array.prototype.forEach.call(z.children, function (c) {
              if (c.classList.contains('pt-sep')) { c.hidden = prevSep; prevSep = true; } else if (c.children.length || !c.classList.contains('gantt-tb-group')) prevSep = false;
            });
            var last = z.lastElementChild;
            while (last && (last.classList.contains('pt-sep') || (!last.children.length && last.classList.contains('gantt-tb-group')))) { if (last.classList.contains('pt-sep')) last.hidden = true; last = last.previousElementSibling; }
          });
        }
      }
      var any = st.moved.some(function (n) { return n.matches(ACTIVE) || n.querySelector(ACTIVE); });
      st.more.classList.toggle('is-active', any);
      if (st.more.hidden) setOpen(st, false);
    } finally {
      st.busy = false;
      if (st.mo) st.mo.takeRecords(); // our own moves are not changes to react to
    }
  }

  function setOpen(st, open) {
    st.panel.hidden = !open;
    st.more.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      var onKey = function (e) { if (e.key === 'Escape') { setOpen(st, false); st.more.focus(); } };
      var onDown = function (e) { if (!st.panel.contains(e.target) && !st.more.contains(e.target)) setOpen(st, false); };
      st.off = function () { global.document.removeEventListener('keydown', onKey, true); global.document.removeEventListener('pointerdown', onDown, true); st.off = null; };
      global.document.addEventListener('keydown', onKey, true);
      global.document.addEventListener('pointerdown', onDown, true);
    } else if (st.off) st.off();
  }

  function enhance(bar) {
    var doc = global.document;
    var more = doc.createElement('button');
    more.type = 'button';
    more.className = 'pt-more';
    more.hidden = true;
    more.title = 'Plus d\'outils';
    more.setAttribute('aria-label', 'Plus d\'outils');
    more.setAttribute('aria-expanded', 'false');
    more.innerHTML = '<i class="ti ti-dots" aria-hidden="true"></i>';
    var panel = doc.createElement('div');
    panel.className = 'pt-more-panel';
    panel.hidden = true;
    var wrap = doc.createElement('div');
    wrap.className = 'pt-more-wrap';
    wrap.appendChild(more);
    wrap.appendChild(panel);
    bar.appendChild(wrap);
    var st = { bar: bar, more: more, panel: panel, moved: [], busy: false, off: null, frame: 0 };
    bar.__pt = st;
    more.addEventListener('click', function () { var open = panel.hidden; if (open) fit(bar); setOpen(st, open && !more.hidden); });
    var later = function () {
      if (st.busy || st.frame) return;
      st.frame = global.requestAnimationFrame(function () { st.frame = 0; fit(bar); });
    };
    if (global.ResizeObserver) new global.ResizeObserver(later).observe(bar);
    if (global.MutationObserver) {
      var mo = (st.mo = new global.MutationObserver(later));
      zonesOf(bar).forEach(function (z) { mo.observe(z, { childList: true, subtree: true, characterData: true }); });
    }
    later();
  }

  function arrange(bar, left, right) {
    bar.classList.add('pt-bar');
    if (bar.__pt && bar.__pt.off) bar.__pt.off();
    bar.__pt = null;
    bar.textContent = '';
    bar.appendChild(zone('pt-left', left));
    bar.appendChild(zone('pt-right', right));
    if (global.document && global.matchMedia) enhance(bar);
    return bar;
  }

  global.PageToolbar = { arrange: arrange };
})(typeof window !== 'undefined' ? window : this);
