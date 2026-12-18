/*
 * Role: pure graph and next-action queue for the Journey view.
 * Reads board card records (the shape GanttTrello.loadBoard returns) and the
 * Mindmap goals card ({ nodes, links }). No storage of its own.
 *
 *   JourneyModel.prepare(records, goals) -> graph
 *   JourneyModel.nextActions(graph, { now, limit }) -> { now, blocked }
 *   JourneyModel.layout(graph, { zoom, focus, hideDone, query, now, hereId })
 *   JourneyModel.chain(graph, id) -> ancestors, top first
 *   JourneyModel.linksOf(graph, id) -> { prereqs, next, parents, subs }
 *
 * A "serves" link is contribution (task → project → … → vision).
 * dependsOn + depTypes is the only task sequence: needs (and an untyped
 * dependency) block; after is a sequence; parts is composition.
 * Nothing here invents a route the data does not have.
 */
(function (global) {
  'use strict';

  var LEVELS = [
    { id: 'vision', label: 'Vision', icon: 'eye', rank: 0 },
    { id: 'mission', label: 'Mission', icon: 'flag-3', rank: 1 },
    { id: 'goal', label: 'But', icon: 'target-arrow', rank: 2 },
    { id: 'objective', label: 'Objectif', icon: 'ruler', rank: 3 },
    { id: 'project', label: 'Projet', icon: 'stack-2', rank: 4 },
  ];
  var ALIAS = { work: 'project' };
  var TASK_RANK = LEVELS.length;
  var CAP = 80;
  var ORPHAN = 'jy:orphan';
  var MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  var NODE_W = 208;
  var NODE_H = 56;
  var STEP_X = 304; // column pitch: room for the wires between two columns
  var GAP_Y = 36; // between two tasks (with what hangs under them) in a column
  var PAD = 28;
  var BABY_INDENT = 32;
  var NEST_STEP = 20; // each level of subtask sits this much further in
  var NAME_CHARS = 20; // characters per line in a box: the name,
  var META_CHARS = 22; // and the smaller, indented details
  var PROGRESS_H = 14; // the progress row every task box carries under its name and details
  var BABY_CHARS = 20; // characters per line in a subtask box (its pause button takes the right-hand side)
  var WRAP_H = 800; // a column of tasks taller than this is folded into a grid
  var WRAP_COLS = 4;
  var ADD_SIZE = 24; // the "+" under a task's subtasks

  function levelById(id) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i];
    return null;
  }

  function rankOfLevel(level) {
    var lv = levelById(level);
    return lv ? lv.rank : -1;
  }

  function fold(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function parseDay(value) {
    if (value == null || value === '') return null;
    if (Object.prototype.toString.call(value) === '[object Date]') {
      if (isNaN(value.getTime())) return null;
      return { y: value.getFullYear(), m: value.getMonth(), d: value.getDate() };
    }
    var text = String(value);
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
    if (m) return { y: +m[1], m: +m[2] - 1, d: +m[3] };
    var t = Date.parse(text);
    if (isNaN(t)) return null;
    var dt = new Date(t);
    return { y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate() };
  }

  function dayKey(day) {
    return day.y * 10000 + (day.m + 1) * 100 + day.d;
  }

  function asDate(now) {
    if (Object.prototype.toString.call(now) === '[object Date]') return now;
    if (typeof now === 'number') return new Date(now);
    return new Date();
  }

  function formatDay(day, now) {
    var label = day.d + ' ' + MONTHS[day.m];
    var y = asDate(now).getFullYear();
    if (day.y !== y) label += ' ' + day.y;
    return label;
  }

  function formatMinutes(mins) {
    if (typeof mins !== 'number' || !(mins > 0)) return '';
    var m = Math.round(mins);
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60);
    var r = m % 60;
    return r ? h + ' h ' + r : h + ' h';
  }

  /** What a subtask box shows under its name: due day and effort (empty when it has neither). */
  function subMeta(c, now) {
    var bits = [];
    var overdue = false;
    var day = c.dueDate ? parseDay(c.dueDate) : null;
    if (day) {
      bits.push(formatDay(day, now));
      var today = parseDay(asDate(now));
      overdue = !c.done && dayKey(day) < dayKey(today);
    }
    if (c.minutes) bits.push(formatMinutes(c.minutes));
    return { text: bits.join(' · '), overdue: overdue };
  }

  function isClosed(rec) {
    if (!rec) return false;
    if (rec.category === 'completed' || rec.category === 'canceled') return true;
    if (typeof rec.progress === 'number' && rec.progress >= 100) return true;
    if (rec.dueComplete) return true;
    return false;
  }

  function depKind(types, id) {
    var t = types && types[id];
    if (t === 'needs' || t === 'after' || t === 'parts') return t;
    return 'needs';
  }

  function cleanIcon(raw) {
    if (global.DocsModel && typeof global.DocsModel.normalizeIcon === 'function') return global.DocsModel.normalizeIcon(raw);
    if (!raw || typeof raw !== 'object') return null;
    var name = typeof raw.i === 'string' ? raw.i : '';
    if (!/^[a-z0-9-]{1,40}$/.test(name)) return null;
    var out = { i: name };
    if (typeof raw.c === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.c)) out.c = raw.c.toLowerCase();
    return out;
  }

  function normalizeGoals(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    var nodes = [];
    var ids = Object.create(null);
    (Array.isArray(src.nodes) ? src.nodes : []).forEach(function (n) {
      var name = n && typeof n.name === 'string' ? n.name.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
      var level = n && ALIAS[n.level] ? ALIAS[n.level] : n && n.level;
      if (!name || !n.id || ids[n.id] || !levelById(level)) return;
      ids[String(n.id)] = true;
      var node = { id: String(n.id), level: level, name: name };
      var icon = cleanIcon(n.icon);
      if (icon) node.icon = icon;
      nodes.push(node);
    });
    var links = [];
    var seen = Object.create(null);
    (Array.isArray(src.links) ? src.links : []).forEach(function (l) {
      if (!l || l.from == null || l.to == null || String(l.from) === String(l.to)) return;
      var key = String(l.from) + '>' + String(l.to);
      if (seen[key]) return;
      seen[key] = true;
      links.push({ from: String(l.from), to: String(l.to) });
    });
    return { nodes: nodes, links: links };
  }

  function prepare(records, goals) {
    var list = Array.isArray(records) ? records : [];
    var cardIds = Object.create(null);
    var cards = [];
    list.forEach(function (rec) {
      if (!rec || rec.id == null || cardIds[String(rec.id)]) return;
      cardIds[String(rec.id)] = true;
      cards.push(rec);
    });

    var goalData = normalizeGoals(goals);
    var goalLevel = Object.create(null);
    var nodes = [];
    var byId = Object.create(null);

    function addNode(node) {
      if (byId[node.id]) return byId[node.id];
      byId[node.id] = node;
      nodes.push(node);
      return node;
    }

    goalData.nodes.forEach(function (g) {
      goalLevel[g.id] = g.level;
      var goalNode = { id: g.id, kind: 'goal', level: g.level, name: g.name, rec: null, checks: [] };
      if (g.icon) goalNode.icon = g.icon;
      addNode(goalNode);
    });

    cards.forEach(function (rec) {
      var checks = [];
      // A subtask can hold subtasks (one level, as the card stores them): they follow it in the list, one step deeper.
      function pushCheck(item, depth, parentItemId) {
        if (!item || typeof item.text !== 'string' || !item.text.trim()) return;
        var done = !!(item.done || (typeof item.progress === 'number' && item.progress >= 100));
        checks.push({
          itemId: item.id != null ? String(item.id) : '',
          depth: depth,
          parentItemId: parentItemId || '',
          text: item.text.replace(/\s+/g, ' ').trim().slice(0, 160),
          done: done,
          blocked: !!item.blocked && !done,
          progress: typeof item.progress === 'number' && isFinite(item.progress) ? item.progress : (done ? 100 : 0),
          dueDate: typeof item.dueDate === 'string' ? item.dueDate : '',
          minutes: typeof item.estimatedMinutes === 'number' && item.estimatedMinutes > 0 ? item.estimatedMinutes : 0,
          linkedId: item.linkedCardId ? String(item.linkedCardId) : '',
        });
        if (depth === 0 && Array.isArray(item.items) && !item.linkedCardId) {
          item.items.forEach(function (sub) { pushCheck(sub, 1, item.id != null ? String(item.id) : ''); });
        }
      }
      (Array.isArray(rec.items) ? rec.items : []).forEach(function (item) { pushCheck(item, 0, ''); });
      addNode({
        id: String(rec.id),
        kind: 'task',
        level: 'task',
        name: rec.name || '(sans titre)',
        rec: rec,
        checks: checks,
      });
    });

    function resolve(ref) {
      if (ref == null) return null;
      var s = String(ref);
      if (goalLevel[s]) return s;
      if (cardIds[s]) return s;
      if (s.indexOf('t:') === 0 && cardIds[s.slice(2)]) return s.slice(2);
      return null;
    }

    function rankOf(id) {
      if (cardIds[id]) return TASK_RANK;
      if (goalLevel[id]) return rankOfLevel(goalLevel[id]);
      return -1;
    }

    var edges = [];
    var edgeSeen = Object.create(null);
    var parent = Object.create(null);
    var parents = Object.create(null);
    var children = Object.create(null);

    function addEdge(edge) {
      if (edgeSeen[edge.id] || !byId[edge.from] || !byId[edge.to]) return;
      edgeSeen[edge.id] = true;
      edges.push(edge);
    }

    goalData.links.forEach(function (l) {
      var from = resolve(l.from);
      var to = resolve(l.to);
      if (!from || !to || from === to) return;
      var rf = rankOf(from);
      var rt = rankOf(to);
      if (!(rf > rt && rt >= 0)) return;
      var cross = !!parent[from];
      if (!parent[from]) parent[from] = to;
      if (!parents[from]) parents[from] = [];
      parents[from].push(to);
      if (!children[to]) children[to] = [];
      children[to].push(from);
      addEdge({ id: 'serves:' + from + '>' + to, kind: 'serves', dep: null, from: from, to: to, cross: cross });
    });

    cards.forEach(function (rec) {
      var from = String(rec.id);
      var deps = (rec.inputs && rec.inputs.dependsOn) || [];
      var types = (rec.inputs && rec.inputs.depTypes) || {};
      deps.forEach(function (d) {
        var to = resolve(d);
        if (!to || to === from || !cardIds[to]) return;
        addEdge({
          id: 'depends:' + from + '>' + to,
          kind: 'depends',
          dep: depKind(types, d),
          from: from,
          to: to,
          cross: false,
        });
      });
      (Array.isArray(rec.items) ? rec.items : []).forEach(function (item) {
        if (!item || !item.linkedCardId) return;
        var to = resolve(item.linkedCardId);
        if (!to || to === from || !cardIds[to]) return;
        addEdge({ id: 'sub:' + from + '>' + to, kind: 'sub', dep: null, from: from, to: to, cross: false });
      });
    });

    var state = Object.create(null);
    var blocker = Object.create(null);
    var openAfter = Object.create(null);
    var unblocks = Object.create(null);

    function recOf(id) {
      var n = byId[id];
      return n && n.rec;
    }

    cards.forEach(function (rec) {
      unblocks[String(rec.id)] = 0;
    });

    function firstOpen(rec, kinds) {
      var deps = (rec.inputs && rec.inputs.dependsOn) || [];
      var types = (rec.inputs && rec.inputs.depTypes) || {};
      for (var i = 0; i < deps.length; i++) {
        var kind = depKind(types, deps[i]);
        if (kinds.indexOf(kind) < 0) continue;
        var to = resolve(deps[i]);
        if (!to || !cardIds[to]) continue;
        var other = recOf(to);
        if (other && !isClosed(other)) {
          return { id: to, name: other.name || '(sans titre)' };
        }
      }
      return null;
    }

    cards.forEach(function (rec) {
      var id = String(rec.id);
      var gate = firstOpen(rec, ['needs']);
      if (isClosed(rec)) state[id] = 'done';
      else if (rec.blocked) state[id] = 'blocked';
      else if (gate) state[id] = 'waiting';
      else state[id] = 'ready';
      blocker[id] = gate;
      openAfter[id] = firstOpen(rec, ['after']);
      if (state[id] === 'done') return;
      var deps = (rec.inputs && rec.inputs.dependsOn) || [];
      var types = (rec.inputs && rec.inputs.depTypes) || {};
      var counted = Object.create(null);
      deps.forEach(function (d) {
        if (depKind(types, d) !== 'needs') return;
        var to = resolve(d);
        if (!to || counted[to] || unblocks[to] == null) return;
        counted[to] = true;
        unblocks[to] += 1;
      });
    });

    return {
      nodes: nodes,
      edges: edges,
      byId: byId,
      parent: parent,
      parents: parents,
      children: children,
      state: state,
      blocker: blocker,
      openAfter: openAfter,
      unblocks: unblocks,
    };
  }

  function walkUp(graph, id, includeSelf) {
    var out = [];
    var seen = Object.create(null);
    var start = graph.byId[id];
    if (includeSelf && start && start.kind !== 'task') {
      out.push(start);
      seen[id] = true;
    }
    var cur = graph.parent[id];
    while (cur && !seen[cur] && graph.byId[cur]) {
      seen[cur] = true;
      out.push(graph.byId[cur]);
      cur = graph.parent[cur];
    }
    return out;
  }

  function chain(graph, id) {
    return walkUp(graph, id, true)
      .slice()
      .reverse()
      .map(function (n) {
        return { id: n.id, name: n.name, level: n.level };
      });
  }

  function named(graph, id) {
    var n = graph.byId[id];
    return n ? { id: n.id, name: n.name, level: n.level, state: graph.state[id] || '' } : null;
  }

  function linksOf(graph, id) {
    var prereqs = [];
    var next = [];
    var subs = [];
    (graph.edges || []).forEach(function (e) {
      if (e.kind === 'depends' && e.from === id) {
        var p = named(graph, e.to);
        if (p) prereqs.push(Object.assign({ dep: e.dep }, p));
      } else if (e.kind === 'depends' && e.to === id) {
        var n = named(graph, e.from);
        if (n) next.push(Object.assign({ dep: e.dep }, n));
      } else if (e.kind === 'sub' && (e.from === id || e.to === id)) {
        var other = e.from === id ? e.to : e.from;
        var s = named(graph, other);
        if (s) subs.push(s);
      }
    });
    var parents = ((graph.parents && graph.parents[id]) || []).map(function (pid) {
      return named(graph, pid);
    }).filter(Boolean);
    return { prereqs: prereqs, next: next, parents: parents, subs: subs };
  }

  function tasksUnder(graph, id) {
    var out = [];
    var seen = Object.create(null);
    function walk(cur) {
      ((graph.children && graph.children[cur]) || []).forEach(function (cid) {
        if (seen[cid]) return;
        seen[cid] = true;
        var n = graph.byId[cid];
        if (!n) return;
        if (n.kind === 'task') out.push(cid);
        else walk(cid);
      });
    }
    walk(id);
    return out;
  }

  function projectIdOf(graph, id) {
    var cur = graph.parent[id];
    var seen = Object.create(null);
    while (cur && !seen[cur]) {
      seen[cur] = true;
      var n = graph.byId[cur];
      if (n && n.level === 'project') return cur;
      cur = graph.parent[cur];
    }
    return null;
  }

  function missionIdOf(graph, id) {
    var cur = graph.parent[id];
    var seen = Object.create(null);
    while (cur && !seen[cur]) {
      seen[cur] = true;
      var n = graph.byId[cur];
      if (n && n.level === 'mission') return cur;
      cur = graph.parent[cur];
    }
    return null;
  }

  function dueInfo(rec, now) {
    var day = parseDay(rec && (rec.dueDate || rec.due));
    if (!day) return { band: 4, delta: 0, reason: '', label: '', state: '' };
    var delta = dayKey(day) - dayKey(parseDay(asDate(now)));
    var label = formatDay(day, now);
    if (delta < 0) return { band: 0, delta: delta, reason: 'En retard', label: label, state: 'overdue' };
    if (delta === 0) return { band: 1, delta: 0, reason: "Aujourd'hui", label: label, state: 'today' };
    if (delta === 1) return { band: 2, delta: 1, reason: 'Demain', label: label, state: 'soon' };
    if (delta <= 14) return { band: 2, delta: delta, reason: 'Dans ' + delta + ' jours', label: label, state: 'soon' };
    return { band: 3, delta: delta, reason: '', label: label, state: 'later' };
  }

  function unblockText(n) {
    if (n === 1) return 'Débloque 1 tâche';
    if (n > 1) return 'Débloque ' + n + ' tâches';
    return '';
  }

  function assigneeNames(rec) {
    var out = [];
    (rec && rec.assignees ? rec.assignees : []).forEach(function (a) {
      var name = a && (a.name || a.fullName);
      if (name) out.push(String(name));
    });
    return out;
  }

  function actionOf(graph, id, now) {
    var node = graph.byId[id];
    var rec = node && node.rec;
    if (!node || !rec) return null;
    var due = dueInfo(rec, now);
    var proj = projectIdOf(graph, id);
    var miss = missionIdOf(graph, id);
    var effort = formatMinutes(rec.estimatedMinutes);
    var also = ((graph.parents && graph.parents[id]) || []).filter(function (pid) {
      return pid !== graph.parent[id];
    }).map(function (pid) {
      return named(graph, pid);
    }).filter(Boolean);
    return {
      id: id,
      name: node.name,
      state: graph.state[id] || 'ready',
      projectId: proj || '',
      projectName: proj && graph.byId[proj] ? graph.byId[proj].name : '',
      missionId: miss || '',
      missionName: miss && graph.byId[miss] ? graph.byId[miss].name : '',
      also: also,
      reasons: [],
      dueLabel: due.label,
      dueState: due.state,
      dueBand: due.band,
      dueDelta: due.delta,
      dueReason: due.reason,
      effortLabel: effort,
      unblocks: graph.unblocks[id] || 0,
      sequence: graph.openAfter[id] ? 1 : 0,
      afterName: graph.openAfter[id] ? graph.openAfter[id].name : '',
      blockerId: graph.blocker[id] ? graph.blocker[id].id : '',
      blockerName: graph.blocker[id] ? graph.blocker[id].name : '',
      score: typeof rec.priorityScore === 'number' ? rec.priorityScore : null,
      minutes: typeof rec.estimatedMinutes === 'number' && rec.estimatedMinutes > 0 ? rec.estimatedMinutes : null,
      assignees: assigneeNames(rec),
    };
  }

  function byRank(a, b) {
    if (a.dueBand !== b.dueBand) return a.dueBand - b.dueBand;
    if (a.dueDelta !== b.dueDelta) return a.dueDelta - b.dueDelta;
    if (a.sequence !== b.sequence) return a.sequence - b.sequence;
    if (a.unblocks !== b.unblocks) return b.unblocks - a.unblocks;
    var as = a.score == null ? -Infinity : a.score;
    var bs = b.score == null ? -Infinity : b.score;
    if (as !== bs) return bs - as;
    var am = a.minutes == null ? Infinity : a.minutes;
    var bm = b.minutes == null ? Infinity : b.minutes;
    if (am !== bm) return am - bm;
    return a.name.localeCompare(b.name, 'fr');
  }

  function fillReasons(item, extra) {
    var parts = [];
    if (item.state === 'waiting' && item.blockerName) parts.push('En attente de ' + item.blockerName);
    else if (item.state === 'blocked') parts.push(item.blockerName ? 'En attente de ' + item.blockerName : 'Marquée bloquée');
    else if (item.dueReason) parts.push(item.dueReason);
    var unlocks = unblockText(item.unblocks);
    if (unlocks) parts.push(unlocks);
    if (item.state === 'ready' && item.effortLabel) parts.push('Environ ' + item.effortLabel);
    if (item.state === 'ready' && item.afterName) parts.push('Vient après ' + item.afterName);
    if (extra) parts.push(extra);
    var out = [];
    parts.forEach(function (p) {
      if (p && out.length < 2 && out.indexOf(p) < 0) out.push(p);
    });
    item.reasons = out;
  }

  function nextActions(graph, opts) {
    opts = opts || {};
    var now = asDate(opts.now);
    var limit = opts.limit == null ? 5 : opts.limit;
    var blockedLimit = opts.blockedLimit == null ? 3 : opts.blockedLimit;
    var ready = [];
    var held = [];
    if (!graph || !graph.nodes) return { now: [], blocked: [] };
    graph.nodes.forEach(function (n) {
      if (n.kind !== 'task') return;
      var st = graph.state[n.id];
      if (st === 'done') return;
      var item = actionOf(graph, n.id, now);
      if (!item) return;
      if (st === 'ready') ready.push(item);
      else held.push(item);
    });
    ready.sort(byRank);
    var seenProject = Object.create(null);
    ready.forEach(function (item) {
      var extra = '';
      if (item.projectId && !seenProject[item.projectId]) {
        seenProject[item.projectId] = true;
        extra = 'Prochaine étape de ' + item.projectName;
      }
      fillReasons(item, extra);
    });
    held.sort(function (a, b) {
      if (a.unblocks !== b.unblocks) return b.unblocks - a.unblocks;
      return byRank(a, b);
    });
    held.forEach(function (item) {
      fillReasons(item, '');
    });
    return { now: ready.slice(0, limit), blocked: held.slice(0, blockedLimit) };
  }

  function summarize(graph, id) {
    var counts = { open: 0, done: 0, blocked: 0, waiting: 0 };
    var ids = id === ORPHAN
      ? graph.nodes.filter(function (n) { return n.kind === 'task' && !graph.parent[n.id]; }).map(function (n) { return n.id; })
      : tasksUnder(graph, id);
    ids.forEach(function (tid) {
      var st = graph.state[tid] || 'ready';
      if (st === 'done') counts.done += 1;
      else if (st === 'blocked') counts.blocked += 1;
      else if (st === 'waiting') counts.waiting += 1;
      else counts.open += 1;
    });
    return counts;
  }

  function goalState(counts) {
    if (counts.blocked) return 'blocked';
    if (!counts.open && counts.waiting) return 'waiting';
    if (!counts.open && !counts.waiting && !counts.blocked && counts.done) return 'done';
    return 'ready';
  }

  /**
   * A long column of tasks is folded into up to four side-by-side columns, read top to bottom then left to right.
   * A task moves with everything hanging under it (checklist boxes and "+"); later columns shift right.
   */
  function wrapColumns(cols, babies) {
    var under = Object.create(null);
    babies.forEach(function (b) { (under[b.parent] || (under[b.parent] = [])).push(b); });
    var shift = 0;
    Object.keys(cols).map(Number).sort(function (a, b) { return a - b; }).forEach(function (col) {
      var blocks = cols[col].map(function (n) {
        var kids = under[n.id] || [];
        var bottom = kids.reduce(function (m, b) { return Math.max(m, b.y + b.h); }, n.y + n.h);
        return { n: n, kids: kids, h: bottom - n.y };
      });
      var total = blocks.reduce(function (sum, b) { return sum + b.h + GAP_Y; }, 0);
      var count = blocks[0].n.kind === 'task' && total > WRAP_H ? Math.min(WRAP_COLS, Math.ceil(total / WRAP_H)) : 1;
      var target = total / count;
      var sub = 0;
      var done = 0;
      var y = PAD;
      blocks.forEach(function (b) {
        if (sub < count - 1 && y > PAD && done + b.h / 2 > target * (sub + 1)) { sub += 1; y = PAD; }
        var dx = (shift + (count > 1 ? sub : 0)) * STEP_X;
        var dy = count > 1 ? y - b.n.y : 0;
        [b.n].concat(b.kids).forEach(function (box) { box.x += dx; box.y += dy; });
        y += b.h + GAP_Y;
        done += b.h + GAP_Y;
      });
      shift += count - 1;
    });
  }

  // Lines a text takes when wrapped between words at `per` characters (long words break anywhere).
  function wrapLines(text, per) {
    var lines = 1;
    var used = 0;
    String(text || '').split(/\s+/).forEach(function (word) {
      var len = word.length;
      if (used && used + 1 + len <= per) { used += 1 + len; return; }
      if (used) lines += 1;
      while (len > per) { len -= per; lines += 1; }
      used = len;
    });
    return lines;
  }

  function layout(graph, opts) {
    opts = opts || {};
    var empty = { zoom: opts.zoom || 'overview', focus: opts.focus || null, nodes: [], edges: [], width: 0, height: 0, truncated: 0 };
    if (!graph || !graph.nodes) return empty;
    var zoom = opts.zoom || 'overview';
    var focus = opts.focus || null;
    var hideDone = opts.hideDone !== false;
    var now = asDate(opts.now);
    var query = fold(opts.query || '');
    var cap = opts.cap == null ? CAP : opts.cap;
    var show = Object.create(null);

    function hiddenDone(id) {
      var n = graph.byId[id];
      return !!(hideDone && n && n.kind === 'task' && graph.state[id] === 'done');
    }

    function reveal(id) {
      var seen = Object.create(null);
      var cur = id;
      while (cur && !seen[cur] && graph.byId[cur]) {
        seen[cur] = true;
        if (!hiddenDone(cur)) show[cur] = true;
        cur = graph.parent[cur];
      }
    }

    if (query) {
      graph.nodes.forEach(function (n) {
        if (fold(n.name).indexOf(query) >= 0) reveal(n.id);
      });
    } else if (zoom === 'overview') {
      graph.nodes.forEach(function (n) {
        if (n.kind !== 'task') show[n.id] = true;
        else if (!hiddenDone(n.id)) show[n.id] = true;
      });
    } else if (zoom === 'task' && focus && graph.byId[focus] && graph.byId[focus].kind === 'task') {
      reveal(focus);
      graph.edges.forEach(function (e) {
        if (e.kind !== 'depends' && e.kind !== 'sub') return;
        if (e.from === focus) reveal(e.to);
        if (e.to === focus) reveal(e.from);
      });
      var proj = projectIdOf(graph, focus);
      if (proj) {
        var under = tasksUnder(graph, proj).filter(function (id) { return !hiddenDone(id); });
        if (under.length <= 12) under.forEach(reveal);
      }
    } else if (focus && graph.byId[focus]) {
      var root = focus;
      if (graph.byId[root].kind === 'task') root = projectIdOf(graph, root) || graph.parent[root] || root;
      reveal(root);
      if (graph.byId[root] && graph.byId[root].kind !== 'task') {
        tasksUnder(graph, root).forEach(function (id) {
          if (!hiddenDone(id)) show[id] = true;
        });
        var seenG = Object.create(null);
        function goalsDown(id) {
          if (seenG[id]) return;
          seenG[id] = true;
          show[id] = true;
          ((graph.children && graph.children[id]) || []).forEach(function (cid) {
            var n = graph.byId[cid];
            if (n && n.kind !== 'task') goalsDown(cid);
          });
        }
        goalsDown(root);
      }
    } else {
      graph.nodes.forEach(function (n) {
        if (n.kind !== 'task') show[n.id] = true;
        else if (!hiddenDone(n.id)) show[n.id] = true;
      });
    }

    var taskIds = Object.keys(show).filter(function (id) {
      return graph.byId[id] && graph.byId[id].kind === 'task';
    });
    var truncated = 0;
    if (cap >= 0 && taskIds.length > cap) {
      var ranked = taskIds.map(function (id) {
        return actionOf(graph, id, asDate(opts.now));
      }).filter(Boolean);
      ranked.sort(byRank);
      var keep = Object.create(null);
      ranked.slice(0, cap).forEach(function (item) { keep[item.id] = true; });
      if (query) {
        graph.nodes.forEach(function (n) {
          if (n.kind === 'task' && fold(n.name).indexOf(query) >= 0) keep[n.id] = true;
        });
      }
      if (focus && graph.byId[focus] && graph.byId[focus].kind === 'task') keep[focus] = true;
      taskIds.forEach(function (id) {
        if (!keep[id]) {
          delete show[id];
          truncated += 1;
        }
      });
    }

    var orphans = Object.keys(show).filter(function (id) {
      var n = graph.byId[id];
      return n && n.kind === 'task' && !graph.parent[id];
    });
    var orphanLandmark = orphans.length > 0;
    if (!orphanLandmark && !query && zoom === 'overview') {
      graph.nodes.forEach(function (n) {
        if (n.kind === 'task' && !graph.parent[n.id] && !hiddenDone(n.id)) orphanLandmark = true;
      });
    }

    var treeParent = Object.create(null);
    Object.keys(graph.parent).forEach(function (k) { treeParent[k] = graph.parent[k]; });
    var laid = [];
    Object.keys(show).forEach(function (id) {
      var n = graph.byId[id];
      if (!n) return;
      var counts = n.kind === 'task' ? null : summarize(graph, id);
      laid.push({
        id: n.id,
        kind: n.kind,
        level: n.level,
        name: n.name,
        icon: n.icon || null,
        rec: n.rec,
        checks: n.checks || [],
        state: n.kind === 'task' ? (graph.state[id] || 'ready') : goalState(counts),
        counts: counts,
        here: opts.hereId != null && String(opts.hereId) === id,
      });
    });

    if (orphanLandmark) {
      orphans.forEach(function (id) { treeParent[id] = ORPHAN; });
      laid.push({
        id: ORPHAN,
        kind: 'bucket',
        level: 'project',
        name: 'Sans projet',
        rec: null,
        checks: [],
        state: goalState(summarize(graph, ORPHAN)),
        counts: summarize(graph, ORPHAN),
        here: false,
      });
    }

    var depth = Object.create(null);
    var depOf = Object.create(null);
    laid.forEach(function (n) {
      if (n.kind === 'task') depOf[n.id] = [];
    });
    graph.edges.forEach(function (e) {
      if (e.kind !== 'depends' || e.dep === 'parts') return;
      if (depOf[e.from] && depOf[e.to]) depOf[e.from].push(e.to);
    });
    function depthOf(id, stack) {
      if (depth[id] != null) return depth[id];
      if (stack[id] || !depOf[id]) return 0;
      stack[id] = 1;
      var max = 0;
      depOf[id].forEach(function (p) {
        max = Math.max(max, 1 + depthOf(p, stack));
      });
      delete stack[id];
      depth[id] = max;
      return max;
    }
    laid.forEach(function (n) {
      if (n.kind === 'task') depthOf(n.id, Object.create(null));
    });

    var present = Object.create(null);
    graph.nodes.forEach(function (n) {
      if (n.kind === 'goal') present[rankOfLevel(n.level)] = true;
    });
    laid.forEach(function (n) {
      if (n.kind === 'bucket') present[4] = true;
    });
    var rankOrder = Object.keys(present).map(function (k) { return +k; }).sort(function (a, b) { return a - b; });
    var compact = Object.create(null);
    rankOrder.forEach(function (rank, i) { compact[rank] = i; });
    var taskCol0 = rankOrder.length;

    var byCol = Object.create(null);
    laid.forEach(function (n) {
      var col = n.kind === 'task'
        ? taskCol0 + (depth[n.id] || 0)
        : compact[n.kind === 'bucket' ? 4 : rankOfLevel(n.level)];
      if (col == null) col = 0;
      n.col = col;
      n.w = NODE_W;
      n.h = NODE_H;
      if (!byCol[col]) byCol[col] = [];
      byCol[col].push(n);
    });

    var index = Object.create(null);
    laid.forEach(function (n) { index[n.id] = n; });
    var localChildren = Object.create(null);
    laid.forEach(function (n) { localChildren[n.id] = []; });
    laid.forEach(function (n) {
      var p = treeParent[n.id];
      if (p && localChildren[p]) localChildren[p].push(n.id);
    });
    function childSort(a, b) {
      var da = depth[a] || 0;
      var db = depth[b] || 0;
      if (da !== db) return da - db;
      return index[a].name.localeCompare(index[b].name, 'fr');
    }
    var ideal = Object.create(null);
    var cursor = 0;
    function walk(id, stack) {
      if (stack[id]) return ideal[id] || 0;
      stack[id] = 1;
      var kids = (localChildren[id] || []).slice().sort(childSort);
      if (!kids.length) ideal[id] = cursor++;
      else {
        var ys = kids.map(function (k) { return walk(k, stack); });
        ideal[id] = (ys[0] + ys[ys.length - 1]) / 2;
      }
      delete stack[id];
      return ideal[id];
    }
    laid.forEach(function (n) {
      var p = treeParent[n.id];
      if (!p || !index[p]) walk(n.id, Object.create(null));
    });
    laid.forEach(function (n) {
      if (ideal[n.id] == null) ideal[n.id] = cursor++;
    });

    var width = PAD;
    var height = PAD;
    var babies = [];
    var babyEdges = [];
    Object.keys(byCol).forEach(function (key) {
      var list = byCol[key];
      list.sort(function (a, b) {
        if (ideal[a.id] !== ideal[b.id]) return ideal[a.id] - ideal[b.id];
        return a.name.localeCompare(b.name, 'fr');
      });
      var y = PAD;
      list.forEach(function (n) {
        // The box grows with what it shows: the name and the details under it both wrap.
        var lines = wrapLines(n.name, NAME_CHARS);
        var metaLines = opts.metaOf ? wrapLines(opts.metaOf(n), META_CHARS) : 1;
        n.h = 29 + lines * 17 + metaLines * 16 + (n.kind === 'task' ? PROGRESS_H : 0);
        n.x = PAD + n.col * STEP_X;
        n.y = y;
        y += n.h + GAP_Y;
        width = Math.max(width, n.x + n.w + PAD);
        height = Math.max(height, n.y + n.h + PAD);
        if (n.kind !== 'task') return;
        // The card's own checklist items hang under it as small nodes (items linked to a card are wired to that card instead).
        var below = n.y + n.h;
        var shown = Object.create(null); // top-level item id -> its box id, so nested ones hang under it
        function putCheck(c, i, depth) {
          var key = c.itemId || String(i);
          var meta = subMeta(c, now);
          var cl = Math.max(1, Math.ceil(String(c.text).length / (BABY_CHARS - depth * 4)));
          var indent = BABY_INDENT + depth * NEST_STEP;
          var b = {
            id: 'chk:' + n.id + ':' + key,
            kind: 'check',
            level: 'check',
            name: c.text,
            rec: null,
            checks: [],
            state: c.done ? 'done' : (c.blocked ? 'blocked' : 'ready'),
            counts: null,
            here: false,
            parent: n.id,
            itemId: c.itemId,
            depth: depth,
            parentItemId: c.parentItemId || '',
            progress: c.progress,
            dueDate: c.dueDate,
            minutes: c.minutes,
            meta: meta.text,
            overdue: meta.overdue,
            col: n.col,
            w: NODE_W - indent,
            h: 14 + cl * 16 + (meta.text ? 16 : 0),
            offX: indent,
            offY: below + 8 - n.y,
          };
          b.x = n.x + b.offX;
          b.y = n.y + b.offY;
          below = b.y + b.h;
          babies.push(b);
          var from = depth && shown[c.parentItemId] ? shown[c.parentItemId] : n.id;
          babyEdges.push({ id: 'check:' + n.id + ':' + key, kind: 'check', dep: null, from: from, to: b.id, cross: false });
          width = Math.max(width, b.x + b.w + PAD);
          height = Math.max(height, below + PAD);
          return b;
        }
        (n.checks || []).forEach(function (c, i) {
          if (c.depth || c.linkedId || (hideDone && c.done)) return;
          var top = putCheck(c, i, 0);
          if (c.itemId) shown[c.itemId] = top.id;
          (n.checks || []).forEach(function (k, j) {
            if (k.depth && c.itemId && k.parentItemId === c.itemId && !(hideDone && k.done)) putCheck(k, j, 1);
          });
          // the field that adds a subtask under this one (opened from its menu)
          if (c.itemId && opts.adding != null && String(opts.adding) === 'sub:' + n.id + ':' + c.itemId && !c.done) {
            var nestIndent = BABY_INDENT + NEST_STEP;
            var nest = {
              id: 'add:' + n.id + ':' + c.itemId,
              kind: 'add',
              level: 'check',
              name: '',
              rec: null,
              checks: [],
              state: 'ready',
              counts: null,
              here: false,
              parent: n.id,
              under: c.itemId,
              draft: true,
              col: n.col,
              w: NODE_W - nestIndent,
              h: 30,
              offX: nestIndent,
              offY: below + 8 - n.y,
            };
            nest.x = n.x + nest.offX;
            nest.y = n.y + nest.offY;
            below = nest.y + nest.h;
            babies.push(nest);
            babyEdges.push({ id: 'check:' + n.id + ':add:' + c.itemId, kind: 'check', dep: null, from: top.id, to: nest.id, cross: false });
            width = Math.max(width, nest.x + nest.w + PAD);
            height = Math.max(height, below + PAD);
          }
        });
        if (n.state !== 'done') {
          // the "+" that adds a subtask: a small button under the last one, an input once it is clicked
          var drafting = opts.adding != null && String(opts.adding) === n.id;
          var adder = {
            id: 'add:' + n.id,
            kind: 'add',
            level: 'check',
            name: '',
            rec: null,
            checks: [],
            state: 'ready',
            counts: null,
            here: false,
            parent: n.id,
            draft: drafting,
            col: n.col,
            w: drafting ? NODE_W - BABY_INDENT : ADD_SIZE,
            h: drafting ? 30 : ADD_SIZE,
            offX: BABY_INDENT,
            offY: below + 8 - n.y,
          };
          adder.x = n.x + adder.offX;
          adder.y = n.y + adder.offY;
          below = adder.y + adder.h;
          babies.push(adder);
          babyEdges.push({ id: 'check:' + n.id + ':add', kind: 'check', dep: null, from: n.id, to: adder.id, cross: false });
          width = Math.max(width, adder.x + adder.w + PAD);
          height = Math.max(height, below + PAD);
        }
        if (below > n.y + n.h) y = below + GAP_Y;
      });
    });
    wrapColumns(byCol, babies);
    babies.forEach(function (b) { laid.push(b); });
    width = PAD;
    height = PAD;
    laid.forEach(function (n) {
      width = Math.max(width, n.x + n.w + PAD);
      height = Math.max(height, n.y + n.h + PAD);
    });

    var laidIds = Object.create(null);
    laid.forEach(function (n) { laidIds[n.id] = true; });
    var outEdges = graph.edges.filter(function (e) {
      return laidIds[e.from] && laidIds[e.to];
    }).map(function (e) {
      return { id: e.id, kind: e.kind, dep: e.dep, from: e.from, to: e.to, cross: !!e.cross };
    });
    babyEdges.forEach(function (e) { outEdges.push(e); });
    // a fan of wires to "Sans projet" says nothing once the tasks sit in a grid: only a lone column keeps them
    if (orphans.length <= 6) {
      orphans.forEach(function (id) {
        outEdges.push({ id: 'serves:' + id + '>' + ORPHAN, kind: 'serves', dep: null, from: id, to: ORPHAN, cross: false });
      });
    }

    return {
      zoom: zoom,
      focus: focus,
      nodes: laid,
      edges: outEdges,
      width: width,
      height: height,
      truncated: truncated,
    };
  }

  /** Hierarchy rank of a graph node: goals by level (0 = vision), tasks last, -1 for anything else. */
  function rankOfNode(n) {
    if (!n) return -1;
    if (n.kind === 'task') return TASK_RANK;
    if (n.kind === 'goal') return rankOfLevel(n.level);
    return -1;
  }

  /**
   * True when making `from` depend on `to` would close a dependency loop (`to` already depends on `from`, directly
   * or not). A link whose id is `exceptId` is ignored, so moving one end of a link is judged without that link.
   */
  function wouldCycle(graph, from, to, exceptId) {
    if (from === to) return true;
    var adj = Object.create(null);
    ((graph && graph.edges) || []).forEach(function (e) {
      if (e.kind !== 'depends' || e.id === exceptId) return;
      (adj[e.from] = adj[e.from] || []).push(e.to);
    });
    var seen = Object.create(null);
    var todo = [to];
    while (todo.length) {
      var n = todo.pop();
      if (n === from) return true;
      if (seen[n]) continue;
      seen[n] = true;
      (adj[n] || []).forEach(function (m) { todo.push(m); });
    }
    return false;
  }

  global.JourneyModel = {
    rankOfNode: rankOfNode,
    wouldCycle: wouldCycle,
    LEVELS: LEVELS,
    CAP: CAP,
    ORPHAN_ID: ORPHAN,
    prepare: prepare,
    nextActions: nextActions,
    layout: layout,
    chain: chain,
    linksOf: linksOf,
    summarize: summarize,
    formatMinutes: formatMinutes,
    isClosed: isClosed,
  };
})(typeof window !== 'undefined' ? window : this);
