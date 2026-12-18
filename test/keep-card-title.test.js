'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

describe('Notes card body without the repeated title', () => {
  let KM;
  before(() => {
    loadComponent('keep/keep-model.js');
    KM = global.KeepModel;
  });

  it('drops a leading heading that repeats the title', () => {
    assert.equal(KM.bodyWithoutTitle('# Courses\n\n- [ ] lait', 'Courses'), '- [ ] lait');
  });

  it('compares the heading ignoring case, accents and spacing', () => {
    assert.equal(KM.bodyWithoutTitle('## Été  2026\ntexte', 'ete 2026'), 'texte');
  });

  it('keeps a heading that says something else', () => {
    assert.equal(KM.bodyWithoutTitle('# Détails\ntexte', 'Courses'), '# Détails\ntexte');
  });

  it('keeps the body untouched when it has no heading or no title', () => {
    assert.equal(KM.bodyWithoutTitle('texte\n# Courses', 'Courses'), 'texte\n# Courses');
    assert.equal(KM.bodyWithoutTitle('# Courses', ''), '# Courses');
    assert.equal(KM.bodyWithoutTitle(null, 'Courses'), '');
  });
});
