'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../components/automations/automations-model.js');

const M = globalThis.AutomationsModel || globalThis.window.AutomationsModel;

const memory = () => {
  const data = {};
  return { getItem: (k) => data[k] || null, setItem: (k, v) => { data[k] = v; }, data };
};

test('a token is never written to storage', () => {
  const storage = memory();
  const typed = { bot: '@b' };
  typed.token = 'do-not-keep';
  M.save(storage, { connections: { telegram: typed }, automations: [] });
  assert.ok(!storage.data[M.STORAGE_NAME].includes('do-not-keep'));
  assert.deepEqual(M.load(storage).connections.telegram, { bot: '@b' });
});

test('match follows source, event, filter and pause; plan fills the message', () => {
  const a = M.create(M.TEMPLATES[0]);
  a.trigger.contains = 'acheter';
  const state = { connections: {}, automations: [a] };
  const event = { provider: 'telegram', event: 'message', text: 'Achéter du lait' };
  assert.equal(M.match(state, event).length, 1);
  assert.equal(M.match(state, { ...event, provider: 'slack' }).length, 0);
  assert.equal(M.match(state, { ...event, text: 'bonjour' }).length, 0);
  assert.equal(M.plan(a, event)[0].value, 'Achéter du lait');
  a.enabled = false;
  assert.equal(M.match(state, event).length, 0);
});

test('missing lists each unconnected provider once', () => {
  const a = M.create(M.TEMPLATES[0]);
  assert.deepEqual(M.missing({ connections: {} }, a), ['telegram']);
  assert.deepEqual(M.missing({ connections: { telegram: { bot: '@b' } } }, a), []);
});

test('a broken store loads as empty', () => {
  assert.deepEqual(M.load({ getItem: () => '{' }), { connections: {}, automations: [] });
});
