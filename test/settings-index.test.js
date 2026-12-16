'use strict';
const test = require('node:test');
const assert = require('node:assert');
const SI = require('../components/shared/settings-index');

test('settings search tolerates accents, English and typos', () => {
  for (const q of ['Theme', 'thème', 'tehme', 'dark mode']) assert.strictEqual(SI.search(q)[0].id, 'themeSettingsSection', q);
  assert.strictEqual(SI.search('langue')[0].section, 'language');
  assert.deepStrictEqual(SI.search('zzzz'), []);
});

test('settings page filter matches demo with and without accents', () => {
  const text = 'Démonstration Ferme de bleuets : cartes, objectifs';
  for (const q of ['demo', 'Démo', 'démonstration', 'demonstration', 'demonstartion', 'objectif bleuet']) {
    assert.strictEqual(SI.matches(q, 'demoSettingsSection', text), true, q);
  }
  assert.strictEqual(SI.matches('zzzz', 'demoSettingsSection', text), false);
});
