'use strict';
const test = require('node:test');
const assert = require('node:assert');


const { sectionFromUrl } = require('../components/shared/view-tabs.js').ViewTabs;

test('the open sub-page comes from the address', () => {
  assert.strictEqual(sectionFromUrl('settings', '?section=developer'), 'developer');
  assert.strictEqual(sectionFromUrl('notes', '?section=archive&x=1'), 'archive');
});

test('without ?section= a view marks the one it opens on', () => {
  assert.strictEqual(sectionFromUrl('about', ''), 'changelog');
  assert.strictEqual(sectionFromUrl('notes', ''), '');
  assert.strictEqual(sectionFromUrl('gantt', ''), '');
});
