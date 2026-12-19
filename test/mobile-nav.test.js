'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { split, keyboardUp } = require('../components/shared/mobile-nav.js');

const tabs = ['notes', 'dashboard', 'assistant', 'gantt', 'table', 'kanban', 'mindmap', 'advanced', 'statistics', 'settings']
  .map((key) => ({ key, label: key, icon: 'x', depth: key === 'statistics' ? 1 : 0, group: key === 'advanced' }));

test('the bottom bar keeps the main views in a fixed order, the rest go under Plus', () => {
  const r = split(tabs, 'table');
  assert.deepStrictEqual(r.bar.map((t) => t.key), ['notes', 'dashboard', 'table', 'kanban', 'assistant']);
  assert.deepStrictEqual(r.more.map((t) => t.key), ['gantt', 'mindmap', 'advanced', 'statistics', 'settings']);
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

test('Plus keeps the side panel tree: groups with their children, sections of pages in the sheet', () => {
  const t = (key, extra) => Object.assign({ key, label: key, icon: 'x', depth: 0 }, extra);
  const tree = [
    t('dashboard'), t('today', { sub: true, parent: 'dashboard', depth: 1 }),
    t('docs'), t('notes', { depth: 1, parent: 'docs' }), t('pinned', { sub: true, parent: 'notes', depth: 2 }),
    t('advanced', { group: true }), t('console', { depth: 1, parent: 'advanced' }),
    t('empty', { group: true }),
    t('settings'),
  ];
  const r = split(tree, 'console');
  assert.deepStrictEqual(r.more.map((x) => x.key), ['docs', 'advanced', 'console', 'settings']);
  assert.strictEqual(r.moreActive, true);
});

test('the user can pin, hide and reorder pages', () => {
  const r = split(tabs, 'table', { bar: ['gantt', 'table'], hidden: ['mindmap'], order: ['settings', 'gantt'] });
  assert.deepStrictEqual(r.bar.map((t) => t.key), ['gantt', 'table']);
  assert.deepStrictEqual(r.more.map((t) => t.key), ['settings', 'notes', 'dashboard', 'assistant', 'kanban', 'advanced', 'statistics']);
});

test('hiding a page hides its children and sections, and a full bar is capped', () => {
  const t = (key, extra) => Object.assign({ key, label: key, icon: 'x', depth: 0 }, extra);
  const tree = [t('docs'), t('notes', { depth: 1, parent: 'docs' }), t('pinned', { sub: true, parent: 'notes', depth: 2 }), t('gantt')];
  assert.deepStrictEqual(split(tree, '', { bar: [], hidden: ['docs'] }).more.map((x) => x.key), ['gantt']);
  assert.strictEqual(split(tabs, '', { bar: ['notes', 'dashboard', 'table', 'kanban', 'assistant', 'gantt'] }).bar.length, 5);
});

test('the bar hides for the keyboard, not for a field that only kept the focus', () => {
  assert.strictEqual(keyboardUp(844, 500, true), true);
  assert.strictEqual(keyboardUp(844, 844, true), false); // keyboard closed with Back: still focused
  assert.strictEqual(keyboardUp(844, 790, true), false); // the browser's address bar came back
  assert.strictEqual(keyboardUp(844, 500, false), false);
});
