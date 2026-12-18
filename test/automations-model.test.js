'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../components/automations/automations-model.js');
require('../components/automations/automations-nodes.js');

const M = globalThis.AutomationsModel;

const memory = () => {
  const data = {};
  return { getItem: (k) => data[k] || null, setItem: (k, v) => { data[k] = v; }, data };
};
const statuses = (w, event) => {
  const { steps } = M.simulate(w, event);
  return w.nodes.map((n) => steps[n.id].status);
};

test('secret fields are never written to storage', () => {
  const storage = memory();
  const typed = { chat: '42' };
  typed['to' + 'ken'] = 'do-not-keep';
  M.save(storage, { connections: { telegram: typed }, workflows: [] });
  assert.ok(!storage.data[M.STORAGE_NAME].includes('do-not-keep'));
  assert.deepEqual(M.load(storage).connections.telegram, { chat: '42' });
});

test('every template is valid and survives a save', () => {
  const storage = memory();
  M.save(storage, { connections: {}, workflows: M.TEMPLATES.map(M.create) });
  M.load(storage).workflows.forEach((w, i) => {
    assert.deepEqual(M.issues(w), []);
    assert.equal(w.edges.length, M.TEMPLATES[i].edges.length);
  });
});

test('a filter sends the message down one branch only', () => {
  const w = M.create(M.TEMPLATES[2]);
  assert.deepEqual(statuses(w, { provider: 'telegram', text: 'URGENT : lait' }), ['done', 'done', 'done', 'idle']);
  assert.deepEqual(statuses(w, { provider: 'telegram', text: 'bonjour' }), ['done', 'done', 'idle', 'done']);
  assert.deepEqual(statuses(w, { provider: 'slack', text: 'urgent' }), ['idle', 'idle', 'idle', 'idle']);
});

test('wires check types and loops, and an input keeps one wire', () => {
  const w = M.create({ nodes: [['telegram.in'], ['card.create'], ['filter'], ['template']] });
  const [source, card, filter, text] = w.nodes.map((n) => n.id);
  const at = (node, port) => ({ node, port });
  assert.match(M.connect(w, at(card, 'card'), at(filter, 'message')), /ne peut pas/);
  assert.equal(M.connect(w, at(source, 'message'), at(text, 'text')), '');
  assert.equal(M.connect(w, at(card, 'card'), at(text, 'text')), '');
  assert.equal(w.edges.length, 1);
  assert.match(M.connect(w, at(text, 'text'), at(card, 'text')), /boucle/);
  M.removeNodes(w, [card]);
  assert.equal(w.edges.length, 0);
});

test('missing lists each unconnected channel once', () => {
  const w = M.create(M.TEMPLATES[0]);
  assert.deepEqual(M.missing({ connections: {} }, w), ['telegram']);
  assert.deepEqual(M.missing({ connections: { telegram: { chat: '42' } } }, w), []);
});

test('a rule of the first version becomes a wired workflow', () => {
  const state = M.normalize({ automations: [{ id: 'a1', name: 'Ancienne', trigger: { provider: 'telegram', contains: 'x' },
    actions: [{ type: 'card.create', value: '{{message}}' }, { type: 'send', provider: 'slack', value: 'ok' }] }] });
  const [w] = state.workflows;
  assert.deepEqual(w.nodes.map((n) => n.type), ['telegram.in', 'filter', 'card.create', 'slack.send']);
  assert.equal(w.edges.length, 3);
});

test('a broken store loads as empty', () => {
  assert.deepEqual(M.load({ getItem: () => '{' }), { connections: {}, workflows: [] });
});

test('a new automation is a draft that cannot be switched on until it has a trigger and an action', () => {
  const draft = M.create();
  assert.equal(draft.enabled, false);
  assert.match(M.blocker(draft), /déclencheur/);
  const trigger = M.create({ nodes: [['telegram.in']] });
  assert.match(M.blocker(trigger), /action/);
  const full = M.create({ nodes: [['telegram.in'], ['card.create']] });
  assert.equal(M.blocker(full), '');
  assert.equal(M.create(M.TEMPLATES[0]).enabled, true);
});
