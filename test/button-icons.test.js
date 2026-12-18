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

test('nouns get an icon only inside a toggle group', () => {
  assert.strictEqual(iconFor('Projet'), '');
  assert.strictEqual(iconFor('Projet', true), 'stack-2');
  assert.strictEqual(iconFor('Carte', true), 'map-2');
  assert.strictEqual(iconFor('Tâche', true), 'checkbox');
  assert.strictEqual(iconFor('Supprimer', true), 'trash');
});
