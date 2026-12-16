'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

// Trello card id whose first 8 hex digits are the creation time.
const idAt = (d) => Math.floor(d.getTime() / 1000).toString(16).padStart(8, '0') + '0'.repeat(16);
const NOW = new Date(2026, 11, 16, 12).getTime(); // Wednesday

describe('StatisticsModel', () => {
  let M;
  before(() => { loadComponent('statistics/statistics-model.js'); M = global.StatisticsModel; });

  it('reads the creation time from a card id', () => {
    assert.equal(M.createdAt(idAt(new Date(2026, 0, 5))), Math.floor(new Date(2026, 0, 5).getTime() / 1000) * 1000);
    assert.equal(M.createdAt('nope'), 0);
  });

  it('counts created, completed and open cards per week', () => {
    const cards = [
      { id: idAt(new Date(2026, 11, 7, 9)), done: true, doneAt: new Date(2026, 11, 9).getTime() }, // last week, done last week
      { id: idAt(new Date(2026, 11, 8, 9)), done: true, doneAt: new Date(2026, 11, 15).getTime() }, // last week, done this week
      { id: idAt(new Date(2026, 11, 15, 9)), done: false, doneAt: 0 },
    ];
    const [last, cur] = M.series(cards, 'week', 2, NOW);
    assert.deepEqual([last.created, last.completed, last.open], [2, 1, 1]);
    assert.deepEqual([cur.created, cur.completed, cur.open], [1, 1, 1]);
  });

  it('averages velocity over finished weeks and leaves the running week out', () => {
    const done = (d) => ({ id: idAt(new Date(2026, 10, 1)), done: true, doneAt: new Date(2026, 11, d).getTime() });
    const cards = [done(1), done(2), done(8), done(9), done(10), done(15)]; // 2 + 3 in finished weeks, 1 in the running one
    const v = M.velocity(cards, NOW, 4);
    assert.equal(v.total, 5);
    assert.equal(v.perWeek, 1.25);
  });

  it('gives the median delay and null when nothing is done', () => {
    assert.equal(M.medianCycleDays([{ id: idAt(new Date(2026, 11, 1)), done: false }]), null);
    const c = (made, ended) => ({ id: idAt(new Date(2026, 11, made)), done: true, doneAt: new Date(2026, 11, ended).getTime() });
    assert.equal(M.medianCycleDays([c(1, 2), c(1, 4), c(1, 11)]), 3);
  });

  it('falls back to 12 weeks for an unknown range', () => {
    assert.equal(M.build([], 'x', NOW).buckets.length, 12);
    assert.equal(M.build([], '30d', NOW).buckets.length, 30);
  });
});
