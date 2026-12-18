'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Flip = require('../components/shared/flip.js');

const at = (left, top) => ({ left, top, right: left + 100, bottom: top + 30 });
const screen = { left: 0, top: 0, right: 1000, bottom: 600 };

test('flip: an item that moved travels back by the distance it moved', () => {
  const out = Flip.shifts({ a: at(0, 0), b: at(0, 30) }, { a: at(0, 30), b: at(0, 0) }, screen);
  assert.deepEqual(out, [{ key: 'a', dx: 0, dy: -30 }, { key: 'b', dx: 0, dy: 30 }]);
});

test('flip: items that did not move, or are new, are left alone', () => {
  const out = Flip.shifts({ a: at(5, 5) }, { a: at(5.2, 5), c: at(0, 0) }, screen);
  assert.deepEqual(out, []);
});

test('flip: an item off screen before and after is not animated, one that enters or leaves the view is', () => {
  const far = (top) => at(0, top);
  assert.deepEqual(Flip.shifts({ a: far(2000) }, { a: far(2100) }, screen), []);
  assert.equal(Flip.shifts({ a: far(2000) }, { a: far(100) }, screen).length, 1);
});
