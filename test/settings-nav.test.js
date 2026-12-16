const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Nav = require('../components/shared/settings-nav.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'settings.html'), 'utf8');

test('every settings card belongs to a side panel group', () => {
  const ids = [...html.matchAll(/<details class="tp-settings-section" id="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id) => !Nav.groupOf(id)), []);
});

test('unknown or missing section falls back to appearance', () => {
  assert.equal(Nav.keyFrom('?section=developer'), 'developer');
  assert.equal(Nav.keyFrom('?section=nope'), 'appearance');
  assert.equal(Nav.keyFrom(''), 'appearance');
});
