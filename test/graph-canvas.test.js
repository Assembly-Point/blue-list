'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

describe('GraphCanvas helpers', () => {
  let GC;
  before(() => {
    loadComponent('shared/graph-canvas.js');
    GC = global.GraphCanvas;
    assert.ok(GC);
  });

  it('snaps to the grid', () => {
    assert.equal(GC.snap(25, 18), 18);
    assert.equal(GC.snap(28, 18), 36);
  });

  it('anchors sit on the border midpoint with the outward normal', () => {
    const n = { x: 100, y: 50, w: 200, h: 60 };
    assert.deepEqual(pick(GC.anchor(n, 'right')), { x: 300, y: 80, nx: 1, ny: 0 });
    assert.deepEqual(pick(GC.anchor(n, 'top')), { x: 200, y: 50, nx: 0, ny: -1 });
  });

  it('faces the sides that look at each other', () => {
    const a = { x: 0, y: 0, w: 100, h: 50 };
    assert.deepEqual(GC.facing(a, { x: 300, y: 0, w: 100, h: 50 }), ['right', 'left']);
    assert.deepEqual(GC.facing(a, { x: 0, y: 300, w: 100, h: 50 }), ['bottom', 'top']);
    assert.deepEqual(GC.facing({ x: 300, y: 0, w: 100, h: 50 }, a), ['left', 'right']);
  });

  it('wireBetween stops outside both borders', () => {
    const w = GC.wireBetween({ x: 0, y: 0, w: 100, h: 50 }, { x: 300, y: 0, w: 100, h: 50 }, 6);
    assert.equal(w.p1.x, 106);
    assert.equal(w.p2.x, 294);
    assert.match(w.d, /^M106\.0,25\.0 C/);
  });

  it('draws a subtask line as a trunk from the parent bottom into the child left edge, without an arrowhead', () => {
    const parent = { x: 100, y: 100, w: 200, h: 60 };
    const child = { x: 132, y: 180, w: 168, h: 30 };
    const w = GC.treeWire(parent, child);
    assert.deepEqual({ x: w.p1.x, y: w.p1.y }, { x: 116, y: 160 });
    assert.deepEqual({ x: w.p2.x, y: w.p2.y }, { x: 132, y: 195 });
    assert.match(w.d, /^M116\.0,160\.0 L116\.0,187\.0 Q116\.0,195\.0 124\.0,195\.0 L132\.0,195\.0$/);
    // a second child shares the trunk: same x, same start
    const other = GC.treeWire(parent, { x: 132, y: 230, w: 168, h: 30 });
    assert.equal(other.p1.x, w.p1.x);
    assert.equal(other.p1.y, w.p1.y);
  });

  it('reaches a child in the same column with a bracket on the left, not through the boxes between', () => {
    const parent = { x: 100, y: 100, w: 200, h: 60 };
    const child = { x: 100, y: 400, w: 200, h: 60 };
    const w = GC.treeWire(parent, child);
    assert.deepEqual({ x: w.p1.x, y: w.p1.y }, { x: 100, y: 130 });
    assert.deepEqual({ x: w.p2.x, y: w.p2.y }, { x: 100, y: 430 });
    assert.equal(w.d, 'M100.0,130.0 L93.0,130.0 Q86.0,130.0 86.0,137.0 L86.0,423.0 Q86.0,430.0 93.0,430.0 L100.0,430.0');
  });

  it('reaches a child in another column with a square elbow between the facing sides', () => {
    const parent = { x: 0, y: 0, w: 100, h: 50 };
    const child = { x: 300, y: 120, w: 100, h: 50 };
    const w = GC.treeWire(parent, child);
    assert.deepEqual({ x: w.p1.x, y: w.p1.y }, { x: 100, y: 25 });
    assert.deepEqual({ x: w.p2.x, y: w.p2.y }, { x: 300, y: 145 });
    assert.match(w.d, /^M100\.0,25\.0 L/);
    assert.match(w.d, / L300\.0,145\.0$/);
  });

  it('zooms around the pointer without moving the point under it', () => {
    const v = { x: 40, y: 30, k: 1 };
    const next = GC.zoomAt(v, 200, 100, 2);
    assert.equal(next.k, 2);
    const before = (200 - v.x) / v.k;
    const after = (200 - next.x) / next.k;
    assert.equal(before, after);
  });

  it('clamps the zoom', () => {
    assert.equal(GC.zoomAt({ x: 0, y: 0, k: 2.9 }, 0, 0, 10).k, GC.MAX_K);
    assert.equal(GC.zoomAt({ x: 0, y: 0, k: 0.2 }, 0, 0, 0.01).k, GC.MIN_K);
  });

  it('fits a box in the middle and never above maxFit', () => {
    const v = GC.fitView({ x0: 0, y0: 0, x1: 100, y1: 100 }, 800, 600, 40, 1);
    assert.equal(v.k, 1);
    assert.equal(v.x, 350);
    assert.equal(v.y, 250);
    const big = GC.fitView({ x0: 0, y0: 0, x1: 2000, y1: 100 }, 800, 600, 40, 1);
    assert.ok(big.k < 0.4);
  });

  it('a minimum zoom keeps a big box readable (the Mindmap opens its fit at 75 %)', () => {
    const big = GC.fitView({ x0: 0, y0: 0, x1: 2000, y1: 1400 }, 800, 600, 40, 1.2, 0.75);
    assert.equal(big.k, 0.75);
    const small = GC.fitView({ x0: 0, y0: 0, x1: 100, y1: 100 }, 800, 600, 40, 1.2, 0.75);
    assert.equal(small.k, 1.2);
  });

  it('centers a world point', () => {
    assert.deepEqual(GC.centerOn(100, 50, 800, 600, 2), { k: 2, x: 200, y: 200 });
  });

  function pick(a) { return { x: a.x, y: a.y, nx: a.nx, ny: a.ny }; }
});

it('wheelView: the wheel zooms at the pointer, a sideways scroll pans', () => {
  loadComponent('shared/graph-canvas.js');
  const GC = global.GraphCanvas;
  const view = { x: 0, y: 0, k: 1 };
  assert.ok(Math.abs(GC.wheelView(view, { deltaX: 0, deltaY: -100 }, 50, 50).k - 1.12) < 1e-9);
  assert.ok(GC.wheelView(view, { deltaX: 0, deltaY: 4, ctrlKey: true }, 0, 0).k < 1);
  assert.deepEqual(GC.wheelView(view, { deltaX: 30, deltaY: 5 }, 0, 0), { k: 1, x: -30, y: -5 });
});

describe('GraphCanvas.fitViewIn', () => {
  before(() => { loadComponent('shared/graph-canvas.js'); });
  const box = { x0: 0, y0: 0, x1: 400, y1: 200 };

  it('centres the content in the area left free by the insets', () => {
    const v = global.GraphCanvas.fitViewIn(box, 1000, 600, { pad: 0, maxFit: 1, insets: { r: 400, b: 100 } });
    assert.equal(v.k, 1);
    assert.equal(v.x, 300 - 200);
    assert.equal(v.y, 250 - 100);
  });

  it('keeps the content out of the covered strips', () => {
    const v = global.GraphCanvas.fitViewIn(box, 600, 300, { pad: 10, maxFit: 5, insets: { b: 100 } });
    assert.ok(v.y >= 0 && v.y + 200 * v.k <= 200, 'inside the top 200 px');
    assert.ok(v.x >= 0 && v.x + 400 * v.k <= 600);
  });

  it('anchors on real content, not the empty middle, when it cannot be read smaller', () => {
    const wide = { x0: -2000, y0: 0, x1: 2000, y1: 200 };
    const v = global.GraphCanvas.fitViewIn(wide, 800, 400, { pad: 20, minK: 0.5, focus: { x: -1800, y: 100 } });
    assert.equal(v.k, 0.5);
    // the box starts at the left padding: the first content is on screen
    assert.equal(v.x + wide.x0 * v.k, 20);
  });
});
