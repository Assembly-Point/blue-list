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
});
