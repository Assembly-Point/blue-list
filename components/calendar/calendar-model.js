/*
 * Role: the Calendar view's pure part: day arithmetic on 'YYYY-MM-DD' strings, the items drawn on the calendar
 * (Google events and Blue List cards share one shape) and their layout. No DOM. Exposes window.CalendarModel.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CalendarModel = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var DAY_MS = 86400000;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoOf(date) { return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()); }
  /** Local midnight of a day. */
  function dateOf(day) {
    var p = String(day).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function addDays(day, n) {
    var d = dateOf(day);
    d.setDate(d.getDate() + n);
    return isoOf(d);
  }
  function diffDays(a, b) {
    var x = dateOf(a);
    var y = dateOf(b);
    return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / DAY_MS);
  }
  /** Same day of another month, clamped to its last day. */
  function addMonths(day, n) {
    var d = dateOf(day);
    var want = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(want, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return isoOf(d);
  }
  function weekStart(day) { return addDays(day, -dateOf(day).getDay()); }
  function range(from, count) {
    var out = [];
    for (var i = 0; i < count; i++) out.push(addDays(from, i));
    return out;
  }

  /** The days on screen: whole weeks from Sunday for a month, 7 for a week, 1 for a day. */
  function visibleDays(mode, day) {
    if (mode === 'day') return [day];
    if (mode === 'week') return range(weekStart(day), 7);
    var d = dateOf(day);
    var first = isoOf(new Date(d.getFullYear(), d.getMonth(), 1));
    var last = isoOf(new Date(d.getFullYear(), d.getMonth() + 1, 0));
    var from = weekStart(first);
    return range(from, Math.ceil((diffDays(from, last) + 1) / 7) * 7);
  }

  /** The previous (-1) or next (+1) period. */
  function step(mode, day, dir) {
    if (mode === 'month') return addMonths(day, dir);
    return addDays(day, dir * (mode === 'week' ? 7 : 1));
  }

  function minutesOf(time) {
    var m = /^(\d{1,2}):(\d{2})/.exec(time || '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  function timeOf(minutes) { return pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60); }

  function fromEvent(e) {
    var item = { key: 'e:' + e.calendarId + ':' + e.id, kind: 'event', title: e.title || '(Sans titre)', color: e.color, done: false, canEdit: !!e.canEdit, raw: e };
    if (e.allDay) {
      item.startDay = e.start;
      item.endDay = e.end < e.start ? e.start : e.end;
      item.startMin = null;
      item.endMin = null;
      return item;
    }
    var from = new Date(e.start);
    var to = new Date(e.end || e.start);
    item.startDay = isoOf(from);
    item.startMin = from.getHours() * 60 + from.getMinutes();
    item.endDay = isoOf(to);
    item.endMin = to.getHours() * 60 + to.getMinutes();
    // Ending at midnight belongs to the day before, not to an empty slice of the next one.
    if (item.endMin === 0 && item.endDay > item.startDay) {
      item.endDay = addDays(item.endDay, -1);
      item.endMin = 1440;
    }
    return item;
  }

  /** A card with a due date (Gantt record shape); null without one. */
  function fromRecord(rec, done) {
    if (!rec || !rec.dueDate) return null;
    var span = rec.startDate && rec.startDate < rec.dueDate;
    var min = span ? null : minutesOf(rec.dueTime);
    return {
      key: 'c:' + rec.id, kind: 'card', title: rec.name || '(Sans titre)', color: '', done: !!done, canEdit: true, raw: rec,
      startDay: span ? rec.startDate : rec.dueDate, endDay: rec.dueDate,
      startMin: min, endMin: min === null ? null : Math.min(1440, min + 30),
    };
  }

  /** All-day or several days: drawn as a bar; otherwise as a timed line. */
  function isBar(item) { return item.startMin === null || item.endDay > item.startDay; }

  /**
   * Places the items of one row of days: bars first (longest on top), then timed lines by hour. Each segment is
   * { item, col, span, lane, before, after } and never shares a lane with another on the same day.
   */
  function layoutRow(items, days) {
    var first = days[0];
    var last = days[days.length - 1];
    var segs = items.filter(function (i) { return i.startDay <= last && i.endDay >= first; }).map(function (item) {
      var col = item.startDay < first ? 0 : diffDays(first, item.startDay);
      var end = item.endDay > last ? days.length - 1 : diffDays(first, item.endDay);
      return { item: item, col: col, span: end - col + 1, before: item.startDay < first, after: item.endDay > last, lane: 0 };
    });
    segs.sort(function (a, b) {
      var bar = (isBar(b.item) ? 1 : 0) - (isBar(a.item) ? 1 : 0);
      if (bar) return bar;
      if (isBar(a.item)) return a.col - b.col || b.span - a.span || a.item.title.localeCompare(b.item.title);
      return a.col - b.col || a.item.startMin - b.item.startMin || a.item.title.localeCompare(b.item.title);
    });
    var taken = [];
    segs.forEach(function (s) {
      var lane = 0;
      for (;; lane++) {
        var row = taken[lane] || (taken[lane] = []);
        var free = true;
        for (var c = s.col; c < s.col + s.span; c++) if (row[c]) free = false;
        if (free) break;
      }
      for (var d = s.col; d < s.col + s.span; d++) taken[lane][d] = true;
      s.lane = lane;
    });
    return segs;
  }

  /** Timed items of one day, side by side when they overlap: { item, top, bottom, col, cols } in minutes. */
  function layoutDay(items, day) {
    var list = items.filter(function (i) { return !isBar(i) && i.startDay === day; }).map(function (item) {
      return { item: item, top: item.startMin, bottom: Math.max(item.endMin, item.startMin + 30), col: 0, cols: 1 };
    });
    list.sort(function (a, b) { return a.top - b.top || b.bottom - a.bottom; });
    var group = [];
    var ends = [];
    var limit = -1;
    function close() {
      group.forEach(function (g) { g.cols = ends.length; });
      group = [];
      ends = [];
    }
    list.forEach(function (s) {
      if (s.top >= limit) close();
      var col = 0;
      while (ends[col] > s.top) col++;
      ends[col] = s.bottom;
      s.col = col;
      group.push(s);
      limit = Math.max(limit, s.bottom);
    });
    close();
    return list;
  }

  /** The dates an item gets when it is dropped on another day (its length is kept). */
  function moved(item, day) {
    var shift = diffDays(item.startDay, day);
    return { startDay: day, endDay: addDays(item.endDay, shift), shift: shift };
  }

  return {
    isoOf: isoOf, dateOf: dateOf, addDays: addDays, addMonths: addMonths, diffDays: diffDays, weekStart: weekStart,
    visibleDays: visibleDays, step: step, minutesOf: minutesOf, timeOf: timeOf,
    fromEvent: fromEvent, fromRecord: fromRecord, isBar: isBar, layoutRow: layoutRow, layoutDay: layoutDay, moved: moved,
  };
});
