'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { intent, travel, TRIGGER } = require('../components/shared/pull-refresh.js');

test('only a clear downward move is a pull', () => {
  assert.strictEqual(intent(2, 5), 'wait');
  assert.strictEqual(intent(3, 30), 'pull');
  assert.strictEqual(intent(25, 30), 'no');
  assert.strictEqual(intent(0, -30), 'no');
});

test('the disc resists: it needs a real pull to arm, and stops on its own', () => {
  assert.strictEqual(travel(-10), 0);
  assert.ok(travel(60) < TRIGGER);
  assert.ok(travel(200) >= TRIGGER);
  assert.ok(travel(5000) <= 96);
});
