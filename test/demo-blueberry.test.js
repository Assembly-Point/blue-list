'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { loadComponent } = require('./helpers/load');

[
  'priority/priority-matrix.js', 'priority/priority-ui.js', 'priority/priority-trello.js',
  'completion/completion-trello.js', 'mindmap/mindmap-model.js', 'mindmap/mindmap-goals-trello.js', 'shared/work-os.js', 'gantt/gantt-model.js', 'gantt/gantt-trello.js',
  'sheets/sheets-trello.js', 'people/people.js', 'places/places.js', 'docs/docs-model.js', 'docs/docs-trello.js',
  'entities/entities-model.js', 'entities/entities-trello.js', 'shared/demo-blueberry-data.js', 'shared/demo-blueberry.js', 'shared/demo-remove.js',
].forEach(loadComponent);

/** The open app's own board behind the same REST calls, plus the Power-Up storage in memory. */
async function world() {
  const native = await import(pathToFileURL(path.join(__dirname, '..', 'workers/trello-sheet-sync/src/work/native.js')).href);
  const board = new native.NativeBoard(native.starterState({ sub: '1', email: 'a@b.c', name: 'Test' }));
  global.SheetsTrello.trelloRest = async (t, url, method, body) => {
    const [pathname, search] = url.split('?');
    const res = board.rest(method || 'GET', pathname, Object.assign(Object.fromEntries(new URLSearchParams(search)), body));
    return res.status < 300 ? { ok: true, data: res.body } : { ok: false, reason: 'http-' + res.status };
  };
  const store = new Map();
  const at = (scope, vis, k) => [scope === 'card' ? 'card' : scope, vis, k].join('|');
  const t = {
    get: async (scope, vis, k, dflt) => (store.has(at(scope, vis, k)) ? JSON.parse(store.get(at(scope, vis, k))) : dflt),
    set: async (scope, vis, k, v) => { store.set(at(scope, vis, k), JSON.stringify(v)); },
    remove: async (scope, vis, k) => { store.delete(at(scope, vis, k)); },
    board: async () => ({ id: board.state.board.id }),
    lists: async () => board.state.lists,
    cards: async () => board.state.cards.filter((c) => !c.closed),
    card: async () => ({}),
    getContext: () => ({ board: board.state.board.id }),
    getRestApi: () => ({ isAuthorized: async () => true, getToken: async () => 'x' }),
  };
  return { board, t, store };
}

test('the demo farm fills the board, and a second run adds nothing', async () => {
  const data = global.DemoBlueberryData;
  const { board, t, store } = await world();

  const made = await global.DemoBlueberry.create(t);
  assert.deepEqual(made, { cards: data.CARDS.length, entities: data.ENTITIES.length, docs: data.DOCS.length });

  const open = board.state.cards.filter((c) => !c.closed);
  const irrigation = open.find((c) => c.name.startsWith('Installer'));
  assert.equal(board.state.lists.find((l) => l.id === irrigation.idList).name, 'À faire');
  const inputs = JSON.parse(store.get(irrigation.id + '|shared|cardPriority'));
  assert.equal(inputs.impact, 9);
  assert.equal(inputs.customAssignees[0].name, 'Félix Côté');
  assert.equal(inputs.places.at.name, 'Champ Nord');
  const goals = await global.MindmapGoalsTrello.load(t);
  assert.equal(global.WorkOS.places(goals)[irrigation.id].project, data.PROJECTS.plantation);
  assert.equal(global.WorkOS.places(goals)[irrigation.id].objective, data.OBJECTIVE);

  const graph = global.MindmapModel.buildGraph([{ id: irrigation.id, name: irrigation.name }], { goals, show: {} });
  assert.ok(graph.edges.some((e) => e.kind === 'serves' && e.from === 't:' + irrigation.id), 'Mindmap shows the task under its project');

  const entities = await global.EntitiesTrello.load(t, { force: true });
  const grocer = entities.entities.find((e) => e.name === 'Épicerie du village');
  assert.equal(grocer.relations.length, 1);
  assert.equal((await global.DocsTrello.listDocs(t)).length, data.DOCS.length);

  const count = board.state.cards.length;
  assert.deepEqual(await global.DemoBlueberry.create(t), { cards: 0, entities: 0, docs: 0 });
  assert.equal(board.state.cards.length, count);
});

test('removing the test data keeps what was changed since', async () => {
  const data = global.DemoBlueberryData;
  const { board, t } = await world();
  await global.DemoBlueberry.create(t);
  const edited = board.state.cards.find((c) => c.name.startsWith('Installer'));
  edited.desc = 'Mon plan à moi';

  const found = await global.DemoRemove.plan(t);
  assert.deepEqual(found.kept, [edited.name]);
  const out = await global.DemoRemove.apply(t, found);
  assert.deepEqual([out.cards, out.entities, out.docs], [data.CARDS.length - 1, data.ENTITIES.length, data.DOCS.length]);

  assert.deepEqual(board.state.cards.filter((c) => !c.closed).map((c) => c.name), ['Bienvenue dans Blue List', edited.name]);
  assert.equal(board.state.labels.find((l) => l.name === data.TEST_LABEL.name), undefined);
  const goals = await global.MindmapGoalsTrello.load(t);
  assert.deepEqual(goals.nodes.map((n) => n.name).sort(), [data.OBJECTIVE, data.PROJECTS.plantation].sort());
  assert.deepEqual((await global.PriorityTrello.getPlaceCatalog(t)).map((p) => p.name), ['Champ Nord']);
  assert.equal((await global.EntitiesTrello.load(t, { force: true })).entities.length, 0);
  assert.equal((await global.DocsTrello.listDocs(t)).length, 0);
});

test('people, places and the list made by the demo go even after its cards were removed by hand', async () => {
  const { board, t } = await world();
  await global.DemoBlueberry.create(t);
  await global.DemoRemove.apply(t, await global.DemoRemove.plan(t));
  assert.equal(board.state.lists.find((l) => l.name === 'Bloqué').closed, true);

  await global.DemoBlueberry.create(t);
  board.state.cards.forEach((c) => { if (c.name !== 'Bienvenue dans Blue List') c.closed = true; });
  (await global.DocsTrello.listDocs(t)).forEach((d) => { d.body += ' '; });
  const found = await global.DemoRemove.plan(t);
  assert.equal(found.cards.remove.length, 0);
  assert.ok(found.leftovers > 0);
  await global.DemoRemove.apply(t, found);
  assert.deepEqual(await t.get('board', 'shared', 'customAssigneeCatalog'), []);
  assert.equal((await global.DemoRemove.plan(t)).leftovers, 0);
});
