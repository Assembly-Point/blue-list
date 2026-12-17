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
    // A start and a due time on the same day is a block; a due time alone is a point.
    var from = rec.startDate && rec.startDate !== rec.dueDate ? null : minutesOf(rec.startTime);
    var ranged = min !== null && from !== null && from < min;
    return {
      key: 'c:' + rec.id, kind: 'card', title: rec.name || '(Sans titre)', color: '', done: !!done, canEdit: true, raw: rec,
      startDay: span ? rec.startDate : rec.dueDate, endDay: rec.dueDate,
      startMin: ranged ? from : min, endMin: ranged ? min : min === null ? null : Math.min(1440, min + 30), ranged: ranged,
    };
  }

  var SNAP = 15;
  function snap(min) { return Math.round(min / SNAP) * SNAP; }

  /**
   * Where a drag puts an item: mode is move, start, end (an edge) or create; from and to are { day, min } under
   * the pointer, min being null outside the hours. Returns { startDay, endDay, startMin, endMin }.
   */
  function dragged(mode, item, from, to) {
    if (mode === 'create') {
      var a = from.day < to.day ? from.day : to.day;
      var b = from.day < to.day ? to.day : from.day;
      if (from.min === null) return { startDay: a, endDay: b, startMin: null, endMin: null };
      var anchor = Math.min(1440 - SNAP, Math.floor(from.min / SNAP) * SNAP);
      var at = snap(to.min);
      return { startDay: from.day, endDay: from.day, startMin: Math.min(anchor, at), endMin: Math.min(1440, Math.max(anchor + SNAP, at)) };
    }
    var next = { startDay: item.startDay, endDay: item.endDay, startMin: item.startMin, endMin: item.endMin };
    var shift = diffDays(from.day, to.day);
    if (mode === 'start' || mode === 'end') {
      if (to.min === null) {
        var day = addDays(mode === 'start' ? item.startDay : item.endDay, shift);
        if (mode === 'start') next.startDay = day > item.endDay ? item.endDay : day;
        else next.endDay = day < item.startDay ? item.startDay : day;
      } else if (mode === 'start') next.startMin = Math.max(0, Math.min(item.endMin - SNAP, snap(to.min)));
      else next.endMin = Math.min(1440, Math.max(item.startMin + SNAP, snap(to.min)));
      return next;
    }
    var bar = isBar(item);
    if (to.min === null) {
      // Over the days: a bar slides by as many days, a timed block dropped here becomes all-day.
      if (!bar && from.min !== null) return { startDay: to.day, endDay: to.day, startMin: null, endMin: null };
      next.startDay = addDays(item.startDay, shift);
      next.endDay = addDays(item.endDay, shift);
      return next;
    }
    var block = !bar && from.min !== null;
    var length = block ? item.endMin - item.startMin : 60;
    var begin = snap(block ? item.startMin + to.min - from.min : to.min);
    begin = Math.max(0, Math.min(1440 - length, begin));
    return { startDay: to.day, endDay: to.day, startMin: begin, endMin: begin + length };
  }

  /** The card fields that put a card where `next` says. */
  function cardDates(item, next) {
    var span = next.endDay > next.startDay;
    if (next.startMin === null || span) {
      var out = { startDate: span ? next.startDay : '', dueDate: next.endDay };
      if (item.startMin !== null) { out.startTime = ''; out.dueTime = ''; }
      return out;
    }
    var clamp = function (min) { return timeOf(Math.min(1439, min)); };
    var ranged = item.ranged || (item.startMin !== null && next.endMin - next.startMin !== item.endMin - item.startMin);
    if (!ranged) return { startDate: '', startTime: '', dueDate: next.startDay, dueTime: clamp(next.startMin) };
    return { startDate: next.startDay, startTime: clamp(next.startMin), dueDate: next.startDay, dueTime: clamp(next.endMin) };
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

  return {
    isoOf: isoOf, dateOf: dateOf, addDays: addDays, addMonths: addMonths, diffDays: diffDays, weekStart: weekStart,
    visibleDays: visibleDays, step: step, minutesOf: minutesOf, timeOf: timeOf,
    fromEvent: fromEvent, fromRecord: fromRecord, isBar: isBar, layoutRow: layoutRow, layoutDay: layoutDay, dragged: dragged, cardDates: cardDates,
  };
});
