'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

describe('TableModel blank columns', () => {
  let TM;

  before(() => {
    loadComponent('shared/desc-meta.js');
    loadComponent('table/table-model.js');
    TM = global.TableModel;
    assert.ok(TM);
  });

  const rows = [
    { id: 'a', name: 'Un', statutKey: 'started', category: '', parent: '', desc: '' },
    { id: 'b', name: 'Deux', statutKey: 'unstarted', category: 'Bureau', parent: '', desc: '' },
  ];

  it('drops an auto-hidden column that no row fills', () => {
    const keys = TM.visibleColumnKeys(['category', 'name', 'parent', 'statut'], rows, []);
    assert.deepEqual(keys, ['category', 'name', 'statut']);
  });

  it('keeps a blank column the user chose to keep, in its order', () => {
    const keys = TM.visibleColumnKeys(['category', 'name', 'parent'], rows, ['parent']);
    assert.deepEqual(keys, ['category', 'name', 'parent']);
  });

  it('never hides Objet or Statut, even when blank', () => {
    const blankName = [{ id: 'x', name: '', statutKey: '' }];
    assert.deepEqual(TM.visibleColumnKeys(['name', 'statut'], blankName, []), ['name', 'statut']);
  });

  it('reports a column as blank only when every row is empty', () => {
    assert.equal(TM.isBlankColumn(rows, 'category'), false);
    assert.equal(TM.isBlankColumn(rows, 'parent'), true);
  });
});
