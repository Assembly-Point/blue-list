'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

describe('Orchestrateur « Plus tard » column', () => {
  let DM;
  before(() => {
    loadComponent('dashboard/dashboard-model.js');
    DM = global.DashboardModel;
  });

  const opts = [
    { id: 'bientot', label: 'Bientôt', days: 7 },
    { id: 'proche', label: 'Dans un futur proche', days: 30 },
    { id: 'quelques-mois', label: 'Dans quelques mois', days: 90 },
    { id: 'lointain', label: 'Dans un futur lointain', days: 365 },
    { id: 'eventuellement', label: 'Éventuellement', days: 1095 },
  ];
  const shape = (tiers) => tiers.map((t) => [t.id, t.tasks.map((r) => r.id)]);

  it('lists the default horizons, nearest first, even when empty', () => {
    assert.deepEqual(shape(DM.laterTiers([], opts)), [
      ['bientot', []],
      ['quelques-mois', []],
      ['lointain', []],
      ['eventuellement', []],
    ]);
  });

  it('puts open cards on their horizon and adds a horizon only when it holds one', () => {
    const rows = [
      { id: 'a', dueVague: 'proche' },
      { id: 'b', dueVague: 'eventuellement' },
      { id: 'done', dueVague: 'bientot', statutKey: 'completed' },
      { id: 'triage', dueVague: 'bientot', statutKey: 'triage' },
      { id: 'dated', due: '2027-01-04' },
      { id: 'legacy', dueVague: 'old-id' },
    ];
    assert.deepEqual(shape(DM.laterTiers(rows, opts)), [
      ['bientot', ['legacy']],
      ['proche', ['a']],
      ['quelques-mois', []],
      ['lointain', []],
      ['eventuellement', ['b']],
    ]);
  });

  it('keeps vague cards out of « À planifier »', () => {
    assert.deepEqual(DM.unplanned([{ id: 'a', dueVague: 'bientot' }]), []);
  });
});
