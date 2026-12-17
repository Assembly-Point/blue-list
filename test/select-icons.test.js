'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { iconName, svg } = require('../components/shared/select-icons.js');

test('languages get their own flag', () => {
  assert.strictEqual(iconName({ id: 'settingsLanguage' }, 'fr'), 'qc');
  assert.strictEqual(iconName({ id: 'settingsLanguage' }, 'en'), 'gb');
  assert.notStrictEqual(svg('qc'), svg('gb'));
});

test('statut and fallback icons', () => {
  assert.strictEqual(iconName({ cls: 'tp-select tp-statut-map-select' }, 'blocked'), 'pause');
  assert.strictEqual(iconName({ id: 'unknown' }, 'x'), 'list');
});

test('list pickers get one icon per kind of list', () => {
  global.StatutMatch = require('../components/statut/statut-match.js').StatutMatch || require('../components/statut/statut-match.js');
  const icons = ['Inbox', 'À faire', 'En cours', 'Terminé', 'Bloqué'].map((text) => iconName({ label: 'Liste', text }, 'id'));
  assert.deepStrictEqual(icons, ['inbox', 'circle', 'half', 'check', 'pause']);
});
