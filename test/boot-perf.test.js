'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

loadComponent('priority/priority-matrix.js');
loadComponent('priority/priority-ui.js');
loadComponent('priority/priority-trello.js');

const PT = global.PriorityTrello;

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
