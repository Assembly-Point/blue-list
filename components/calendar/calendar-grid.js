/*
 * Role: draws the month grid and the week / day time grid of the Calendar view.
 * Exposes window.CalendarGrid.month(ctx) and .time(ctx); ctx = { days, items, today, month, open, menu, create,
 * move, goDay, maxLanes }.
 */
(function (global) {
  'use strict';

  var M = global.CalendarModel;
  var HOUR_PX = 48;
  var DRAG_TYPE = 'text/plain';

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function fmt(day, opts) { return new Intl.DateTimeFormat('fr-CA', opts).format(M.dateOf(day)); }

  function chip(ctx, item, extra) {
    var bar = M.isBar(item);
    var c = el('button', 'cal-chip ' + (bar ? 'cal-chip--bar' : 'cal-chip--time') + (extra ? ' ' + extra : ''));
    c.type = 'button';
    c.dataset.key = item.key;
    if (item.color) c.style.setProperty('--cal-c', item.color);
    if (item.done) c.classList.add('is-done');
    if (item.endDay < ctx.today) c.classList.add('is-past');
    if (!bar) c.appendChild(el('span', 'cal-dot'));
    if (item.kind === 'card') {
      c.classList.add('cal-chip--card');
      var i = el('i', 'ti ti-' + (item.done ? 'circle-check' : 'circle'));
      i.setAttribute('aria-hidden', 'true');
      c.appendChild(i);
    }
    if (!bar) c.appendChild(el('span', 'cal-time', M.timeOf(item.startMin)));
    c.appendChild(el('span', 'cal-name', item.title));
    c.title = item.title;
    c.onclick = function (e) { e.stopPropagation(); ctx.open(item); };
    c.oncontextmenu = function (e) { e.preventDefault(); e.stopPropagation(); ctx.menu(item, e); };
    if (item.canEdit) {
      c.draggable = true;
      c.ondragstart = function (e) { e.dataTransfer.setData(DRAG_TYPE, item.key); e.dataTransfer.effectAllowed = 'move'; };
    }
    return c;
  }

  function droppable(node, ctx, day) {
    node.ondragover = function (e) { e.preventDefault(); node.classList.add('is-drop'); };
    node.ondragleave = function () { node.classList.remove('is-drop'); };
    node.ondrop = function (e) {
      e.preventDefault();
      node.classList.remove('is-drop');
      ctx.move(e.dataTransfer.getData(DRAG_TYPE), day);
    };
  }

  // Each day number is a blueberry whose ripeness follows how far the day is from today.
  function ripeness(today, day) {
    if (day < today) return 'past';
    if (day === today) return 'now';
    if (day === M.addDays(today, 1)) return 'tomorrow';
    return day === M.addDays(today, 2) ? 'unripe' : 'green';
  }

  function dayNumber(ctx, day, label) {
    var b = el('button', 'cal-num cal-berry cal-berry--' + ripeness(ctx.today, day) + (day === ctx.today ? ' is-today' : ''), label);
    b.type = 'button';
    b.setAttribute('aria-label', fmt(day, { weekday: 'long', day: 'numeric', month: 'long' }));
    b.onclick = function (e) { e.stopPropagation(); ctx.goDay(day); };
    return b;
  }

  function month(ctx) {
    var grid = el('div', 'cal-month');
    for (var w = 0; w < ctx.days.length; w += 7) {
      var days = ctx.days.slice(w, w + 7);
      var row = el('div', 'cal-week');
      days.forEach(function (day, c) {
        var cell = el('div', 'cal-cell' + (day.slice(0, 7) !== ctx.month ? ' is-out' : ''));
        cell.style.gridColumn = String(c + 1);
        cell.dataset.day = day;
        if (!w) cell.appendChild(el('div', 'cal-dow', fmt(day, { weekday: 'short' })));
        var d = M.dateOf(day);
        cell.appendChild(dayNumber(ctx, day, d.getDate() === 1 ? fmt(day, { day: 'numeric', month: 'short' }) : String(d.getDate())));
        cell.onclick = function () { ctx.create(this.dataset.day, null); };
        droppable(cell, ctx, day);
        row.appendChild(cell);
      });
      if (!w) row.classList.add('cal-week--head');
      var segs = M.layoutRow(ctx.items, days);
      var more = [0, 0, 0, 0, 0, 0, 0];
      var total = [0, 0, 0, 0, 0, 0, 0];
      segs.forEach(function (s) {
        for (var i = s.col; i < s.col + s.span; i++) total[i] = Math.max(total[i], s.lane + 1);
      });
      segs.forEach(function (s) {
        var hidden = false;
        // A full column keeps its last lane for "+N more".
        for (var i = s.col; i < s.col + s.span; i++) if (total[i] > ctx.maxLanes && s.lane >= ctx.maxLanes - 1) hidden = true;
        if (hidden) {
          for (var j = s.col; j < s.col + s.span; j++) more[j]++;
          return;
        }
        var node = chip(ctx, s.item, (s.before ? 'is-before' : '') + (s.after ? ' is-after' : ''));
        node.style.gridColumn = (s.col + 1) + ' / span ' + s.span;
        node.style.gridRow = String(s.lane + 2);
        row.appendChild(node);
      });
      more.forEach(function (n, c) {
        if (!n) return;
        var b = el('button', 'cal-more', '+' + n);
        b.appendChild(el('span', 'cal-more-word', n > 1 ? ' autres' : ' autre'));
        b.type = 'button';
        b.style.gridColumn = String(c + 1);
        b.style.gridRow = String(ctx.maxLanes + 1);
        var day = days[c];
        b.onclick = function (e) { e.stopPropagation(); ctx.goDay(day); };
        row.appendChild(b);
      });
      grid.appendChild(row);
    }
    return grid;
  }

  function time(ctx) {
    var wrap = el('div', 'cal-time-view');
    wrap.style.setProperty('--cal-cols', String(ctx.days.length));

    var head = el('div', 'cal-time-head');
    head.appendChild(el('div'));
    ctx.days.forEach(function (day) {
      var h = el('div', 'cal-time-day');
      h.appendChild(el('div', 'cal-dow', fmt(day, { weekday: 'short' })));
      h.appendChild(dayNumber(ctx, day, String(M.dateOf(day).getDate())));
      head.appendChild(h);
    });
    wrap.appendChild(head);

    var allDay = el('div', 'cal-allday');
    ctx.days.forEach(function (day, c) {
      var cell = el('div', 'cal-allday-cell');
      cell.style.gridColumn = String(c + 2);
      cell.onclick = function () { ctx.create(day, null); };
      droppable(cell, ctx, day);
      allDay.appendChild(cell);
    });
    M.layoutRow(ctx.items.filter(M.isBar), ctx.days).forEach(function (s) {
      var node = chip(ctx, s.item, (s.before ? 'is-before' : '') + (s.after ? ' is-after' : ''));
      node.style.gridColumn = (s.col + 2) + ' / span ' + s.span;
      node.style.gridRow = String(s.lane + 1);
      allDay.appendChild(node);
    });
    wrap.appendChild(allDay);

    var scroll = el('div', 'cal-hours');
    var body = el('div', 'cal-hours-grid');
    body.style.height = 24 * HOUR_PX + 'px';
    var gutter = el('div', 'cal-gutter');
    for (var h = 1; h < 24; h++) {
      var label = el('span', null, M.timeOf(h * 60));
      label.style.top = h * HOUR_PX + 'px';
      gutter.appendChild(label);
    }
    body.appendChild(gutter);
    var now = new Date();
    ctx.days.forEach(function (day) {
      var col = el('div', 'cal-col');
      col.onclick = function (e) {
        var y = e.clientY - col.getBoundingClientRect().top;
        ctx.create(day, Math.min(23 * 60, Math.max(0, Math.floor(y / (HOUR_PX / 2)) * 30)));
      };
      droppable(col, ctx, day);
      M.layoutDay(ctx.items, day).forEach(function (s) {
        var node = chip(ctx, s.item, 'cal-chip--block');
        node.style.top = (s.top / 60) * HOUR_PX + 'px';
        node.style.height = Math.max(22, ((s.bottom - s.top) / 60) * HOUR_PX - 2) + 'px';
        node.style.left = (s.col / s.cols) * 100 + '%';
        node.style.width = 'calc(' + 100 / s.cols + '% - 4px)';
        col.appendChild(node);
      });
      if (day === ctx.today) {
        var line = el('div', 'cal-now');
        line.style.top = ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_PX + 'px';
        col.appendChild(line);
      }
      body.appendChild(col);
    });
    scroll.appendChild(body);
    wrap.appendChild(scroll);
    return wrap;
  }

  global.CalendarGrid = { month: month, time: time, HOUR_PX: HOUR_PX };
})(typeof window !== 'undefined' ? window : this);
