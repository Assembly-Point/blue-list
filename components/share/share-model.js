/*
 * Role: pure logic of the public progress links (Partager). No Trello / DOM access: test/share-model.test.js.
 *  - buildTree   board cards + goal-map places → projects → cards → sub tasks (the tree the owner ticks from)
 *  - pickTree    keeps the ticked ids (a ticked node keeps everything under it)
 *  - tickOf / toggleChosen   the tick tree of the dialog (a ticked parent covers its children)
 *  - rollup      progress (0..100) weighted by estimate (minutes), time left, done count: the public page and the dialog
 * Also loaded by share.html (the public page), so it must stay free of app globals.
 */
(function (global) {
  'use strict';

  var NO_PROJECT = 'Sans projet';

  function clamp(p) {
    p = Number(p);
    return isFinite(p) ? Math.max(0, Math.min(100, p)) : 0;
  }

  function minutes(n) {
    n = Number(n);
    return isFinite(n) && n > 0 ? n : 0;
  }

  /** One sub task (completion item), with its own nested checklist. o.progressOf / o.estimateOf read Blue List's rules. */
  function itemNode(item, o) {
    var title = String(item.text || item.title || '').trim();
    if (!title) return null;
    var node = { id: String(item.id || title), title: title };
    var p = o.progressOf ? o.progressOf(item) : item.progress;
    node.progress = clamp(item.done === true ? 100 : p);
    if (node.progress >= 100) node.done = true;
    var e = minutes(o.estimateOf ? o.estimateOf(item) : item.estimate);
    if (e) node.estimate = e;
    var kids = (Array.isArray(item.items) ? item.items : []).map(function (x) { return itemNode(x, o); }).filter(Boolean);
    if (kids.length) node.children = kids;
    return node;
  }

  function cardNode(rec, o) {
    var title = String(rec.name || '').trim();
    if (!title) return null;
    var node = { id: String(rec.id), title: title };
    var kids = (Array.isArray(rec.items) ? rec.items : []).map(function (x) { return itemNode(x, o); }).filter(Boolean);
    if (kids.length) {
      node.children = kids;
      // Sub tasks without any estimate share the card's estimate, so the card keeps its weight in the project.
      var r = rollup(node);
      var own = minutes(rec.estimatedMinutes);
      if (!r.estimate && own) node.children = kids.map(function (k) { return k.children ? k : Object.assign({}, k, { estimate: own / kids.length }); });
    } else {
      node.progress = clamp(rec.dueComplete ? 100 : rec.progress);
      var e = minutes(rec.estimatedMinutes);
      if (e) node.estimate = e;
    }
    if (rec.dueComplete || rollup(node).progress >= 100) node.done = true;
    return node;
  }

  /**
   * records: GanttTrello.loadBoard(t).cards. places: WorkOS.places(goals) → { cardId: { project, projectId } }.
   * projects: [{ id, name }] of the goal map, so projects keep the map's order. o: { progressOf, estimateOf }.
   * Returns [{ id: 'project:<id>', title, project: true, children: cards }], "Sans projet" last.
   */
  function buildTree(records, places, projects, o) {
    o = o || {};
    places = places || {};
    var groups = [];
    var byKey = Object.create(null);
    function group(key, title) {
      if (!byKey[key]) {
        byKey[key] = { id: 'project:' + key, title: title, project: true, children: [] };
        groups.push(byKey[key]);
      }
      return byKey[key];
    }
    (projects || []).forEach(function (p) {
      if (p && p.id && p.name) group(p.id, p.name);
    });
    (records || []).forEach(function (rec) {
      if (!rec || rec.closed) return;
      var node = cardNode(rec, o);
      if (!node) return;
      var place = places[rec.id];
      var g = place && place.projectId ? group(place.projectId, place.project || NO_PROJECT) : group('', NO_PROJECT);
      g.children.push(node);
    });
    var none = byKey[''];
    var out = groups.filter(function (g) { return g.children.length && g !== none; });
    if (none && none.children.length) out.push(none);
    return out;
  }

  /** Progress (0..100) weighted by estimate; without estimates every task weighs the same. */
  function combine(parts) {
    if (!parts.length) return { progress: 0, estimate: 0, remaining: 0, doneCount: 0, count: 0 };
    var withEst = parts.filter(function (p) { return p.estimate > 0; });
    var estimate = withEst.reduce(function (s, p) { return s + p.estimate; }, 0);
    var fallback = withEst.length ? estimate / withEst.length : 1;
    var weight = 0;
    var sum = 0;
    parts.forEach(function (p) {
      var w = p.estimate > 0 ? p.estimate : fallback;
      weight += w;
      sum += w * p.progress;
    });
    return {
      progress: weight ? sum / weight : 0,
      estimate: estimate,
      remaining: parts.reduce(function (s, p) { return s + p.remaining; }, 0),
      doneCount: parts.reduce(function (s, p) { return s + p.doneCount; }, 0),
      count: parts.reduce(function (s, p) { return s + p.count; }, 0),
    };
  }

  function rollup(node) {
    var kids = (node && node.children) || [];
    if (!kids.length) {
      var p = node.done ? 100 : clamp(node.progress);
      var e = minutes(node.estimate);
      return { progress: p, estimate: e, remaining: (e * (100 - p)) / 100, doneCount: p >= 100 ? 1 : 0, count: 1 };
    }
    return combine(kids.map(rollup));
  }

  function rollupAll(items) {
    return combine((items || []).map(rollup));
  }

  function pickTree(items, chosen) {
    var out = [];
    (items || []).forEach(function (t) {
      if (chosen[t.id]) {
        out.push(t);
        return;
      }
      var kids = pickTree(t.children, chosen);
      if (kids.length) out.push(Object.assign({}, t, { children: kids }));
    });
    return out;
  }

  function asSet(list) {
    var s = Object.create(null);
    (list || []).forEach(function (id) { s[id] = true; });
    return s;
  }

  function pathTo(items, id) {
    for (var i = 0; i < (items || []).length; i++) {
      var t = items[i];
      if (t.id === id) return [t];
      var below = pathTo(t.children, id);
      if (below) return [t].concat(below);
    }
    return null;
  }

  function descendants(t) {
    var out = [];
    (t.children || []).forEach(function (c) { out.push(c.id); out = out.concat(descendants(c)); });
    return out;
  }

  /** 'on' (ticked or under a ticked parent), 'some' (something below is ticked) or 'off'. */
  function tickOf(items, chosen, id) {
    var set = asSet(chosen);
    var path = pathTo(items, id);
    if (!path) return 'off';
    if (path.some(function (t) { return set[t.id]; })) return 'on';
    return descendants(path[path.length - 1]).some(function (d) { return set[d]; }) ? 'some' : 'off';
  }

  /** Ticks or unticks one row; the list never holds a node together with one of its descendants. */
  function toggleChosen(items, chosen, id) {
    var set = asSet(chosen);
    var path = pathTo(items, id);
    if (!path) return Object.keys(set);
    var self = path[path.length - 1];
    if (tickOf(items, chosen, id) !== 'on') {
      descendants(self).forEach(function (d) { delete set[d]; });
      set[id] = true;
      return Object.keys(set);
    }
    // Untick inside a ticked parent: drop the parent, tick the siblings along the way down.
    var top = 0;
    while (!set[path[top].id]) top++;
    delete set[path[top].id];
    for (var i = top; i < path.length - 1; i++) {
      (path[i].children || []).forEach(function (sib) { if (sib.id !== path[i + 1].id) set[sib.id] = true; });
    }
    return Object.keys(set);
  }

  /** What the server stores for a link: the ticked part, without the app's own flags. */
  function snapshot(link, tree) {
    function strip(n) {
      var o = { id: n.id, title: n.title };
      if (n.done) o.done = true;
      if (typeof n.progress === 'number') o.progress = Math.round(n.progress);
      if (n.estimate) o.estimate = Math.round(n.estimate);
      if (n.children && n.children.length) o.children = n.children.map(strip);
      return o;
    }
    var view = { title: String(link.title || '').trim(), items: pickTree(tree, asSet(link.chosen)).map(strip) };
    if (link.note && String(link.note).trim()) view.note = String(link.note).trim();
    return view;
  }

  /** Minutes as "45 min", "2 h 30", "3 j 4 h" (calendar days of 24 h). */
  function formatMinutes(min) {
    var m = Math.max(0, Math.round(Number(min) || 0));
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60);
    var rest = m % 60;
    if (h < 48) return rest ? h + ' h ' + (rest < 10 ? '0' : '') + rest : h + ' h';
    var d = Math.floor(h / 24);
    var rh = h % 24;
    return rh ? d + ' j ' + rh + ' h' : d + ' j';
  }

  global.ShareModel = {
    NO_PROJECT: NO_PROJECT,
    buildTree: buildTree,
    rollup: rollup,
    rollupAll: rollupAll,
    pickTree: pickTree,
    tickOf: tickOf,
    toggleChosen: toggleChosen,
    snapshot: snapshot,
    formatMinutes: formatMinutes,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.ShareModel;
})(typeof window !== 'undefined' ? window : globalThis);
