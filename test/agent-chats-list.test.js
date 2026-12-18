'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { limitGroups } = require('../components/agent/agent-chats-ui.js');

const groups = [
  { label: 'a', chats: [{ id: 1 }, { id: 2 }] },
  { label: 'b', chats: [{ id: 3 }, { id: 4 }] },
];

test('limitGroups cuts across day groups and counts what is left', () => {
  const out = limitGroups(groups, 3, 1);
  assert.deepEqual(out.groups.map((g) => g.chats.map((c) => c.id)), [[1, 2], [3]]);
  assert.equal(out.hidden, 1);
});

test('limitGroups never hides the open conversation', () => {
  const out = limitGroups(groups, 1, 3);
  assert.deepEqual(out.groups.map((g) => g.chats.map((c) => c.id)), [[1, 2], [3]]);
  assert.equal(out.hidden, 1);
});
