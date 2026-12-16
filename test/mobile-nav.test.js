'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { split } = require('../components/shared/mobile-nav.js');

const tabs = ['notes', 'dashboard', 'assistant', 'gantt', 'table', 'kanban', 'mindmap', 'advanced', 'statistics', 'settings']
  .map((key) => ({ key, label: key, icon: 'x' }));

test('the bottom bar keeps the main views in a fixed order, the rest go under Plus', () => {
  const r = split(tabs, 'table');
  assert.deepStrictEqual(r.bar.map((t) => t.key), ['notes', 'dashboard', 'table', 'kanban', 'assistant']);
  assert.deepStrictEqual(r.more.map((t) => t.key), ['gantt', 'mindmap', 'statistics', 'settings']);
  assert.strictEqual(r.moreActive, false);
});

test('Plus lights up when the open view lives in its sheet', () => {
  assert.strictEqual(split(tabs, 'gantt').moreActive, true);
  assert.strictEqual(split(tabs, 'kanban').moreActive, false);
});

test('a missing main view is left out instead of breaking the bar', () => {
  const r = split(tabs.filter((t) => t.key !== 'kanban'), 'table');
  assert.deepStrictEqual(r.bar.map((t) => t.key), ['notes', 'dashboard', 'table', 'assistant']);
});
