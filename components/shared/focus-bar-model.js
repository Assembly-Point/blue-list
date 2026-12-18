/*
 * Role: the pure logic of the focus bar (focus-bar.js): how far the open task is, what a completion is worth
 * and which points a save gives or takes back. No Trello, no DOM. Exposes window.FocusBarModel.
 *
 * Points are earned once per subtask and once per task (the "boss"), from the estimate (effort), the ease
 * (difficulty), the impact (reach) and the urgency. Undoing a completion takes its points back, so ticking a
 * box on and off never adds up.
 */
(function (global) {
  'use strict';

  var URGENCY = { aucun: 0, bientot: 1, 'assez-vite': 2, vite: 3, 'au-plus-vite': 4 };
  var DEFAULT_MINUTES = 30;
  var ITEM_BASE = 5;
  var TASK_BASE = 20;
  var RECENT_MAX = 8;

  function num(v, fallback) {
    var n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return typeof n === 'number' && isFinite(n) ? n : fallback;
  }
  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  function itemProgress(item) {
    if (!item) return 0;
    if (item.done === true) return 100;
    return clamp(num(item.progress, 0), 0, 100);
  }
  function isItemDone(item) {
    return itemProgress(item) >= 100;
  }
  function isLinked(item) {
    return !!linkedId(item);
  }
  /** Same reading as CompletionTrello.itemLinkedCardId: a linked subtask is a card of its own. */
  function linkedId(item) {
    if (!item) return '';
    var id = typeof item.linkedCardId === 'string' ? item.linkedCardId : typeof item.cardId === 'string' ? item.cardId : '';
    return id.trim();
  }
  function itemsOf(data) {
    return data && Array.isArray(data.items) ? data.items.filter(Boolean) : [];
  }

  /** Progress of a card: its items weighted by estimate (equal when none), else its own progress. */
  function percentOf(data) {
    var items = itemsOf(data);
    if (!items.length) return Math.round(clamp(num(data && data.progress, 0), 0, 100));
    var total = 0;
    var done = 0;
    items.forEach(function (it) {
      var w = num(it.estimatedMinutes, 0) > 0 ? num(it.estimatedMinutes, 0) : 1;
      total += w;
      done += (w * itemProgress(it)) / 100;
    });
    return total ? Math.round((done / total) * 100) : 0;
  }

  /** "2 / 3" for the bar: how many subtasks are done. */
  function counts(data) {
    var items = itemsOf(data);
    return { done: items.filter(isItemDone).length, total: items.length };
  }

  /** Difficulty from ease (10 is the easiest), reach from impact, urgency from the "empressement" (all 0 to 10). */
  function factors(priority) {
    var p = priority || {};
    var ease = clamp(num(p.ease, 5), 0, 10);
    var impact = clamp(num(p.impact, 5), 0, 10);
    var urg = URGENCY[p.empressement] || 0;
    return {
      difficulty: Math.round((1 + (10 - ease) / 10) * 100) / 100,
      reach: Math.round((0.5 + impact / 10) * 100) / 100,
      urgency: Math.round((1 + urg * 0.075) * 1000) / 1000,
    };
  }

  /** Longer work is worth more, but not linearly: 30 min is 1, 2 h is 2, 8 h is 4. */
  function effort(minutes) {
    return clamp(Math.sqrt(Math.max(1, num(minutes, DEFAULT_MINUTES)) / DEFAULT_MINUTES), 0.5, 6);
  }

  function taskMinutes(data) {
    var own = num(data && data.estimatedMinutes, 0);
    if (own > 0) return own;
    var sum = itemsOf(data).reduce(function (s, it) { return s + Math.max(0, num(it.estimatedMinutes, 0)); }, 0);
    if (sum > 0) return sum;
    return Math.max(1, itemsOf(data).length) * DEFAULT_MINUTES * 2;
  }

  function itemMinutes(item, data) {
    var own = num(item && item.estimatedMinutes, 0);
    if (own > 0) return own;
    var n = itemsOf(data).length;
    var task = num(data && data.estimatedMinutes, 0);
    return task > 0 && n ? task / n : DEFAULT_MINUTES;
  }

  function worth(base, minutes, f) {
    return Math.max(1, Math.round(base * effort(minutes) * f.difficulty * f.reach * f.urgency));
  }

  function itemPoints(item, data, priority) {
    return worth(ITEM_BASE, itemMinutes(item, data), factors(priority));
  }
  function taskPoints(data, priority) {
    return worth(TASK_BASE, taskMinutes(data), factors(priority));
  }

  function itemKey(cardId, item) {
    return cardId + ':' + item.id;
  }

  /**
   * What one save changes. prev is the card before the save (null when unknown: nothing is given then),
   * ledger the points already given ({ entries: { key: { p } } }). Linked subtasks are cards of their own:
   * their points come with that card, never twice.
   * Returns { gains: [{ key, points, kind, label }], revokes: [key] }.
   */
  function diff(cardId, prev, next, priority, ledger, name) {
    var out = { gains: [], revokes: [] };
    if (!cardId || !prev || !next) return out;
    var given = (ledger && ledger.entries) || {};
    var before = {};
    itemsOf(prev).forEach(function (it) { if (it.id) before[it.id] = isItemDone(it); });
    itemsOf(next).forEach(function (it) {
      if (!it.id || isLinked(it)) return;
      var key = itemKey(cardId, it);
      var done = isItemDone(it);
      if (done && !before[it.id] && !given[key]) {
        out.gains.push({ key: key, points: itemPoints(it, next, priority), kind: 'item', label: String(it.text || '') });
      } else if (!done && given[key]) {
        out.revokes.push(key);
      }
    });
    var wasDone = percentOf(prev) >= 100;
    var isDone = percentOf(next) >= 100;
    if (isDone && !wasDone && !given[cardId]) {
      out.gains.push({ key: cardId, points: taskPoints(next, priority), kind: 'task', label: String(name || '') });
    } else if (!isDone && given[cardId]) {
      out.revokes.push(cardId);
    }
    return out;
  }

  function apply(ledger, change, now) {
    var entries = Object.assign({}, (ledger && ledger.entries) || {});
    (change.revokes || []).forEach(function (k) { delete entries[k]; });
    (change.gains || []).forEach(function (g) {
      entries[g.key] = { p: g.points, at: now || Date.now(), kind: g.kind, label: g.label };
    });
    return { entries: entries };
  }

  function total(ledger) {
    var entries = (ledger && ledger.entries) || {};
    return Object.keys(entries).reduce(function (s, k) { return s + (num(entries[k].p, 0) || 0); }, 0);
  }

  /** The last gains, newest first, for the star's list. */
  function recent(ledger, max) {
    var entries = (ledger && ledger.entries) || {};
    return Object.keys(entries)
      .map(function (k) { return Object.assign({ key: k }, entries[k]); })
      .sort(function (a, b) { return (b.at || 0) - (a.at || 0) || (a.kind === 'task' ? -1 : 0) - (b.kind === 'task' ? -1 : 0); })
      .slice(0, max || RECENT_MAX);
  }

  /** The card this one is a linked subtask of, from the cards seen so far ({ parentId: data }). */
  function parentOf(childId, cards) {
    var ids = Object.keys(cards || {});
    for (var i = 0; i < ids.length; i++) {
      if (ids[i] === childId) continue;
      if (itemsOf(cards[ids[i]]).some(function (it) { return linkedId(it) === childId; })) return ids[i];
    }
    return '';
  }

  /** The parent as it reads once its linked subtask moved to `percent`. */
  function withLinkedProgress(parent, childId, percent) {
    if (!parent) return parent;
    var copy = Object.assign({}, parent);
    copy.items = itemsOf(parent).map(function (it) {
      if (linkedId(it) !== childId) return it;
      var p = clamp(num(percent, 0), 0, 100);
      return Object.assign({}, it, { progress: p, done: p >= 100 });
    });
    return copy;
  }

  global.FocusBarModel = {
    percentOf: percentOf,
    counts: counts,
    factors: factors,
    effort: effort,
    itemPoints: itemPoints,
    taskPoints: taskPoints,
    diff: diff,
    apply: apply,
    total: total,
    recent: recent,
    parentOf: parentOf,
    withLinkedProgress: withLinkedProgress,
  };
})(typeof window !== 'undefined' ? window : globalThis);
