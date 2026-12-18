'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { loadComponent } = require('./helpers/load');

loadComponent('shared/focus-bar-model.js');
const M = global.FocusBarModel;

const card = (items, extra) => Object.assign({ items }, extra || {});

test('progress follows the subtasks, weighted by their estimates', () => {
  assert.strictEqual(M.percentOf(card([{ id: 'a', progress: 100 }, { id: 'b', progress: 0 }])), 50);
  assert.strictEqual(M.percentOf(card([{ id: 'a', progress: 100, estimatedMinutes: 90 }, { id: 'b', progress: 0, estimatedMinutes: 30 }])), 75);
  assert.strictEqual(M.percentOf({ items: [], progress: 80 }), 80);
  assert.deepStrictEqual(M.counts(card([{ id: 'a', done: true }, { id: 'b', progress: 20 }])), { done: 1, total: 2 });
});

test('harder, longer, wider and more urgent work is worth more', () => {
  const plain = M.taskPoints({ items: [], estimatedMinutes: 60 }, {});
  assert.ok(M.taskPoints({ items: [], estimatedMinutes: 480 }, {}) > plain, 'longer');
  assert.ok(M.taskPoints({ items: [], estimatedMinutes: 60 }, { ease: 1 }) > plain, 'harder');
  assert.ok(M.taskPoints({ items: [], estimatedMinutes: 60 }, { impact: 10 }) > plain, 'wider reach');
  assert.ok(M.taskPoints({ items: [], estimatedMinutes: 60 }, { empressement: 'au-plus-vite' }) > plain, 'more urgent');
  assert.ok(M.taskPoints({ items: [], estimatedMinutes: 60 }, {}) > M.itemPoints({ id: 'a' }, card([{ id: 'a' }]), {}), 'a whole task beats one step');
});

test('a step done gives its points once, and undoing it takes them back', () => {
  const prev = card([{ id: 'a', progress: 0 }, { id: 'b', progress: 0 }]);
  const next = card([{ id: 'a', progress: 100 }, { id: 'b', progress: 0 }]);
  const first = M.diff('c1', prev, next, {}, { entries: {} }, 'Lancement');
  assert.deepStrictEqual(first.gains.map((g) => [g.key, g.kind]), [['c1:a', 'item']]);
  let ledger = M.apply({ entries: {} }, first, 1);
  assert.strictEqual(M.total(ledger), first.gains[0].points);

  assert.deepStrictEqual(M.diff('c1', prev, next, {}, ledger).gains, [], 'never twice');

  const undo = M.diff('c1', next, prev, {}, ledger);
  assert.deepStrictEqual(undo.revokes, ['c1:a']);
  ledger = M.apply(ledger, undo, 2);
  assert.strictEqual(M.total(ledger), 0);
});

test('finishing the last step also defeats the task, with its own bonus', () => {
  const prev = card([{ id: 'a', progress: 100 }, { id: 'b', progress: 0 }]);
  const next = card([{ id: 'a', progress: 100 }, { id: 'b', progress: 100 }]);
  const change = M.diff('c1', prev, next, { impact: 8 }, { entries: {} }, 'Lancement');
  assert.deepStrictEqual(change.gains.map((g) => g.kind), ['item', 'task']);
  assert.strictEqual(change.gains[1].label, 'Lancement');
});

test('work already done before is not rewarded, and an unknown past gives nothing', () => {
  const done = card([{ id: 'a', progress: 100 }]);
  assert.deepStrictEqual(M.diff('c1', done, done, {}, { entries: {} }).gains, []);
  assert.deepStrictEqual(M.diff('c1', null, done, {}, { entries: {} }).gains, []);
});

test('a linked subtask is scored as its own card, never inside the parent', () => {
  const prev = card([{ id: 'l', linkedCardId: 'c9', progress: 0 }]);
  const next = card([{ id: 'l', linkedCardId: 'c9', progress: 100 }]);
  assert.deepStrictEqual(M.diff('c1', prev, next, {}, { entries: {} }).gains.map((g) => g.kind), ['task']);
});

test('the parent of a linked card is found and reads the child progress', () => {
  const cards = { p: card([{ id: 'x', linkedCardId: 'c', progress: 0 }, { id: 'y', progress: 100 }]) };
  assert.strictEqual(M.parentOf('c', cards), 'p');
  assert.strictEqual(M.parentOf('zzz', cards), '');
  assert.strictEqual(M.percentOf(M.withLinkedProgress(cards.p, 'c', 100)), 100);
  assert.strictEqual(M.percentOf(cards.p), 50, 'the original is unchanged');
});

test('recent gains come newest first', () => {
  const ledger = { entries: { a: { p: 3, at: 1 }, b: { p: 5, at: 3 }, c: { p: 1, at: 2 } } };
  assert.deepStrictEqual(M.recent(ledger).map((g) => g.key), ['b', 'c', 'a']);
  assert.strictEqual(M.total(ledger), 9);
});

test('finishing a card that had no saved progress still earns at least 1 point', () => {
  const g = M.diff('c2', { items: [] }, { items: [], progress: 100 }, {}, { entries: {} }).gains;
  assert.strictEqual(g.length, 1);
  assert.ok(g[0].points >= 1);
});
