'use strict';

// Every icon name the map promises exists in the generated vvd-icons script, and the helper renders it.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const json = (name) => JSON.parse(fs.readFileSync(path.join(root, 'scripts', name), 'utf8'));
const map = { ...json('icons.map.json'), ...json('icons.custom.json') };
const src = fs.readFileSync(path.join(root, 'components', 'shared', 'vvd-icons.generated.js'), 'utf8');

function load() {
  const sandbox = {};
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return sandbox.VvdIcons;
}

describe('vvd-icons generated script', () => {
  it('exposes exactly the names of the map', () => {
    const vvd = load();
    // Spread copies the vm realm array so deepEqual compares plain arrays.
    assert.deepEqual([...vvd.names()].sort(), Object.keys(map).sort());
  });

  it('has() is true for every mapped name', () => {
    const vvd = load();
    for (const name of Object.keys(map)) assert.equal(vvd.has(name), true, name);
  });

  it('svg() wraps the markup with class, size and the stroke attributes', () => {
    const vvd = load();
    const out = vvd.svg('completion-pause', 'a b', 14);
    assert.match(out, /^<svg class="a b" width="14" height="14" viewBox="0 0 24 24"/);
    assert.match(out, /stroke="currentColor"/);
    assert.match(out, /<\/svg>$/);
  });

  it('svg() returns an empty string for a name the map does not have', () => {
    const vvd = load();
    assert.equal(vvd.has('calendar-time'), false);
    assert.equal(vvd.svg('calendar-time'), '');
  });
});
