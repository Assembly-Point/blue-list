const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const UI = require('../components/console/console-ui.js').ConsoleUI;

describe('console table', () => {
  const lines = [
    { t: 1000, l: 'warn', p: 'kanban', m: 'b' },
    { t: 2000, l: 'error', p: 'docs', m: 'a' },
    { t: 3000, l: 'warn', p: 'kanban', m: 'b' },
  ];

  it('folds repeats that are not back to back', () => {
    const rows = UI.groupLines(lines);
    assert.deepEqual(rows.map((r) => [r.m, r.n, r.t]), [['b', 2, 3000], ['a', 1, 2000]]);
  });

  it('sorts by any column, both ways', () => {
    const rows = UI.groupLines(lines);
    assert.deepEqual(UI.sortLines(rows, 'level', 'desc').map((r) => r.m), ['a', 'b']);
    assert.deepEqual(UI.sortLines(rows, 'count', 'asc').map((r) => r.m), ['a', 'b']);
    assert.deepEqual(UI.sortLines(rows, 'time', 'desc').map((r) => r.m), ['b', 'a']);
  });

  it('gives times relative to now', () => {
    assert.equal(UI.ago(0, 2000), 'à l’instant');
    assert.equal(UI.ago(0, 5 * 60000), 'il y a 5 min');
    assert.equal(UI.ago(0, 3 * 86400000), 'il y a 3 j');
  });
});
