'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { sortRows, actionOf, ago } = require('../components/history/history-page.js');
const { sides } = require('../components/history/history-compare.js');

const row = (ts, title, view, detail) => ({ view, e: { ts, type: 'edit', title, detail } });

describe('Historique page sort', () => {
  const rows = [row(1, 'b', 'Gantt', 'x'), row(3, 'A', 'Kanban'), row(2, 'c', 'Gantt', 'a')];
  const order = (key, dir) => sortRows(rows, key, dir).map((r) => r.e.ts);

  it('sorts by time in both directions', () => {
    assert.deepEqual(order('time', -1), [3, 2, 1]);
    assert.deepEqual(order('time', 1), [1, 2, 3]);
  });

  it('sorts text without case, ties newest first', () => {
    assert.deepEqual(order('title', 1), [3, 1, 2]);
    assert.deepEqual(order('view', 1), [2, 1, 3]);
  });

  it('keeps empty values last either way', () => {
    assert.deepEqual(order('detail', 1), [2, 1, 3]);
    assert.deepEqual(order('detail', -1), [1, 2, 3]);
  });
});

describe('Historique page rows', () => {
  it('names the action with a verb', () => {
    assert.equal(actionOf({ type: 'move', verb: 'déplacée' }), 'Déplacé');
    assert.equal(actionOf({ type: 'edit', verb: 'renommée « x »' }), 'Renommé');
    assert.equal(actionOf({ type: 'progress' }), 'Avancé');
    assert.equal(actionOf({ type: 'field', label: 'Urgence' }), 'Modifié');
  });

  it('says how long ago', () => {
    const now = new Date(2026, 11, 17, 12, 0).getTime();
    assert.equal(ago(now - 30000, now), 'à l’instant');
    assert.equal(ago(now - 3 * 3600000, now), 'il y a 3 h');
    assert.equal(ago(new Date(2026, 11, 16, 9, 0).getTime(), now), 'hier');
    assert.equal(ago(new Date(2026, 11, 10, 9, 0).getTime(), now), 'il y a 7 j');
  });

  it('gives the comparer its before and after', () => {
    assert.deepEqual(sides({ type: 'move', before: 'Inbox', after: 'Terminé' }), ['Inbox', 'Terminé']);
    assert.deepEqual(sides({ type: 'edit', key: 'body', before: 'a', after: 'b', beforeVal: 'a\nc', afterVal: 'b\nc' }), ['a\nc', 'b\nc']);
    assert.deepEqual(sides({ type: 'create', title: 'T' }), ['', 'T']);
    assert.deepEqual(sides({ type: 'edit', change: { before: { idList: '0123456789abcdef01234567', desc: 'x' }, after: { desc: 'y' } } }), ['desc : x', 'desc : y']);
  });
});

describe('Historique page view names', () => {
  const { viewOf } = require('../components/history/history-page.js');

  it('is capitalized for every page', () => {
    assert.equal(viewOf('tp-auto-history:calendar:b'), 'Calendrier');
    assert.equal(viewOf('tp-auto-history:keep:b'), 'Notes');
    assert.equal(viewOf('tp-auto-history:nouvelle:b'), 'Nouvelle');
  });
});
