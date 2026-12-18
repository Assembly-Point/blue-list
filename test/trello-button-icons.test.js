'use strict';

// Every button icon the connector asks for is a file the app serves.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'connector.html'), 'utf8');

describe('Trello button icons', () => {
  it('has a file for each buttonIcon() name', () => {
    const names = [...html.matchAll(/buttonIcon\(([^)]*)\)/g)].flatMap((m) => [...m[1].matchAll(/'([a-z0-9-]+)'/g)].map((n) => n[1]));
    assert.ok(names.length > 0);
    for (const name of names) {
      assert.ok(fs.existsSync(path.join(root, 'assets', 'trello', `${name}.svg`)), name);
    }
  });
});
