'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { clampWidth } = require('../components/shared/side-nav.js');

test('side panel width stays within its limits and falls back to the default', () => {
  assert.strictEqual(clampWidth('300'), 300);
  assert.strictEqual(clampWidth(20), 180);
  assert.strictEqual(clampWidth(9999), 420);
  assert.strictEqual(clampWidth(null), 240);
});
