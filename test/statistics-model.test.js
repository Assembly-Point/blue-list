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

describe('StatisticsInsights', () => {
  let I;
  before(() => { loadComponent('statistics/statistics-insights.js'); I = global.StatisticsInsights; });
  const DAYMS = 86400000;
  const card = (daysAgo, extra) => Object.assign({ id: idAt(new Date(NOW - daysAgo * DAYMS)), done: false, doneAt: 0 }, extra);

  it('counts overdue, due soon, undated and stale open cards', () => {
    const r = I.compute([
      card(5, { due: NOW - DAYMS, lastActivity: NOW - 40 * DAYMS }),
      card(5, { due: NOW + 2 * DAYMS, lastActivity: NOW }),
      card(5, { lastActivity: NOW }),
      card(5, { done: true, doneAt: NOW, due: NOW - DAYMS }),
    ], NOW);
    assert.deepEqual([r.overdue, r.dueSoon, r.noDue, r.stale, r.open, r.done], [1, 1, 1, 1, 3, 1]);
    assert.equal(r.completionRate, 0.25);
  });

  it('computes streaks and trend', () => {
    const done = [0, 1, 2, 5].map((d) => card(10, { done: true, doneAt: NOW - d * DAYMS }));
    const r = I.compute(done, NOW);
    assert.equal(r.streak.current, 3);
    assert.equal(r.streak.best, 3);
    assert.equal(r.last30, 4);
  });

  it('groups by list, label and member, biggest first', () => {
    const r = I.compute([
      card(1, { listId: 'a', labels: ['x'], members: ['m'] }),
      card(1, { listId: 'a', done: true, doneAt: NOW }),
      card(1, { listId: 'b' }),
    ], NOW);
    assert.deepEqual(r.byList.map((g) => [g.key, g.open, g.done]), [['a', 1, 1], ['b', 1, 0]]);
    assert.equal(r.byLabel.find((g) => g.key === 'x').total, 1);
    assert.equal(r.byMember.find((g) => g.key === '').total, 2);
  });
});

describe('StatisticsModel.niceTicks', () => {
  const M = require('./helpers/load') && (() => { require('./helpers/load').loadComponent('statistics/statistics-model.js'); return global.StatisticsModel; })();
  it('gives whole, evenly spaced ticks', () => {
    assert.deepEqual(M.niceTicks(7, 4).ticks, [0, 2, 4, 6, 8]);
    assert.deepEqual(M.niceTicks(1, 4).ticks, [0, 1]);
    assert.deepEqual(M.niceTicks(12, 4).ticks, [0, 5, 10, 15]);
    assert.deepEqual(M.niceTicks(100, 4).ticks, [0, 50, 100]);
    for (const max of [0, 1, 2, 3, 5, 7, 9, 13, 40, 99, 250, 1001]) {
      const t = M.niceTicks(max, 4);
      assert.ok(t.top >= max && t.ticks.length <= 5 && t.ticks.every((v, i) => Number.isInteger(v) && v === i * t.step), 'max ' + max);
    }
  });
  it('averages velocity over the whole period, running week included', () => {
    const cards = [{ id: 'x', done: true, doneAt: NOW }, { id: 'y', done: true, doneAt: NOW }];
    assert.equal(M.build(cards, '12w', NOW).velocity.perWeek, 2 / 12);
    assert.equal(M.build(cards, '30d', NOW).velocity.perWeek, 2 / (30 / 7));
  });
});
