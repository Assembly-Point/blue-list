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

test('app-only groups fall back to appearance in the demo, where their cards stay hidden', () => {
  const previous = globalThis.__WORK__;
  try {
    globalThis.__WORK__ = { app: 'demo' };
    assert.equal(Nav.keyFrom('?section=saves'), 'appearance');
    assert.equal(Nav.keyFrom('?section=trello'), 'appearance');
    assert.equal(Nav.keyFrom('?section=security'), 'appearance');
    globalThis.__WORK__ = { app: 'app' };
    assert.equal(Nav.keyFrom('?section=saves'), 'saves');
  } finally {
    globalThis.__WORK__ = previous;
  }
});

test('the old /profile, /backup and /saves links name a section and a card that exist', () => {
  for (const [file, section] of [['profile.html', 'people'], ['backup.html', 'saves'], ['saves.html', 'saves']]) {
    const src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    assert.ok(src.includes('section=' + section), file);
    const card = (src.match(/#(\w+)'/) || [])[1];
    assert.equal(Nav.groupOf(card), section, file);
  }
});

test('security is the last card, the last group and the last search row', () => {
  const ids = [...html.matchAll(/<details class="tp-settings-section" id="([\w-]+)"/g)].map((m) => m[1]);
  assert.equal(ids.at(-1), 'securitySettingsSection');
  assert.equal(require('../components/shared/settings-index.js').ROWS.at(-1)[0], 'securitySettingsSection');
});
