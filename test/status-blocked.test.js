'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../components/shared/linear-keys.js'), 'utf8'), { window: win, Promise });
const LK = win.LinearKeys;
const lists = [{ id: 'a', name: 'À faire' }, { id: 'b', name: 'En cours' }];

test('a blocked card reads as Bloqué, which follows the lists', () => {
  assert.strictEqual(LK.statusChoices(lists, true).at(-1).label, 'Bloqué');
  assert.strictEqual(LK.currentStatus({ listId: 'a', blocked: true }, lists), '__blocked');
  assert.strictEqual(LK.currentStatus({ listId: 'a' }, lists), 'a');
});

test('picking a list unblocks first, then moves; picking Bloqué only blocks', async () => {
  const calls = [];
  const o = (row) => ({
    row,
    lists,
    setStatus: (r, l) => calls.push('move ' + l.id),
    setBlocked: (r, on) => calls.push('blocked ' + on),
  });
  await LK.chooseStatus(o({ listId: 'a', blocked: true }), 'b');
  await LK.chooseStatus(o({ listId: 'a' }), '__blocked');
  assert.deepStrictEqual(calls, ['blocked false', 'move b', 'blocked true']);
});
