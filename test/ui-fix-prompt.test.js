'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'components', 'shared', 'ui-fix-prompt.js'), 'utf8'), { window: win });
const UF = win.UiFixPrompt;

test('shortcutFor accepts Maj+F alone, in any letter case', () => {
  assert.equal(UF.shortcutFor({ key: 'F', shiftKey: true }), true);
  assert.equal(UF.shortcutFor({ key: 'f', shiftKey: true }), true);
});

test('shortcutFor refuses plain F and Maj+F with another modifier', () => {
  assert.equal(UF.shortcutFor({ key: 'f', shiftKey: false }), false);
  assert.equal(UF.shortcutFor({ key: 'F', shiftKey: true, ctrlKey: true }), false);
  assert.equal(UF.shortcutFor({ key: 'F', shiftKey: true, metaKey: true }), false);
  assert.equal(UF.shortcutFor({ key: 'F', shiftKey: true, altKey: true }), false);
  assert.equal(UF.shortcutFor({ key: 'G', shiftKey: true }), false);
  assert.equal(UF.shortcutFor(null), false);
});

test('clip collapses whitespace and caps long text with an ellipsis', () => {
  assert.equal(UF.clip('  a\n  b  ', 10), 'a b');
  assert.equal(UF.clip('abcdefghij', 5), 'abcd…');
  assert.equal(UF.clip(null, 5), '');
});

test('buildReport carries the request, the page and the picked element', () => {
  const report = UF.buildReport({
    request: 'Le bouton est coupé sur mobile',
    url: '/table.html?view=kanban',
    viewport: '375 × 812',
    element: { tag: 'button', selector: 'main > button.primary', label: 'Ajouter', text: 'Ajouter', html: '<button>Ajouter</button>' },
  });
  assert.match(report, /Demande : Le bouton est coupé sur mobile/);
  assert.match(report, /Page : \/table\.html\?view=kanban/);
  assert.match(report, /Écran : 375 × 812/);
  assert.match(report, /Élément : <button> « Ajouter »/);
  assert.match(report, /Sélecteur : main > button\.primary/);
  assert.match(report, /```html\n<button>Ajouter<\/button>\n```/);
});

test('buildReport says when no request was written and leaves out empty fields', () => {
  const report = UF.buildReport({ request: '   ', url: '/kanban.html' });
  assert.match(report, /Demande : \(aucune précision\)/);
  assert.equal(/Élément|Écran|Texte sélectionné|```/.test(report), false);
});

test('buildReport includes the selected text when there is one', () => {
  const report = UF.buildReport({ request: 'Corriger', selection: 'Échéance demain' });
  assert.match(report, /Texte sélectionné : « Échéance demain »/);
});
