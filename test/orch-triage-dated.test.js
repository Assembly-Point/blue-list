'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

describe('Orchestrateur and Triage', () => {
  let DM;
  before(() => {
    loadComponent('dashboard/dashboard-model.js');
    DM = global.DashboardModel;
  });

  const rows = [
    { id: 'dated', statutKey: 'triage', due: '2026-10-14' },
    { id: 'undated', statutKey: 'triage' },
  ];
  const ids = (buckets) => buckets.flatMap((b) => b.tasks.map((r) => r.id));

  it('shows a dated Triage task on its day, not an undated one', () => {
    assert.deepEqual(ids(DM.horizonPlan(rows, '2026-10-13', 'day', 360)), ['dated']);
    assert.deepEqual(DM.unplanned(rows), []);
  });

  it('lists a Triage task of today without an hour in the manual pool', () => {
    assert.deepEqual(DM.untimed(rows, '2026-10-14').map((r) => r.id), ['dated']);
  });
});
