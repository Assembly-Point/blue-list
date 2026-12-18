/*
 * Role: pure extra statistics (no DOM, no Trello) on top of StatisticsModel: health, age of open cards, cycle time,
 * weekdays, streaks, trend, and breakdowns by list / label / person.
 * cards: [{ id, done, doneAt, due, lastActivity, listId, labels: [name], members: [id] }]
 */
(function (global) {
  'use strict';

  var DAY = 86400000;

  // One parser for card ids, the one in StatisticsModel (it rejects ids that are not creation times).
  function createdAt(id) {
    return global.StatisticsModel.createdAt(id);
  }

  function dayStart(ts) {
    var d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }

  function median(list) {
    if (!list.length) return null;
    var a = list.slice().sort(function (x, y) { return x - y; });
    var m = a.length >> 1;
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }

  function bucketize(values, edges, labels) {
    var out = labels.map(function (l) { return { label: l, count: 0 }; });
    values.forEach(function (v) {
      for (var i = 0; i < edges.length; i++) if (v < edges[i]) { out[i].count++; return; }
      out[edges.length].count++;
    });
    return out;
  }

  /** Count items by key, biggest first: [{ key, open, done, total }]. */
  function group(cards, keysOf) {
    var map = {};
    cards.forEach(function (c) {
      var keys = keysOf(c);
      (keys.length ? keys : ['']).forEach(function (k) {
        var g = map[k] || (map[k] = { key: k, open: 0, done: 0, total: 0 });
        g[c.done ? 'done' : 'open']++;
        g.total++;
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.total - a.total; });
  }

  /** Consecutive days (ending today or yesterday) with at least one completion, and the longest run ever. */
  function streaks(doneTimes, now) {
    var days = {};
    doneTimes.forEach(function (t) { days[dayStart(t)] = true; });
    var keys = Object.keys(days).map(Number).sort(function (a, b) { return a - b; });
    var best = 0, run = 0, prev = 0;
    keys.forEach(function (k) {
      run = prev && Math.round((k - prev) / DAY) === 1 ? run + 1 : 1;
      if (run > best) best = run;
      prev = k;
    });
    var today = dayStart(now);
    var cur = 0;
    var cursor = days[today] ? today : today - DAY;
    while (days[cursor]) { cur++; cursor -= DAY; }
    return { current: cur, best: best, activeDays: keys.length };
  }

  function compute(cards, now, ctx) {
    cards = cards || [];
    ctx = ctx || {};
    var open = cards.filter(function (c) { return !c.done; });
    var done = cards.filter(function (c) { return c.done; });
    // An age is never negative: a card cannot be older-than-now (clock or import quirk), so it is left out.
    var ages = open.map(function (c) { return createdAt(c.id) ? Math.max(0, (now - createdAt(c.id)) / DAY) : 0; }).filter(Boolean);
    var stale = open.filter(function (c) { return c.lastActivity && now - c.lastActivity > 30 * DAY; });
    var overdue = open.filter(function (c) { return c.due && c.due < now; });
    var soon = open.filter(function (c) { return c.due && c.due >= now && c.due < now + 7 * DAY; });
    var noDue = open.filter(function (c) { return !c.due; });
    var cycles = done.map(function (c) {
      var made = createdAt(c.id);
      return made && c.doneAt ? Math.max(0, (c.doneAt - made) / DAY) : null;
    }).filter(function (v) { return v != null; });
    var doneTimes = done.map(function (c) { return c.doneAt; }).filter(Boolean);
    var madeTimes = cards.map(function (c) { return createdAt(c.id); }).filter(Boolean);

    var weekdays = [1, 2, 3, 4, 5, 6, 0].map(function (d) { return { day: d, created: 0, completed: 0 }; });
    var byDay = {};
    weekdays.forEach(function (w) { byDay[w.day] = w; });
    madeTimes.forEach(function (t) { byDay[new Date(t).getDay()].created++; });
    doneTimes.forEach(function (t) { byDay[new Date(t).getDay()].completed++; });

    var last30 = doneTimes.filter(function (t) { return t >= now - 30 * DAY; }).length;
    var prev30 = doneTimes.filter(function (t) { return t >= now - 60 * DAY && t < now - 30 * DAY; }).length;
    var made30 = madeTimes.filter(function (t) { return t >= now - 30 * DAY; }).length;
    var made7 = madeTimes.filter(function (t) { return t >= now - 7 * DAY; }).length;
    var done7 = doneTimes.filter(function (t) { return t >= now - 7 * DAY; }).length;
    var today = dayStart(now);

    var perWeek = {};
    doneTimes.forEach(function (t) {
      var k = new Date(t); k = new Date(k.getFullYear(), k.getMonth(), k.getDate() - ((k.getDay() + 6) % 7)).getTime();
      perWeek[k] = (perWeek[k] || 0) + 1;
    });
    var bestWeek = Object.keys(perWeek).map(function (k) { return { start: Number(k), count: perWeek[k] }; })
      .sort(function (a, b) { return b.count - a.count; })[0] || null;

    var oldest = open.map(function (c) { return { name: c.name || '', age: createdAt(c.id) ? (now - createdAt(c.id)) / DAY : 0 }; })
      .filter(function (c) { return c.age > 0; }).sort(function (a, b) { return b.age - a.age; }).slice(0, 5);

    return {
      total: cards.length,
      open: open.length,
      done: done.length,
      completionRate: cards.length ? done.length / cards.length : 0,
      overdue: overdue.length,
      dueSoon: soon.length,
      noDue: noDue.length,
      stale: stale.length,
      medianAge: median(ages),
      oldest: oldest,
      ageBuckets: bucketize(ages, [7, 30, 90], ['< 7 j', '7 à 30 j', '30 à 90 j', '> 90 j']),
      cycleBuckets: bucketize(cycles, [1, 7, 30], ['< 1 j', '1 à 7 j', '7 à 30 j', '> 30 j']),
      fastest: cycles.length ? Math.min.apply(null, cycles) : null,
      slowest: cycles.length ? Math.max.apply(null, cycles) : null,
      weekdays: weekdays,
      streak: streaks(doneTimes, now),
      doneToday: doneTimes.filter(function (t) { return t >= today; }).length,
      done7: done7,
      made7: made7,
      unknownCreated: cards.filter(function (c) { return !createdAt(c.id); }).length,
      last30: last30,
      prev30: prev30,
      trend: prev30 ? (last30 - prev30) / prev30 : null,
      made30: made30,
      netFlow30: made30 - last30,
      bestWeek: bestWeek,
      byList: group(cards, function (c) { return c.listId ? [c.listId] : []; }),
      byLabel: group(cards, function (c) { return c.labels || []; }),
      byMember: group(cards, function (c) { return c.members || []; }),
      listNames: ctx.listNames || {},
      memberNames: ctx.memberNames || {},
    };
  }

  global.StatisticsInsights = { compute: compute, streaks: streaks, median: median };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.StatisticsInsights;
})(typeof window !== 'undefined' ? window : globalThis);
