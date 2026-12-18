'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../components/share/share-model.js');

const records = [
  {
    id: 'c1',
    name: 'Faire les boîtes',
    estimatedMinutes: 240,
    items: [
      { id: 's1', text: 'Livres', progress: 100, estimate: 120 },
      { id: 's2', text: 'Cuisine', progress: 40, estimate: 120 },
    ],
  },
  { id: 'c2', name: 'Réserver le camion', progress: 0, estimatedMinutes: 30, dueComplete: true },
  { id: 'c3', name: 'Changer d’adresse', progress: 50, estimatedMinutes: 60 },
  { id: 'c4', name: 'Acheter un cadeau', progress: 0 },
  { id: 'c5', name: '   ' },
];
const places = {
  c1: { project: 'Déménagement', projectId: 'p1' },
  c2: { project: 'Déménagement', projectId: 'p1' },
  c3: { project: 'Paperasse', projectId: 'p2' },
};

test('the board becomes projects → cards → sub tasks, in the map order, "Sans projet" last', () => {
  const tree = M.buildTree(records, places, [{ id: 'p2', name: 'Paperasse' }, { id: 'p1', name: 'Déménagement' }, { id: 'p9', name: 'Vide' }]);
  assert.deepEqual(tree.map((g) => g.title), ['Paperasse', 'Déménagement', 'Sans projet']);
  const move = tree[1];
  assert.deepEqual(move.children.map((c) => c.title), ['Faire les boîtes', 'Réserver le camion']);
  assert.equal(move.children[0].children.length, 2);
  assert.equal(move.children[1].done, true, 'a completed card counts as done');
  assert.deepEqual(tree[2].children.map((c) => c.id), ['c4'], 'untitled cards are left out');
});

test('progress is weighted by estimate and sums the time left', () => {
  const tree = M.buildTree(records, places, []);
  const move = tree.find((g) => g.title === 'Déménagement');
  const r = M.rollup(move);
  // boîtes 240 min at 70 %, camion 30 min done: (168 + 30) / 270
  assert.equal(Math.round(r.progress), 73);
  assert.equal(r.estimate, 270);
  assert.equal(r.remaining, 72);
  assert.equal(r.count, 3);
  assert.equal(r.doneCount, 2);
});

test('sub tasks without estimates share the card estimate', () => {
  const tree = M.buildTree([{ id: 'c', name: 'C', estimatedMinutes: 60, items: [{ id: 'a', text: 'A', progress: 100 }, { id: 'b', text: 'B' }] }], {}, []);
  assert.equal(M.rollup(tree[0]).estimate, 60);
});

test('ticking a project covers its cards; unticking one card keeps the others', () => {
  const tree = M.buildTree(records, places, []);
  let chosen = M.toggleChosen(tree, [], 'project:p1');
  assert.equal(M.tickOf(tree, chosen, 's2'), 'on');
  chosen = M.toggleChosen(tree, chosen, 'c2');
  assert.deepEqual(chosen, ['c1']);
  assert.equal(M.tickOf(tree, chosen, 'project:p1'), 'some');
  const view = M.snapshot({ title: '  Pour Sam ', note: '', chosen }, tree);
  assert.equal(view.title, 'Pour Sam');
  assert.equal(view.items.length, 1);
  assert.deepEqual(view.items[0].children.map((c) => c.id), ['c1']);
  assert.equal(view.items[0].children[0].children.length, 2);
  assert.equal(view.note, undefined);
});

test('minutes read as minutes, hours and days', () => {
  assert.equal(M.formatMinutes(45), '45 min');
  assert.equal(M.formatMinutes(150), '2 h 30');
  assert.equal(M.formatMinutes(125), '2 h 05');
  assert.equal(M.formatMinutes(60 * 50), '2 j 2 h');
});
