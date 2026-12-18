'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadComponent, ROOT } = require('./helpers/load');

loadComponent('priority/priority-matrix.js');
loadComponent('priority/priority-ui.js');
loadComponent('priority/priority-trello.js');

const PT = global.PriorityTrello;

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function headOf(html) {
  const i = html.indexOf('</head>');
  return i >= 0 ? html.slice(0, i) : html;
}

describe('card-click boot payload', () => {
  it('card-open.html does not block on priority-ui.js in <head>', () => {
    const head = headOf(read('card-open.html'));
    assert.equal(head.includes('priority/priority-ui.js'), false);
    assert.equal(head.includes('priority/priority-trello.js'), false);
    assert.match(read('card-open.html'), /loadOverviewDeps/);
    assert.match(read('card-open.html'), /initCardOpenPage/);
  });

  it('popup.html defers agent.js until after first paint', () => {
    const head = headOf(read('popup.html'));
    assert.equal(head.includes('agent/agent.js'), false);
    assert.equal(head.includes('agent/agent-ui.js'), false);
    assert.match(read('popup.html'), /loadDeferredPopupScripts/);
  });

  it('index.html connector does not parse agent.js', () => {
    const html = read('index.html');
    assert.equal(html.includes('components/agent/agent.js'), false);
    assert.match(html, /rel="prefetch" href="\.\/popup\.html"/);
  });
});

describe('ensureBoardPriorityContext', () => {
  it('starts board catalog reads in parallel', async () => {
    const started = [];
    const inflight = [];
    let maxInflight = 0;

    const t = {
      get(_scope, _vis, key) {
        started.push(key);
        inflight.push(key);
        maxInflight = Math.max(maxInflight, inflight.length);
        return new Promise(function (resolve) {
          setImmediate(function () {
            inflight.pop();
            resolve(null);
          });
        });
      }
    };

    const now = Date.now() + 60_000;
    const realNow = Date.now;
    Date.now = () => now;
    try {
      await PT.ensureBoardPriorityContext(t);
    } finally {
      Date.now = realNow;
    }

    assert.ok(started.length >= 5, 'expected several board catalog reads, got ' + started.length);
    assert.ok(maxInflight >= 2, 'catalog reads should overlap, max inflight=' + maxInflight);
  });
});
