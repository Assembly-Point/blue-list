/*
 * Role: pure logic of the Statistics page (no DOM, no Trello): created / completed counts per day or week, velocity, open cards.
 *  - created date   = the timestamp Trello puts in the first 8 hex digits of a card id (exact)
 *  - completed date = the card's last activity, because Trello keeps no completion date (approximate)
 */
(function (global) {
  'use strict';

  var DAY = 86400000;

  // Trello launched in 2011: an id that encodes an earlier time (fixtures, imports, copied ids) is no creation date.
  var TRELLO_LAUNCH = Date.UTC(2011, 0, 1);

  /**
   * Creation time (ms) encoded in a Trello card id, 0 when the id is not one. Any 24-hex string used to be
   * trusted, so an id whose first 8 hex digits encode a time before Trello or after now (a fixture or copied id,
   * which gave the 8 744-day median and negative ages) skewed every median. Such ids count as unknown here.
   */
  function createdAt(id) {
    var s = String(id || '');
    if (!/^[0-9a-f]{24}$/i.test(s)) return 0;
    var ms = parseInt(s.slice(0, 8), 16) * 1000;
    return ms >= TRELLO_LAUNCH && ms <= Date.now() + DAY ? ms : 0;
  }

  /** Local midnight of the day holding `ts`. */
  function dayStart(ts) {
    var d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }

  /** Local Monday 00:00 of the week holding `ts`. */
  function weekStart(ts) {
    var d = new Date(dayStart(ts));
    var back = (d.getDay() + 6) % 7;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime();
  }

  function addDays(ts, n) {
    var d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime();
  }

  /** cards: [{ id, done, doneAt }] -> events with a created time and, for done cards, a completed time. */
  function toEvents(cards) {
    return (cards || []).map(function (c) {
      var made = createdAt(c.id);
      var ended = c.done ? Number(c.doneAt) || 0 : 0;
      // A card cannot be done before it exists (a clock or import quirk): clamp.
      if (ended && made && ended < made) ended = made;
      return { created: made, completed: ended };
    });
  }

  /**
   * `count` buckets of `unit` ('day' | 'week') ending with the one holding `now`, oldest first:
   * { start, end, created, completed, open } where open = cards on the board at the end of the bucket.
   */
  function series(cards, unit, count, now) {
    var events = toEvents(cards);
    var floor = unit === 'week' ? weekStart : dayStart;
    var step = unit === 'week' ? 7 : 1;
    var first = floor(now);
    var starts = [];
    for (var i = count - 1; i >= 0; i--) starts.push(addDays(first, -i * step));
    return starts.map(function (start) {
      var end = addDays(start, step);
      var b = { start: start, end: end, created: 0, completed: 0, open: 0 };
      events.forEach(function (e) {
        if (e.created >= start && e.created < end) b.created++;
        if (e.completed >= start && e.completed < end) b.completed++;
        if (e.created && e.created < end && !(e.completed && e.completed < end)) b.open++;
      });
      return b;
    });
  }

  /** Completed cards per week, averaged over the last `weeks` finished weeks (the running week is left out). */
  function velocity(cards, now, weeks) {
    var n = weeks || 4;
    var all = series(cards, 'week', n + 1, now).slice(0, n);
    var sum = all.reduce(function (t, b) { return t + b.completed; }, 0);
    return { perWeek: sum / n, weeks: n, total: sum };
  }

  /** Median days from creation to completion among done cards (approximate: see the file header), null without any. */
  function medianCycleDays(cards) {
    var days = toEvents(cards)
      .filter(function (e) { return e.created && e.completed; })
      .map(function (e) { return (e.completed - e.created) / DAY; })
      .sort(function (a, b) { return a - b; });
    if (!days.length) return null;
    var m = days.length >> 1;
    return days.length % 2 ? days[m] : (days[m - 1] + days[m]) / 2;
  }

  /**
   * Whole, evenly spaced axis for values 0..max: { top, step, ticks }. The step is 1, 2 or 5 times a power of ten,
   * with at most `maxTicks` intervals, and top is the first multiple of the step at or above max (7 gives 0, 2, 4, 6, 8).
   */
  function niceTicks(max, maxTicks) {
    var limit = Math.max(1, maxTicks || 4);
    var m = Math.max(1, Math.ceil(Number(max) || 0));
    var pow = Math.pow(10, Math.floor(Math.log(m / limit) / Math.LN10));
    var step = 1;
    var found = false;
    [1, 2, 5, 10].forEach(function (k) {
      if (!found && Math.ceil(m / (k * pow)) <= limit && k * pow >= 1) { step = k * pow; found = true; }
    });
    if (!found) step = Math.ceil(m / limit);
    var top = Math.ceil(m / step) * step;
    var ticks = [];
    for (var v = 0; v <= top; v += step) ticks.push(v);
    return { top: top, step: step, ticks: ticks };
  }

  var RANGES = {
    '30d': { unit: 'day', count: 30 },
    '12w': { unit: 'week', count: 12 },
    '26w': { unit: 'week', count: 26 },
  };

  function sumOf(buckets, k) { return buckets.reduce(function (t, b) { return t + b[k]; }, 0); }

  /** Average completed per week over a range: 30 days is 30 / 7 weeks. */
  function periodVelocity(completed, range) {
    var weeks = range.unit === 'week' ? range.count : range.count / 7;
    return { perWeek: completed / weeks, weeks: weeks, total: completed };
  }

  function build(cards, rangeKey, now) {
    var key = RANGES[rangeKey] ? rangeKey : '12w';
    var r = RANGES[key];
    var buckets = series(cards, r.unit, r.count, now);
    var sum = function (k) { return buckets.reduce(function (t, b) { return t + b[k]; }, 0); };
    return {
      range: key,
      unit: r.unit,
      buckets: buckets,
      created: sum('created'),
      completed: sum('completed'),
      open: (cards || []).filter(function (c) { return !c.done; }).length,
      total: (cards || []).length,
      // Cards whose id says nothing about when they were made: left out of every created / open figure.
      unknownCreated: (cards || []).filter(function (c) { return !createdAt(c.id); }).length,
      // Completed cards per week over the whole period (the running week included), not a median or a recent window.
      velocity: periodVelocity(sumOf(buckets, 'completed'), r),
      cycleDays: medianCycleDays(cards),
    };
  }

  global.StatisticsModel = { createdAt: createdAt, weekStart: weekStart, niceTicks: niceTicks, series: series, velocity: velocity, medianCycleDays: medianCycleDays, build: build, RANGES: RANGES };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.StatisticsModel;
})(typeof window !== 'undefined' ? window : globalThis);
