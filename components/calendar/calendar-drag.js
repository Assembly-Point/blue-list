/*
 * Role: direct manipulation in the Calendar grid, like Google Agenda: drag to move, drag an edge to resize,
 * drag on empty space to create. Pointer based; a finger must hold first so the grid can still scroll.
 * Exposes window.CalendarDrag.attach(root, ctx) and .active().
 */
(function (global) {
  'use strict';

  var M = global.CalendarModel;
  var HOLD_MS = 350;
  var SLOP = 4;
  var EDGE = 40;
  var session = null;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function fmtDay(day) { return new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short' }).format(M.dateOf(day)); }
  function clock(min) { return M.timeOf(Math.min(min, 1439)); }
  function label(next) {
    if (next.startMin === null) return next.endDay > next.startDay ? fmtDay(next.startDay) + ' – ' + fmtDay(next.endDay) : fmtDay(next.startDay);
    return clock(next.startMin) + ' – ' + clock(next.endMin);
  }

  /** The day under the pointer (the nearest one past the edges), and the minute when over the hours. */
  function locate(root, x, y, only) {
    var hours = root.querySelector('.cal-hours');
    var zone = only || (hours && y >= hours.getBoundingClientRect().top ? 'col' : 'day');
    var nodes = root.querySelectorAll(zone === 'col' ? '.cal-col' : '.cal-cell, .cal-allday-cell');
    var best = null;
    var score = Infinity;
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect();
      // A month cell runs on past its week (clipped there), so only the part inside it counts.
      var bottom = zone === 'day' ? Math.min(r.bottom, nodes[i].parentNode.getBoundingClientRect().bottom) : r.bottom;
      var dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      var dy = zone === 'col' ? 0 : y < r.top ? r.top - y : y > bottom ? y - bottom : 0;
      if (dx + dy * 10 < score) { score = dx + dy * 10; best = nodes[i]; }
    }
    if (!best) return null;
    var at = { day: best.dataset.day, min: null };
    if (zone === 'col') at.min = Math.max(0, Math.min(1440, (y - best.getBoundingClientRect().top) / global.CalendarGrid.HOUR_PX * 60));
    return at;
  }

  function clear(s) {
    s.root.querySelectorAll('.cal-ghost').forEach(function (n) { n.remove(); });
    s.root.querySelectorAll('.is-drop').forEach(function (n) { n.classList.remove('is-drop'); });
  }

  /** Draws where the item would land: a block in the hours, lit cells elsewhere. */
  function preview(s) {
    clear(s);
    var next = s.next;
    var item = s.item;
    var timed = next.startMin !== null && next.startDay === next.endDay && s.root.querySelector('.cal-col');
    if (timed) {
      var col = s.root.querySelector('.cal-col[data-day="' + next.startDay + '"]');
      if (col) {
        var px = global.CalendarGrid.HOUR_PX / 60;
        var ghost = el('div', 'cal-ghost cal-ghost--block');
        ghost.style.top = next.startMin * px + 'px';
        ghost.style.height = Math.max(18, (next.endMin - next.startMin) * px - 2) + 'px';
        if (item && item.color) ghost.style.setProperty('--cal-c', item.color);
        ghost.appendChild(el('strong', null, item ? item.title : '(Sans titre)'));
        ghost.appendChild(el('span', null, label(next)));
        col.appendChild(ghost);
      }
    } else {
      s.root.querySelectorAll('.cal-cell, .cal-allday-cell').forEach(function (c) {
        if (c.dataset.day >= next.startDay && c.dataset.day <= next.endDay) c.classList.add('is-drop');
      });
      var tag = el('div', 'cal-ghost cal-ghost--tag', (item ? item.title + ' · ' : '') + label(next));
      if (item && item.color) tag.style.setProperty('--cal-c', item.color);
      tag.style.left = Math.min(s.x + 12, global.innerWidth - 200) + 'px';
      tag.style.top = s.y + 14 + 'px';
      s.root.appendChild(tag);
    }
  }

  function update(s) {
    var only = null;
    if (s.mode === 'create') only = s.from.min === null ? 'day' : 'col';
    else if (s.mode !== 'move') only = s.block ? 'col' : 'day';
    var to = locate(s.root, s.x, s.y, only);
    if (!to) return;
    s.next = M.dragged(s.mode, s.item, s.from, to);
    preview(s);
  }

  function autoScroll() {
    var s = session;
    if (!s || !s.live) return;
    var hours = s.root.querySelector('.cal-hours');
    if (hours) {
      var r = hours.getBoundingClientRect();
      var step = s.y > r.bottom - EDGE ? 10 : s.y < r.top + EDGE && s.y > r.top - 8 ? -10 : 0;
      var before = hours.scrollTop;
      if (step) hours.scrollTop += step;
      if (hours.scrollTop !== before) update(s);
    }
    s.frame = global.requestAnimationFrame(autoScroll);
  }

  function start(s) {
    s.live = true;
    global.clearTimeout(s.timer);
    document.body.classList.add('cal-dragging');
    if (s.node) s.node.classList.add('is-dragging');
    if (s.mode !== 'move') document.body.classList.add(s.mode === 'create' ? 'cal-creating' : s.block ? 'cal-resizing-y' : 'cal-resizing-x');
    update(s);
    s.frame = global.requestAnimationFrame(autoScroll);
  }

  /** The click the browser fires after a drag must not open or create anything. */
  function swallowClick() {
    function stop(e) { e.stopPropagation(); e.preventDefault(); }
    global.addEventListener('click', stop, true);
    global.setTimeout(function () { global.removeEventListener('click', stop, true); }, 0);
  }

  function end(commit) {
    var s = session;
    if (!s) return;
    session = null;
    global.clearTimeout(s.timer);
    global.cancelAnimationFrame(s.frame);
    global.removeEventListener('pointermove', onMove, true);
    global.removeEventListener('pointerup', onUp, true);
    global.removeEventListener('pointercancel', onCancel, true);
    global.removeEventListener('keydown', onKey, true);
    global.removeEventListener('touchmove', onTouch);
    global.removeEventListener('contextmenu', onContext, true);
    if (!s.live) return;
    clear(s);
    if (s.node) s.node.classList.remove('is-dragging');
    document.body.classList.remove('cal-dragging', 'cal-creating', 'cal-resizing-x', 'cal-resizing-y');
    swallowClick();
    var next = s.next;
    if (commit && next) {
      if (s.mode === 'create') s.ctx.createRange(next);
      else if (['startDay', 'endDay', 'startMin', 'endMin'].some(function (k) { return next[k] !== s.item[k]; })) s.ctx.change(s.item, next);
    }
    s.ctx.settled();
  }

  function onMove(e) {
    var s = session;
    if (!s || e.pointerId !== s.id) return;
    var far = Math.abs(e.clientX - s.x0) + Math.abs(e.clientY - s.y0) > SLOP;
    s.x = e.clientX;
    s.y = e.clientY;
    if (s.live) update(s);
    else if (far) {
      if (s.touch) end(false); // moved before the hold: this is a scroll
      else start(s);
    }
  }
  function onUp(e) { if (session && e.pointerId === session.id) end(true); }
  function onCancel(e) { if (session && e.pointerId === session.id) end(false); }
  function onKey(e) {
    if (e.key === 'Escape' && session && session.live) { e.preventDefault(); e.stopPropagation(); end(false); }
  }
  function onTouch(e) { if (session && session.live) e.preventDefault(); }
  function onContext(e) { if (session && session.touch) { e.preventDefault(); e.stopPropagation(); } }

  function attach(root, ctx) {
    root.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || session) return;
      var node = e.target.closest('.cal-chip');
      var grip = e.target.closest('.cal-grip');
      var s = { root: root, ctx: ctx, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', live: false, item: null, node: null };
      if (node) {
        var item = ctx.items.filter(function (i) { return i.key === node.dataset.key; })[0];
        if (!item || !item.canEdit) return;
        s.item = item;
        s.node = node;
        s.block = node.classList.contains('cal-chip--block');
        s.mode = grip ? grip.dataset.edge : 'move';
        s.from = locate(root, e.clientX, e.clientY, s.block ? 'col' : 'day');
      } else {
        var empty = e.target.closest('.cal-col, .cal-cell, .cal-allday-cell');
        // The day number and "+N" keep their own click.
        if (!empty || e.target.closest('button')) return;
        s.mode = 'create';
        s.from = locate(root, e.clientX, e.clientY, empty.classList.contains('cal-col') ? 'col' : 'day');
      }
      if (!s.from) return;
      session = s;
      if (s.touch) s.timer = global.setTimeout(function () { start(s); }, HOLD_MS);
      global.addEventListener('pointermove', onMove, true);
      global.addEventListener('pointerup', onUp, true);
      global.addEventListener('pointercancel', onCancel, true);
      global.addEventListener('keydown', onKey, true);
      global.addEventListener('touchmove', onTouch, { passive: false });
      global.addEventListener('contextmenu', onContext, true);
    });
  }

  global.CalendarDrag = { attach: attach, active: function () { return !!(session && session.live); } };
})(typeof window !== 'undefined' ? window : this);
