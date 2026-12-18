'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

describe('AutoHistory.describe', () => {
  let d;
  before(() => {
    loadComponent('shared/auto-history.js');
    d = global.AutoHistory.describe;
  });

  it('a created card reads as created', () => {
    const e = d({ type: 'created', id: 'c1', name: 'Appeler', before: {}, after: {} });
    assert.equal(e.type, 'create');
    assert.equal(e.verb, 'créée');
    assert.equal(e.title, 'Appeler');
  });

  it('an entity is created, never archived, and its closed flip is not an entry', () => {
    const made = d({ type: 'created', id: 'c2', name: '🧩 Alice', before: {}, after: {} });
    assert.equal(made.type, 'create');
    assert.equal(made.title, 'Alice');
    assert.equal(made.noUndo, true);
    assert.equal(d({ type: 'card', id: 'c2', name: '🧩 Alice', before: { closed: false }, after: { closed: true } }), null);
  });

  it('an entity edit is an edit without the marker', () => {
    const e = d({ type: 'card', id: 'c2', name: '🧩 Alice', before: { desc: 'a' }, after: { desc: 'b' } });
    assert.equal(e.type, 'edit');
    assert.equal(e.title, 'Alice');
    assert.equal(e.verb, 'modifiée');
  });

  it('a real card archive, unarchive, move, rename and edit', () => {
    assert.deepEqual([d({ type: 'card', name: 'X', before: { closed: false }, after: { closed: true } })].map((e) => [e.type, e.verb])[0], ['archive', 'archivée']);
    assert.deepEqual([d({ type: 'card', name: 'X', before: { closed: true }, after: { closed: false } })].map((e) => [e.type, e.verb])[0], ['edit', 'désarchivée']);
    assert.equal(d({ type: 'card', name: 'X', before: { idList: 'a' }, after: { idList: 'b' } }).type, 'move');
    const r = d({ type: 'card', name: 'Y', before: { name: 'X' }, after: { name: 'Y' } });
    assert.equal(r.verb, 'renommée');
    assert.equal(r.beforeVal, 'X');
    assert.equal(d({ type: 'card', name: 'X', before: { due: null }, after: { due: 'd' } }).type, 'edit');
  });

  it('data writes are edits named after their scope', () => {
    assert.equal(d({ type: 'data', scope: 'board', before: {}, after: {} }).title, 'Réglages du tableau');
    assert.equal(d({ type: 'data', scope: 'member', before: {}, after: {} }).title, 'Préférences');
    assert.equal(d({ type: 'data', scope: 'card', name: 'Ma carte', before: {}, after: {} }).type, 'edit');
  });
});
