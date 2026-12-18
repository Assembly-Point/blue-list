'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent, clearComponentCache } = require('./helpers/load');

// A goal link drawn in the Mindmap starts at t:<cardId>. Tableau, Kanban and Gantt store the bare card id, and
// WorkOS.places reads the bare id, so the stored link must be the bare id or the task shows no project.
describe('Mindmap goal links use bare card ids', () => {
  let MM;
  let WorkOS;

  before(() => {
    clearComponentCache();
    loadComponent('mindmap/mindmap-model.js');
    MM = global.MindmapModel;
    assert.ok(MM);
    loadComponent('shared/work-os.js');
    WorkOS = global.WorkOS;
    assert.ok(WorkOS);
  });

  const goals = {
    nodes: [{ id: 'g:proj1', level: 'project', name: 'Rénovation' }],
    links: [{ from: 't:card1', to: 'g:proj1' }, { from: 'card2', to: 'g:proj1' }],
  };

  it('stores a legacy t: link under the bare card id and drops the duplicate', () => {
    const n = MM.normalizeGoals(goals);
    assert.deepEqual(n.links, [{ from: 'card1', to: 'g:proj1' }, { from: 'card2', to: 'g:proj1' }]);
  });

  it('keeps a goal id intact (only the t: prefix is dropped)', () => {
    assert.equal(MM.linkEnd('g:proj1'), 'g:proj1');
    assert.equal(MM.linkEnd('t:card1'), 'card1');
    assert.equal(MM.linkEnd('card1'), 'card1');
  });

  it('shows the project of a task linked from the Mindmap', () => {
    const n = MM.normalizeGoals(goals);
    const places = WorkOS.places(n);
    assert.equal(places.card1.project, 'Rénovation');
    assert.equal(places.card2.project, 'Rénovation');
  });

  it('moves a task to another project without leaving its old link behind', () => {
    const n = MM.normalizeGoals(goals);
    const withOther = {
      nodes: n.nodes.concat([{ id: 'g:proj2', level: 'project', name: 'Voyage' }]),
      links: n.links,
    };
    const moved = WorkOS.withTaskProject(withOther, 'card1', 'g:proj2');
    const linksOfCard1 = moved.links.filter((l) => l.from === 'card1');
    assert.deepEqual(linksOfCard1, [{ from: 'card1', to: 'g:proj2' }]);
  });
});
