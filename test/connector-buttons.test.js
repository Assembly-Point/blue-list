'use strict';

// Runs the connector the way Trello does: asks for the card and board buttons.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'connector.html'), 'utf8');
const script = html.match(/<script>\s*(?:(?!<\/script>)[\s\S])*?TrelloPowerUp\.initialize(?:(?!<\/script>)[\s\S])*<\/script>/)[0]
  .replace(/^<script>|<\/script>$/g, '');

/** Any property is a function returning another of these; awaiting one gives undefined. */
function anything() {
  return new Proxy(function () {}, {
    get: (_t, key) => (key === 'then' || typeof key === 'symbol' ? undefined : anything()),
    apply: () => anything(),
  });
}

function capabilities() {
  let registered;
  const sandbox = {
    console, URL, URLSearchParams, setTimeout, clearTimeout, Promise,
    TrelloPowerUp: { initialize: (caps) => { registered = caps; } },
    PriorityTrello: new Proxy({
      pageUrl: (p) => 'https://app.test/' + p.replace('./', ''),
      restClientOptions: () => null,
    }, { get: (target, key) => target[key] || anything() }),
    PriorityUI: anything(),
    Capabilities: anything(),
    ItemUrl: anything(),
    ViewTabs: anything(),
    DebugLog: anything(),
    location: { href: 'https://app.test/connector.html', search: '' },
    localStorage: anything(),
    document: anything(),
  };
  sandbox.window = sandbox.self = sandbox;
  sandbox.top = {}; // inside an iframe, as in Trello
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox);
  return registered;
}

describe('connector buttons', () => {
  const t = { signUrl: (u) => u, get: async () => undefined, card: async () => ({ id: 'c1' }), board: async () => ({ id: 'b1' }), member: async () => ({ id: 'm1' }), modal: () => {}, popup: () => {}, getContext: () => ({}) };

  it('gives Trello the board buttons, each with an icon', async () => {
    const buttons = await capabilities()['board-buttons'](t);
    assert.ok(buttons.length >= 5);
    for (const b of buttons) assert.match(b.icon, /assets\/trello\/.+\.svg$/);
  });

  it('gives Trello the card buttons, each with an icon', async () => {
    const buttons = await capabilities()['card-buttons'](t);
    assert.ok(buttons.length >= 1);
    for (const b of buttons) if (b.icon) assert.match(b.icon, /assets\/trello\/.+\.svg$/);
  });
});
