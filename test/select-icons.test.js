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
