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
    assert.equal(vvd.has('no-such-icon'), false);
    assert.equal(vvd.svg('no-such-icon'), '');
  });
});

describe('vvd-icons stylesheet', () => {
  const css = fs.readFileSync(path.join(root, 'components', 'shared', 'vvd-icons.generated.css'), 'utf8');
  const files = fs.readdirSync(path.join(root, 'components'), { recursive: true })
    .map((f) => path.join(root, 'components', f))
    .concat(fs.readdirSync(root).filter((f) => f.endsWith('.html')).map((f) => path.join(root, f)))
    .filter((f) => /\.(js|html)$/.test(f) && !/generated/.test(f));

  it('has a rule for every literal ti-name in the views', () => {
    const missing = new Set();
    for (const f of files) {
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/\bti ti-([a-z0-9]+(?:-[a-z0-9]+)*)(?![a-z0-9-])/g)) {
        if (!css.includes(`.ti-${m[1]} {`)) missing.add(m[1]);
      }
    }
    assert.deepEqual([...missing], []);
  });

  // An unknown name is drawn as the tag glyph: the share button was a label for weeks. Names passed as values count too.
  it('has a rule for every icon the navigation and the menus name', () => {
    const missing = [];
    for (const f of files) {
      if (!/[\\/](?:shared|docs|journey|keep|calendar|entities)[\\/]/.test(f)) continue;
      const text = fs.readFileSync(f, 'utf8');
      for (const re of [/\blabel: '[^']*', icon: '([a-z0-9-]+)'/g, /\bicon: '([a-z0-9-]+)', (?:page|label|parents|aliases)\b/g, /\b(?:button|iconBtn)\('[a-z]+', '([a-z0-9-]+)', '/g]) {
        for (const m of text.matchAll(re)) if (!css.includes(`.ti-${m[1].replace(/^ti-/, '')} {`)) missing.push(`${path.basename(f)}: ${m[1]}`);
      }
    }
    assert.deepEqual(missing, []);
  });

  it('no page loads the Tabler webfont', () => {
    const left = files.filter((f) => fs.readFileSync(f, 'utf8').includes('tabler/icons-webfont'));
    assert.deepEqual(left, []);
  });
});
