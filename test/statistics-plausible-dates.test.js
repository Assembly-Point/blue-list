'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

// Trello card id whose first 8 hex digits are the creation time (seconds).
const idAt = (ms) => Math.floor(ms / 1000).toString(16).padStart(8, '0') + '0'.repeat(16);
const DAYMS = 86400000;
const NOW = new Date(2026, 11, 16, 12).getTime();
const YEARS_2003 = new Date(2003, 0, 1).getTime(); // before Trello existed: not a creation time
const IN_THREE_YEARS = Date.now() + 3 * 365 * DAYMS; // after now: not a creation time

describe('StatisticsModel card ids', () => {
  let M;
  before(() => { loadComponent('statistics/statistics-model.js'); M = global.StatisticsModel; });

  it('rejects an id that encodes a time before Trello launched', () => {
    assert.equal(M.createdAt(idAt(YEARS_2003)), 0);
  });

  it('rejects an id that encodes a time in the future', () => {
    assert.equal(M.createdAt(idAt(IN_THREE_YEARS)), 0);
  });

  it('leaves implausible cards out of the median delay', () => {
    const done = (madeAt, endedAt) => ({ id: idAt(madeAt), done: true, doneAt: endedAt });
    const cards = [
      done(new Date(2026, 11, 1).getTime(), new Date(2026, 11, 4).getTime()), // 3 days
      done(YEARS_2003, new Date(2026, 11, 4).getTime()), // bogus creation time: ignored
    ];
    assert.equal(M.medianCycleDays(cards), 3);
  });

  it('gives no median when every creation time is implausible', () => {
    const cards = [{ id: idAt(YEARS_2003), done: true, doneAt: NOW }];
    assert.equal(M.medianCycleDays(cards), null);
  });
});

describe('StatisticsInsights ages', () => {
  let I;
  before(() => {
    loadComponent('statistics/statistics-model.js');
    loadComponent('statistics/statistics-insights.js');
    I = global.StatisticsInsights;
  });

  it('never shows a negative median age, a future id is not an age', () => {
    const r = I.compute([{ id: idAt(IN_THREE_YEARS), done: false, doneAt: 0 }], NOW);
    assert.equal(r.medianAge, null);
    assert.equal(r.oldest.length, 0);
  });
});

describe('cards without a creation date', () => {
  it('counts them so the page can say its created figures leave them out', () => {
    loadComponent('statistics/statistics-model.js');
    loadComponent('statistics/statistics-insights.js');
    const now = Date.now();
    const real = Math.floor((now - 3 * 86400000) / 1000).toString(16).padStart(8, '0') + '0'.repeat(16);
    const cards = [{ id: real, done: false }, { id: 'card101', done: true, doneAt: now }, { id: 'ffffffff' + '0'.repeat(16), done: false }];
    assert.equal(global.StatisticsModel.build(cards, '12w', now).unknownCreated, 2);
    assert.equal(global.StatisticsInsights.compute(cards, now).unknownCreated, 2);
  });
});
