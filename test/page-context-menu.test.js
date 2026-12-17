'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('every page that shows the right-click menu loads its stylesheet', () => {
  const bare = fs.readdirSync(root)
    .filter((f) => f.endsWith('.html'))
    .filter((f) => {
      const html = fs.readFileSync(path.join(root, f), 'utf8');
      return html.includes('context-menu-builders.js') && !html.includes('context-menu.css');
    });
  assert.deepStrictEqual(bare, []);
});
