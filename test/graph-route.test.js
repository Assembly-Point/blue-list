'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

describe('GraphRoute', () => {
  let GR;
  before(() => {
    loadComponent('shared/graph-canvas.js');
    loadComponent('shared/graph-route.js');
    GR = global.GraphRoute;
  });

  const goal = { x: 0, y: 0, w: 230, h: 70 };
  const first = { x: 330, y: 30, w: 230, h: 85 };
  const sub = { x: 365, y: 125, w: 195, h: 32 };
  const low = { x: 330, y: 340, w: 230, h: 85 };

  it('leaves a clear wire alone', () => {
    assert.equal(GR.route(first, goal, [goal, first, sub, low]), null);
  });

  it('goes around the boxes standing in the way', () => {
    const mid = { x: 330, y: 190, w: 230, h: 100 };
    const wall = { x: 120, y: 140, w: 260, h: 60 };
    const boxes = [goal, first, sub, mid, low, wall];
    const out = GR.route(low, goal, boxes);
    assert.ok(out);
    for (let i = 1; i < out.pts.length; i++) {
      for (const n of boxes) {
        const rect = { l: n.x, t: n.y, r: n.x + n.w, b: n.y + n.h };
        assert.equal(GR.crosses(out.pts[i - 1], out.pts[i], rect), false, JSON.stringify({ i, n }));
      }
    }
  });
});
