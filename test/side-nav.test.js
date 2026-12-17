'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { clampWidth, dragTo, stepTo } = require('../components/shared/side-nav.js');

test('side panel width stays within its limits and falls back to the default', () => {
  assert.strictEqual(clampWidth('300'), 300);
  assert.strictEqual(clampWidth(20), 180);
  assert.strictEqual(clampWidth(9999), 420);
  assert.strictEqual(clampWidth(null), 240);
});

test('dragging the edge near the window side folds the panel, dragging out reopens it', () => {
  assert.deepStrictEqual(dragTo(60), { closed: true });
  assert.deepStrictEqual(dragTo(150), { closed: false, width: 180 });
  assert.deepStrictEqual(dragTo(300), { closed: false, width: 300 });
});

test('arrow keys fold below the minimum width and unfold to the kept width', () => {
  assert.deepStrictEqual(stepTo(false, 180, -16), { closed: true });
  assert.deepStrictEqual(stepTo(true, 300, 16), { closed: false, width: 300 });
  assert.deepStrictEqual(stepTo(false, 240, -16), { closed: false, width: 224 });
});

const { sortIds, moveId, mergeOrder } = require('../components/shared/side-nav-items.js');

test('side panel rows follow the saved order, new ones keep their place at the end', () => {
  assert.deepStrictEqual(sortIds(['a', 'b', 'c', 'd'], ['c', 'a']), ['c', 'a', 'b', 'd']);
  assert.deepStrictEqual(moveId(['a', 'b', 'c'], 'a', 'c', true), ['b', 'c', 'a']);
  assert.deepStrictEqual(moveId(['a', 'b', 'c'], 'c', 'a', false), ['c', 'a', 'b']);
  assert.deepStrictEqual(mergeOrder(['x', 'b', 'a'], ['a', 'b']), ['x', 'a', 'b']);
});
