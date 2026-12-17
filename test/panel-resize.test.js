'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { resolve, density } = require('../components/shared/panel-resize.js');

const spec = { min: 200, max: 600, rail: 28, compactAt: 260 };

test('a drag inside the range keeps its size', () => {
  assert.deepStrictEqual(resolve(320, spec, 900), { size: 320, collapsed: false });
});

test('the size never passes the room the page leaves', () => {
  assert.strictEqual(resolve(580, spec, 400).size, 400);
  assert.strictEqual(resolve(900, spec, 2000).size, 600);
});

test('a small drag stops at the minimum, a very small one folds the panel', () => {
  assert.deepStrictEqual(resolve(170, spec, 900), { size: 200, collapsed: false });
  assert.deepStrictEqual(resolve(90, spec, 900), { size: 28, collapsed: true });
});

test('a panel that cannot fold stops at its minimum', () => {
  assert.deepStrictEqual(resolve(10, { ...spec, noFold: true }, 900), { size: 200, collapsed: false });
});

test('density says what the panel can show', () => {
  assert.strictEqual(density(220, spec, false), 'compact');
  assert.strictEqual(density(320, spec, false), 'regular');
  assert.strictEqual(density(28, spec, true), 'collapsed');
  assert.strictEqual(density(50, { ...spec, compactAt: 0 }, false), 'regular');
});

test('every panel edge has a chevron, folded or not', () => {
  const { PANELS, chevron } = require('../components/shared/panel-resize.js');
  for (const p of PANELS) {
    for (const folded of [false, true]) assert.match(chevron(p.edge, folded), /^ti ti-chevron-(left|right|up|down)$/);
  }
});
