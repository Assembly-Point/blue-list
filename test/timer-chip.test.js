'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

loadComponent('shared/notify-client.js');
loadComponent('shared/timers.js');
loadComponent('shared/timer-chip.js');
loadComponent('table/table-model.js');
const T = global.Timers;
const C = global.TimerChip;

const NOW = Date.parse('2026-12-18T12:00:00Z');
const running = { id: 'c1:1', cardId: 'c1', endsAt: new Date(NOW + 725000).toISOString(), durationMs: 900000 };

test('no timer reads as idle with the Minuteur hint', () => {
  assert.deepEqual(C.label(null, NOW), { state: 'idle', text: 'Minuteur' });
});

test('a running timer shows the clock, a paused one keeps its remainder', () => {
  assert.deepEqual(C.label(running, NOW), { state: 'running', text: '12:05' });
  const paused = T.pauseRecord(running, NOW);
  assert.deepEqual(C.label(paused, NOW + 600000), { state: 'paused', text: '12:05' });
});

test('an ended timer reads Terminé', () => {
  assert.deepEqual(C.label(running, NOW + 800000), { state: 'finished', text: 'Terminé' });
});

test('the Table has an opt-in Minuteur column that sorts by time left', async () => {
  const TM = global.TableModel;
  assert.equal(TM.COLUMNS.timer.header, 'Minuteur');
  assert.ok(!TM.DEFAULT_COLUMNS.includes('timer'));
  assert.deepEqual(TM.normalizeColumns(['name', 'timer']), ['name', 'timer']);
  const soon = { id: 'soon', cardId: 'soon', endsAt: new Date(Date.now() + 60000).toISOString() };
  const later = { id: 'later', cardId: 'later', endsAt: new Date(Date.now() + 3600000).toISOString() };
  await T.list({ get: async () => ({ later, soon }) });
  const rows = TM.sortRows([{ id: 'later' }, { id: 'soon' }], 'timer', 'asc');
  assert.deepEqual(rows.map((r) => r.id), ['soon', 'later']);
});
