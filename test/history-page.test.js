'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { sortRows } = require('../components/history/history-page.js');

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
