'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent, clearComponentCache } = require('./helpers/load');

describe('TpErrors', () => {
  beforeEach(() => { clearComponentCache(); delete global.TpErrors; });

  it('builds a report with message, source and stack for an AI', () => {
    const g = loadComponent('shared/error-panel.js');
    const err = new TypeError('x is not a function');
    const text = g.TpErrors.buildDetails(err, { source: 'uncaught' });
    assert.match(text, /Message: TypeError: x is not a function/);
    assert.match(text, /Source: uncaught/);
    assert.match(text, /Stack:/);
  });

  it('treats only own and Trello scripts as fatal', () => {
    const g = loadComponent('shared/error-panel.js');
    const before = global.location;
    global.location = { href: 'https://bluelist.io/app/gantt' };
    try {
      assert.equal(g.TpErrors.isCriticalScript('https://static.cloudflareinsights.com/beacon.min.js/v1'), false);
      assert.equal(g.TpErrors.isCriticalScript('https://bluelist.io/app/components/a.js'), true);
      assert.equal(g.TpErrors.isCriticalScript('https://p.trellocdn.com/power-up.min.js'), true);
    } finally { global.location = before; }
  });

  it('stays silent on screen for a dismissed error', () => {
    const g = loadComponent('shared/error-panel.js');
    const before = global.localStorage;
    global.localStorage = { getItem: () => '["boom"]' };
    try {
      assert.equal(g.TpErrors.isDismissed(new Error('boom')), true);
      assert.equal(g.TpErrors.isDismissed('other'), false);
    } finally { global.localStorage = before; }
  });

  it('logs to the console even without a page, and shows a repeat once', () => {
    const g = loadComponent('shared/error-panel.js');
    const orig = console.error; const calls = [];
    console.error = (...a) => calls.push(a);
    try {
      g.TpErrors.report('boom'); g.TpErrors.report('boom'); g.TpErrors.fatal('other');
    } finally { console.error = orig; }
    assert.equal(calls.length, 2);
    assert.match(calls[1][0], /FATAL/);
  });

  it('names the cause of an assistant error and the action that fixes it', () => {
    const { explain } = loadComponent('shared/error-panel.js').TpErrors;
    const kindAndFix = (t) => { const e = explain(t, 'assistant'); return [e.kind, e.action]; };
    assert.deepEqual(kindAndFix('Crédits épuisés chez le fournisseur d’IA.'), ['credits', 'provider']);
    assert.deepEqual(kindAndFix('Insufficient credits'), ['credits', 'provider']);
    assert.deepEqual(kindAndFix('User not found.'), ['auth', 'provider']);
    assert.deepEqual(kindAndFix('Invalid API key'), ['auth', 'provider']);
    assert.deepEqual(kindAndFix('Impossible de joindre le fournisseur.'), ['network', 'retry']);
    assert.deepEqual(kindAndFix('Rate limit exceeded'), ['busy', 'retry']);
    assert.deepEqual(kindAndFix('Réponse illisible'), ['unknown', 'retry']);
  });

  it('keeps the provider wording only where it adds to the explanation', () => {
    const { explain } = loadComponent('shared/error-panel.js').TpErrors;
    assert.equal(explain('User not found.', 'assistant').raw, 'User not found.');
    assert.equal(explain('Crédits épuisés chez le fournisseur d’IA.', 'assistant').raw, '');
    assert.equal(explain('Réponse illisible').why, 'Réponse illisible');
  });

  it('never shows raw HTML or JSON from a service, and cuts long text', () => {
    const { explain } = loadComponent('shared/error-panel.js').TpErrors;
    const html = explain('<html><body>502 Bad Gateway</body></html>', 'assistant');
    assert.equal(html.kind, 'server');
    assert.equal(html.raw, '');
    assert.doesNotMatch(html.why, /</);
    assert.equal(explain('HTTP 500 internal server error', 'assistant').kind, 'server');
    const json = explain('{"error":{"message":"boom"}}');
    assert.equal(json.kind, 'unknown');
    assert.doesNotMatch(json.why, /[{<]/);
    assert.ok(explain('x'.repeat(900)).why.length <= 200);
    assert.equal(explain('429 <b>Too many</b>', 'assistant').raw, '');
  });
});
