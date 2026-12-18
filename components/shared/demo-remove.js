/*
 * Role: takes the test data of the demo environment back out of the board. An item is test data when it
 * carries a name from DemoBlueberryData AND still looks as it was seeded. Anything changed since (and what
 * it depends on) is kept. plan() only reads; apply() removes what the plan listed.
 */
(function (global) {
  'use strict';

  var DAY = 86400000;

  function key(name) {
    return String(name || '').trim().toLocaleLowerCase('fr-CA');
  }

  function byName(list) {
    var out = Object.create(null);
    (list || []).forEach(function (x) { out[key(x.name || x.title)] = x; });
    return out;
  }

  function text(value) {
    return String(value || '').replace(/\r\n?/g, '\n').trim();
  }

  /** Stable JSON: the same content in another key order is the same. */
  function stable(value) {
    if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
    if (!value || typeof value !== 'object') return JSON.stringify(value === undefined ? null : value);
    return '{' + Object.keys(value).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(value[k]); }).join(',') + '}';
  }

  function dayOf(iso) {
    var d = new Date(iso);
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  }

  /** The day the demo was written: what most dates agree on (dates are stored as offsets from it). */
  function seedDay(pairs) {
    var votes = {};
    var best = null;
    pairs.forEach(function (p) {
      ['due', 'start'].forEach(function (k) {
        if (p.def[k] == null || !p.card[k]) return;
        var day = dayOf(p.card[k]) - p.def[k];
        votes[day] = (votes[day] || 0) + 1;
        if (best === null || votes[day] > votes[best]) best = day;
      });
    });
    return best === null ? null : Number(best);
  }

  async function rest(t, path, method, body) {
    var res = await global.SheetsTrello.trelloRest(t, path, method, body);
    if (!res || !res.ok) {
      var err = new Error((res && res.reason) || 'rest');
      err.reason = err.message;
      throw err;
    }
    return res.data;
  }

  async function subtasks(t, id) {
    if (!global.CompletionTrello) return [];
    var data = await global.CompletionTrello.getCardCompletionById(t, id);
    return ((data && data.items) || []).map(function (s) { return [s.text, Number(s.progress) || 0]; });
  }

  function cardUntouched(card, def, inputs, sub, listName, day) {
    var badges = card.badges || {};
    var dated = ['due', 'start'].every(function (k) {
      if (def[k] == null) return !card[k];
      return !!card[k] && dayOf(card[k]) - def[k] === day;
    });
    var who = (inputs.customAssignees || []).map(function (p) { return p.name; });
    var place = inputs.places && inputs.places.at ? inputs.places.at.name : '';
    var wantedPlace = def.place ? global.DemoBlueberryData.PLACES.filter(function (p) { return p.key === def.place; })[0].name : '';
    return (
      dated &&
      text(card.desc) === text(def.desc) &&
      key(listName) === key(def.list) &&
      !!card.dueComplete === !!def.done &&
      !badges.comments &&
      !badges.attachments &&
      Number(inputs.impact) === def.impact &&
      Number(inputs.ease) === def.ease &&
      !!inputs.enAttente === !!def.blocked &&
      stable(who) === stable(def.who ? [def.who] : []) &&
      key(place) === key(wantedPlace) &&
      stable(sub) === stable(def.sub || [])
    );
  }

  async function planCards(t, data, boardId) {
    var lists = {};
    (await rest(t, '/boards/' + boardId + '/lists', 'GET')).forEach(function (l) { lists[l.id] = l.name; });
    var open = await rest(t, '/boards/' + boardId + '/cards?fields=name,desc,idList,due,start,dueComplete,badges,idLabels', 'GET');
    var defs = byName(data.CARDS);
    var pairs = open.filter(function (c) { return defs[key(c.name)]; }).map(function (c) { return { card: c, def: defs[key(c.name)] }; });
    var day = seedDay(pairs);
    var out = { remove: [], kept: [], open: open };
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i];
      var inputs = (await global.PriorityTrello.getCardInputsById(t, p.card.id)) || {};
      var same = cardUntouched(p.card, p.def, inputs, await subtasks(t, p.card.id), lists[p.card.idList], day);
      (same ? out.remove : out.kept).push(p.card);
    }
    return out;
  }

  function relationKeys(entity, names) {
    return (entity.relations || []).map(function (r) { return r.type + '>' + key(names[r.to]); }).sort();
  }

  async function planEntities(t, data) {
    var state = await global.EntitiesTrello.load(t, { force: true });
    var defs = byName(data.ENTITIES);
    var names = {};
    state.entities.forEach(function (e) { names[e.id] = e.name; });
    var keep = Object.create(null);
    var demo = [];
    state.entities.forEach(function (e) {
      var def = defs[key(e.name)];
      if (def) {
        demo.push(e);
        var seeded = global.EntitiesModel.createEntity(state.schema, { name: def.name, types: [def.type], data: def.data });
        var wanted = (def.relations || []).map(function (r) { return r[0] + '>' + key(r[1]); }).sort();
        if ((e.history || []).length <= 1 && stable(e.types) === stable(seeded.types) && stable(e.data) === stable(seeded.data) &&
          stable(relationKeys(e, names)) === stable(wanted)) return;
      }
      keep[e.id] = true;
    });
    // What a kept entity points to stays too.
    var queue = state.entities.filter(function (e) { return keep[e.id]; });
    while (queue.length) {
      (queue.pop().relations || []).forEach(function (r) {
        var target = state.entities.filter(function (e) { return e.id === r.to; })[0];
        if (target && !keep[target.id]) { keep[target.id] = true; queue.push(target); }
      });
    }
    return {
      state: state,
      remove: demo.filter(function (e) { return !keep[e.id]; }),
      kept: demo.filter(function (e) { return keep[e.id]; }),
    };
  }

  async function planDocs(t, data) {
    var defs = byName(data.DOCS);
    var out = { remove: [], kept: [] };
    (await global.DocsTrello.listDocs(t)).forEach(function (doc) {
      var def = defs[key(doc.title)];
      if (def) (text(doc.body) === text(def.body) ? out.remove : out.kept).push(doc);
    });
    return out;
  }

  /** @returns {Promise<object>} what would be removed and kept; nothing is written */
  async function plan(t) {
    var data = global.DemoBlueberryData;
    var board = await t.board('id');
    var boardId = String((board && board.id) || board);
    var cards = await planCards(t, data, boardId);
    var entities = await planEntities(t, data);
    var docs = await planDocs(t, data);
    var goingCards = Object.create(null);
    cards.remove.forEach(function (c) { goingCards[c.id] = true; });
    var goingEntities = Object.create(null);
    entities.remove.forEach(function (e) { goingEntities[e.id] = true; });
    var left = cards.open.filter(function (c) { return !goingCards[c.id]; });
    var alone = await orphans(t, data, left, entities.state.entities.filter(function (e) { return !goingEntities[e.id]; }));
    var lists = await emptyDemoLists(t, boardId, left);
    return {
      boardId: boardId,
      // Still there after the cards were deleted or archived by hand.
      leftovers: alone.people.count + alone.places.count + lists.length,
      cards: cards,
      entities: entities,
      docs: docs,
      removed: cards.remove.length + entities.remove.length + docs.remove.length,
      kept: cards.kept.concat(entities.kept, docs.kept).map(function (x) { return x.name || x.title; }),
    };
  }

  /** Projects and the objective go once nothing but demo leftovers hangs on them. */
  async function removeGoals(t, data, gone) {
    var goals = await global.MindmapGoalsTrello.load(t);
    var projects = Object.keys(data.PROJECTS).map(function (k) { return key(data.PROJECTS[k]); });
    var links = goals.links.filter(function (l) { return !gone[l.from] && !gone[l.to]; });
    var dead = Object.create(null);
    function lonely(node, allowed) {
      return links.every(function (l) {
        if (l.from !== node.id && l.to !== node.id) return true;
        return allowed(l.from === node.id ? l.to : l.from);
      });
    }
    var objective = goals.nodes.filter(function (n) { return n.level === 'objective' && key(n.name) === key(data.OBJECTIVE); })[0];
    goals.nodes.forEach(function (n) {
      if (n.level !== 'project' || projects.indexOf(key(n.name)) < 0) return;
      if (lonely(n, function (other) { return !!objective && other === objective.id; })) dead[n.id] = true;
    });
    if (objective && lonely(objective, function (other) { return dead[other]; })) dead[objective.id] = true;
    var nodes = goals.nodes.filter(function (n) { return !dead[n.id]; });
    if (nodes.length === goals.nodes.length && links.length === goals.links.length) return;
    await global.MindmapGoalsTrello.save(t, {
      nodes: nodes,
      links: links.filter(function (l) { return !dead[l.from] && !dead[l.to]; }),
    });
  }

  /** Demo places and people that no remaining card or entity refers to, and the catalogs without them. */
  async function orphans(t, data, cards, entities) {
    var PT = global.PriorityTrello;
    var used = Object.create(null);
    for (var i = 0; i < cards.length; i++) {
      var inputs = (await PT.getCardInputsById(t, cards[i].id)) || {};
      (inputs.customAssignees || []).forEach(function (p) { used[key(p.name)] = true; });
      Object.keys(inputs.places || {}).forEach(function (k) {
        var place = inputs.places[k];
        if (place && place.name) used[key(place.name)] = true;
      });
    }
    entities.forEach(function (e) { used[key(e.name)] = true; });

    // The catalogs keep names only, so the name is all there is to compare.
    function split(list, demoNames) {
      var demo = demoNames.map(key);
      var next = list.filter(function (p) { return demo.indexOf(key(p.name)) < 0 || used[key(p.name)]; });
      return { next: next, count: list.length - next.length };
    }
    var stored = await t.get('board', 'shared', 'customAssigneeCatalog');
    return {
      places: split((await PT.getPlaceCatalog(t)) || [], data.PLACES.map(function (p) { return p.name; })),
      people: split(Array.isArray(stored) ? stored : [], data.PEOPLE),
    };
  }

  /** Lists the demo itself created (ids noted by the seeder) that no open card is left in. */
  async function emptyDemoLists(t, boardId, cards) {
    var made = (await t.get('board', 'shared', 'demoLists')) || [];
    if (!made.length) return [];
    var busy = Object.create(null);
    cards.forEach(function (c) { busy[c.idList] = true; });
    var lists = await rest(t, '/boards/' + boardId + '/lists', 'GET');
    return lists.filter(function (l) { return made.indexOf(l.id) >= 0 && !busy[l.id]; });
  }

  async function removeLabels(t, data, boardId, cards) {
    var demo = byName(data.LABELS.concat([data.TEST_LABEL]));
    var used = Object.create(null);
    cards.forEach(function (c) { (c.idLabels || []).forEach(function (id) { used[id] = true; }); });
    var labels = await rest(t, '/boards/' + boardId + '/labels', 'GET');
    for (var i = 0; i < labels.length; i++) {
      var def = demo[key(labels[i].name)];
      if (def && def.color === labels[i].color && !used[labels[i].id]) await rest(t, '/labels/' + labels[i].id, 'DELETE');
    }
  }

  /** Removes what `found` (from plan) listed. Cards are archived; entities and documents are deleted. */
  async function apply(t, found, onProgress) {
    var data = global.DemoBlueberryData;
    var progress = onProgress || function () {};
    var gone = Object.create(null);
    var total = found.cards.remove.length;
    for (var i = 0; i < total; i++) {
      progress('Cartes', i + 1, total);
      await rest(t, '/cards/' + found.cards.remove[i].id + '?closed=true', 'PUT');
      gone[found.cards.remove[i].id] = true;
    }
    var left = found.cards.open.filter(function (c) { return !gone[c.id]; });

    // Kept items are no longer test data: take the mark off.
    var labels = await rest(t, '/boards/' + found.boardId + '/labels', 'GET');
    var mark = byName(labels)[key(data.TEST_LABEL.name)];
    if (mark) {
      for (var j = 0; j < found.cards.kept.length; j++) {
        var card = found.cards.kept[j];
        if ((card.idLabels || []).indexOf(mark.id) < 0) continue;
        await rest(t, '/cards/' + card.id + '/idLabels/' + mark.id, 'DELETE');
        card.idLabels = card.idLabels.filter(function (id) { return id !== mark.id; });
      }
    }

    progress('Entités');
    var removed = Object.create(null);
    found.entities.remove.forEach(function (e) { removed[e.id] = true; });
    var state = found.entities.state;
    var entities = state.entities.filter(function (e) { return !removed[e.id]; });
    var schema = JSON.parse(JSON.stringify(state.schema));
    var usedTypes = Object.create(null);
    entities.forEach(function (e) { (e.types || []).forEach(function (id) { usedTypes[id] = true; }); });
    var demoTypes = data.SCHEMA.types.map(function (x) { return x.id; });
    schema.types = schema.types.filter(function (x) { return demoTypes.indexOf(x.id) < 0 || usedTypes[x.id]; });
    var usedParts = Object.create(null);
    schema.types.forEach(function (x) { (x.components || []).forEach(function (id) { usedParts[id] = true; }); });
    entities.forEach(function (e) { Object.keys(e.data || {}).forEach(function (id) { usedParts[id] = true; }); });
    var demoParts = data.SCHEMA.components.map(function (x) { return x.id; });
    schema.components = schema.components.filter(function (x) { return demoParts.indexOf(x.id) < 0 || usedParts[x.id]; });
    await global.EntitiesTrello.commit(t, state, schema, entities);

    progress('Documents');
    for (var k = 0; k < found.docs.remove.length; k++) await global.DocsTrello.deleteDoc(t, found.docs.remove[k].id);

    progress('Objectifs');
    await removeGoals(t, data, gone);
    progress('Lieux et personnes');
    var alone = await orphans(t, data, left, entities);
    if (alone.places.count) await global.PriorityTrello.savePlaceCatalog(t, alone.places.next);
    if (alone.people.count) await global.PriorityTrello.saveCustomAssigneeCatalog(t, alone.people.next);
    progress('Listes');
    var lists = await emptyDemoLists(t, found.boardId, left);
    for (var l = 0; l < lists.length; l++) await rest(t, '/lists/' + lists[l].id + '?closed=true', 'PUT');
    await removeLabels(t, data, found.boardId, left);
    return {
      cards: total,
      entities: found.entities.remove.length,
      docs: found.docs.remove.length,
      people: alone.people.count,
      places: alone.places.count,
      lists: lists.length,
      kept: found.kept,
    };
  }

  global.DemoRemove = { plan: plan, apply: apply };
})(typeof window !== 'undefined' ? window : this);
