const test = require('node:test');
const assert = require('node:assert');

global.window = {};
require('../components/shared/button-icons.js');
const { iconFor } = global.window.ButtonIcons;

test('actions get the icon of their verb, other labels get none', () => {
  assert.strictEqual(iconFor('Actualiser'), 'refresh');
  assert.strictEqual(iconFor('  Ajouter une carte'), 'plus');
  assert.strictEqual(iconFor('Choisir un lieu'), 'pencil');
  assert.strictEqual(iconFor('Déconnecter'), 'plug-connected-x');
  assert.strictEqual(iconFor('En cours'), '');
  assert.strictEqual(iconFor('FR'), '');
});
