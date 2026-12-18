'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'components', 'shared', 'view-tabs.js'), 'utf8');

/** Mounts the tabs on `active` and reports where the first-run gate sent the page. */
function mount(active, store) {
  let sent = null;
  const window = {
    location: { href: 'https://bluelist.io/' + active + '.html', search: '', hash: '', replace: (u) => { sent = u; } },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } },
  };
  const document = {
    documentElement: { classList: { contains: () => false }, getAttribute: () => null },
    createElement: () => { throw new Error('stop after the gate'); },
  };
  window.document = document;
  vm.runInNewContext(SOURCE, { window, document, URL, URLSearchParams });
  try { window.ViewTabs.mount({ classList: { add() {} } }, { active }); } catch (e) { /* no DOM past the gate */ }
  return sent;
}

test('first launch opens the onboarding once, remembering the view', () => {
  const store = {};
  assert.match(mount('gantt', store), /onboarding\.html\?from=gantt/);
  assert.strictEqual(mount('gantt', store), null);
});

test('settings and the onboarding itself never redirect', () => {
  assert.strictEqual(mount('settings', {}), null);
  const store = {};
  assert.strictEqual(mount('onboarding', store), null);
  assert.strictEqual(mount('table', store), null);
});
