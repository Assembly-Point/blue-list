/*
 * Role: writes the demo environment (DemoBlueberryData) into the current board through the same
 * helpers the views use, so it behaves like data typed by hand. Everything is matched by name first:
 * running it again only adds what is missing and never overwrites or deletes.
 */
(function (global) {
  'use strict';

  function fail(reason) {
    var err = new Error(reason);
    err.reason = reason;
    return err;
  }

  function key(name) {
    return String(name || '').trim().toLocaleLowerCase('fr-CA');
  }

  function byName(list, name) {
    return (list || []).filter(function (x) {
      return x && key(x.name || x.title) === key(name);
    })[0];
  }

  function isoDay(offset, now) {
    var d = new Date(now || Date.now());
    d.setDate(d.getDate() + offset);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  async function rest(t, path, method, body) {
    var res = await global.SheetsTrello.trelloRest(t, path, method, body);
    if (!res || !res.ok) throw fail((res && res.reason) || 'rest');
    return res.data;
  }

  function query(obj) {
    return Object.keys(obj)
      .map(function (k) { return k + '=' + encodeURIComponent(obj[k]); })
      .join('&');
  }

  async function ensureNamed(t, have, wanted, create) {
    var out = {};
    for (var i = 0; i < wanted.length; i++) {
      var name = wanted[i].name || wanted[i];
      out[name] = byName(have, name) || (await create(wanted[i]));
    }
    return out;
  }

  async function seedPlaces(t, data) {
    var PT = global.PriorityTrello;
    var list = (await PT.getPlaceCatalog(t)) || [];
    data.PLACES.forEach(function (p) {
      if (!byName(list, p.name)) list.push({ name: p.name, kind: p.kind, notes: p.notes });
    });
    var saved = await PT.savePlaceCatalog(t, list);
    var refs = {};
    data.PLACES.forEach(function (p) {
      var hit = byName(saved, p.name);
      if (hit) refs[p.key] = { id: hit.id, name: hit.name };
    });
    return refs;
  }

  async function seedPeople(t, data) {
    var PT = global.PriorityTrello;
    var stored = await t.get('board', 'shared', 'customAssigneeCatalog');
    var list = Array.isArray(stored) ? stored.slice() : PT.getCachedCustomAssigneeCatalog();
    data.PEOPLE.forEach(function (name) {
      if (!byName(list, name)) list.push({ name: name });
    });
    var saved = await PT.saveCustomAssigneeCatalog(t, list);
    var refs = {};
    data.PEOPLE.forEach(function (name) {
      var hit = byName(saved, name);
      if (hit) refs[name] = { id: hit.id, name: hit.name };
    });
    return refs;
  }

  /** The goal map behind the Mindmap and the "Projet" column: one objective served by the three projects. */
  async function seedGoals(t, data) {
    var goals = await global.MindmapGoalsTrello.load(t);
    var named = function (level, name) {
      return byName(goals.nodes.filter(function (n) { return n.level === level; }), name);
    };
    var objective = named('objective', data.OBJECTIVE);
    var outcome = { id: objective ? objective.id : global.MindmapGoalsTrello.newId(), name: data.OBJECTIVE };
    var ids = {};
    Object.keys(data.PROJECTS).forEach(function (k) {
      var node = named('project', data.PROJECTS[k]);
      if (!node) {
        node = { id: global.MindmapGoalsTrello.newId(), level: 'project', name: data.PROJECTS[k] };
        goals = { nodes: goals.nodes.concat([node]), links: goals.links };
        goals = global.WorkOS.withProjectOutcome(goals, node.id, outcome);
      }
      ids[k] = node.id;
    });
    return { goals: goals, ids: ids };
  }

  function cardInputs(card, people, places, now) {
    var inputs = { impact: card.impact, ease: card.ease, priorityEnabled: true };
    if (card.due != null) inputs.dueDate = isoDay(card.due, now);
    if (card.start != null) inputs.startDate = isoDay(card.start, now);
    if (card.blocked) inputs.enAttente = true;
    if (card.who && people[card.who]) inputs.customAssignees = [people[card.who]];
    if (card.place && places[card.place]) inputs.places = { at: places[card.place] };
    return inputs;
  }

  /** Cards that already exist (same name) are left exactly as they are. */
  async function seedCards(t, data, ctx) {
    var PT = global.PriorityTrello;
    var CT = global.CompletionTrello;
    var existing = await rest(t, '/boards/' + ctx.boardId + '/cards?fields=name', 'GET');
    var added = 0;
    for (var i = 0; i < data.CARDS.length; i++) {
      var card = data.CARDS[i];
      if (byName(existing, card.name)) continue;
      ctx.progress('Cartes', i + 1, data.CARDS.length);
      var created = await rest(t, '/cards?' + query({ idList: ctx.lists[card.list].id, name: card.name, pos: 'bottom' }), 'POST');
      var patch = {};
      if (card.desc) patch.desc = card.desc;
      patch.idLabels = (card.label ? [ctx.labels[card.label].id] : []).concat(ctx.labels[data.TEST_LABEL.name].id).join(',');
      if (card.start != null) patch.start = isoDay(card.start, ctx.now) + 'T12:00:00.000Z';
      if (card.due != null) patch.due = isoDay(card.due, ctx.now) + 'T21:00:00.000Z';
      if (card.done) patch.dueComplete = true;
      if (Object.keys(patch).length) await rest(t, '/cards/' + created.id + '?' + query(patch), 'PUT');
      await PT.saveCardInputsById(t, created.id, cardInputs(card, ctx.people, ctx.places, ctx.now), {
        syncDue: false,
        autoSort: false,
        skipStatutAutoMove: true,
      });
      if (card.sub && CT) {
        await CT.saveCardCompletionById(t, created.id, {
          items: card.sub.map(function (s, n) { return { id: 'demo' + i + '_' + n, text: s[0], progress: s[1] }; }),
        });
      }
      if (card.project) ctx.map.goals = global.WorkOS.withTaskProject(ctx.map.goals, created.id, ctx.map.ids[card.project]);
      added++;
    }
    return added;
  }

  async function seedEntities(t, data, progress) {
    var ET = global.EntitiesTrello;
    var EM = global.EntitiesModel;
    var state = await ET.load(t, { force: true });
    var schema = JSON.parse(JSON.stringify(state.schema));
    ['components', 'types'].forEach(function (part) {
      data.SCHEMA[part].forEach(function (def) {
        if (!schema[part].some(function (x) { return x.id === def.id; })) schema[part].push(def);
      });
    });
    schema = EM.normalizeSchema(schema);
    var next = state.entities.slice();
    var fresh = [];
    data.ENTITIES.forEach(function (def) {
      if (byName(next, def.name)) return;
      var entity = EM.createEntity(schema, { name: def.name, types: [def.type], data: def.data });
      next.push(entity);
      fresh.push({ entity: entity, def: def });
    });
    fresh.forEach(function (f) {
      (f.def.relations || []).forEach(function (r) {
        var target = byName(next, r[1]);
        if (target) f.entity.relations.push({ type: r[0], to: target.id });
      });
    });
    if (fresh.length) progress('Entités', fresh.length, fresh.length);
    await ET.commit(t, state, schema, next);
    return fresh.length;
  }

  async function seedDocs(t, data, progress) {
    var DT = global.DocsTrello;
    var docs = await DT.listDocs(t);
    var added = 0;
    for (var i = 0; i < data.DOCS.length; i++) {
      var doc = data.DOCS[i];
      if (byName(docs, doc.title)) continue;
      progress('Documents', i + 1, data.DOCS.length);
      await DT.createDoc(t, doc.title, doc.body, { props: { tags: doc.tags + '|test' } });
      added++;
    }
    return added;
  }

  /**
   * @param {object} t Trello (or work-sdk) client, already authorized for REST
   * @param {(step:string, n?:number, total?:number)=>void} [onProgress]
   * @returns {Promise<{cards:number, entities:number, docs:number}>} what was added
   */
  async function create(t, onProgress, now) {
    var data = global.DemoBlueberryData;
    var progress = onProgress || function () {};
    var api = await t.getRestApi();
    if (!(await api.isAuthorized())) throw fail('not-authorized');
    var board = await t.board('id');
    var boardId = String((board && board.id) || board);

    progress('Listes');
    var made = (await t.get('board', 'shared', 'demoLists')) || [];
    var lists = await ensureNamed(t, await rest(t, '/boards/' + boardId + '/lists', 'GET'), data.LISTS, async function (name) {
      var list = await rest(t, '/lists?' + query({ name: name, idBoard: boardId, pos: 'bottom' }), 'POST');
      made = made.concat([list.id]);
      // Noted right away, so an interrupted run can still be undone.
      await t.set('board', 'shared', 'demoLists', made);
      return list;
    });
    var labels = await ensureNamed(t, await rest(t, '/boards/' + boardId + '/labels', 'GET'), data.LABELS.concat([data.TEST_LABEL]), function (l) {
      return rest(t, '/labels?' + query({ name: l.name, color: l.color, idBoard: boardId }), 'POST');
    });
    progress('Lieux et personnes');
    var places = await seedPlaces(t, data);
    var people = await seedPeople(t, data);
    progress('Objectifs');
    var map = await seedGoals(t, data);
    var ctx = { boardId: boardId, lists: lists, labels: labels, places: places, people: people, map: map, progress: progress, now: now };
    var cards = await seedCards(t, data, ctx);
    await global.MindmapGoalsTrello.save(t, map.goals);
    progress('Entités');
    var entities = await seedEntities(t, data, progress);
    progress('Documents');
    var docs = await seedDocs(t, data, progress);
    return { cards: cards, entities: entities, docs: docs };
  }

  global.DemoBlueberry = { create: create, isoDay: isoDay, cardInputs: cardInputs };
})(typeof window !== 'undefined' ? window : this);
