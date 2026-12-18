/*
 * Role: keep graph wires off the boxes. GraphRoute.route(a, b, boxes) returns null when the normal curved wire
 * already crosses nothing; otherwise a square path (A* around the boxes) from a pin of `a` to a pin of `b`.
 * Boxes are { x, y, w, h } with (x, y) the top-left corner. Needs graph-canvas.js loaded first.
 */
(function (global) {
  'use strict';

  var PAD = 12;
  var END_PAD = 5;
  var STUB = 20;
  var TURN = 30;
  var REACH = 160;
  var SIDE_NAMES = ['top', 'right', 'bottom', 'left'];

  function inflate(n, p) { return { l: n.x - p, t: n.y - p, r: n.x + n.w + p, b: n.y + n.h + p }; }

  function inside(p, r) { return p.x > r.l && p.x < r.r && p.y > r.t && p.y < r.b; }

  /** Does the segment p-q go through the interior of the rectangle? (Liang-Barsky) */
  function crosses(p, q, r) {
    var t0 = 0;
    var t1 = 1;
    var d = [q.x - p.x, q.y - p.y];
    var lo = [r.l - p.x, r.t - p.y];
    var hi = [r.r - p.x, r.b - p.y];
    for (var i = 0; i < 2; i++) {
      if (!d[i]) {
        if (lo[i] >= 0 || hi[i] <= 0) return false;
        continue;
      }
      var a = lo[i] / d[i];
      var b = hi[i] / d[i];
      t0 = Math.max(t0, Math.min(a, b));
      t1 = Math.min(t1, Math.max(a, b));
      if (t0 >= t1) return false;
    }
    return true;
  }

  function blocked(p, q, rects) {
    for (var i = 0; i < rects.length; i++) if (crosses(p, q, rects[i])) return true;
    return false;
  }

  /** Sample the cubic of GraphCanvas.wirePath and test it against the rectangles. */
  function curveHits(d, rects) {
    var v = d.match(/-?\d+(\.\d+)?/g).map(Number);
    var prev = { x: v[0], y: v[1] };
    for (var i = 1; i <= 48; i++) {
      var t = i / 48;
      var u = 1 - t;
      var w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      var cur = {
        x: w[0] * v[0] + w[1] * v[2] + w[2] * v[4] + w[3] * v[6],
        y: w[0] * v[1] + w[1] * v[3] + w[2] * v[5] + w[3] * v[7],
      };
      if (blocked(prev, cur, rects)) return true;
      prev = cur;
    }
    return false;
  }

  /** Boxes near the two ends, growing the region while a kept box sticks out of it. */
  function nearby(a, b, boxes) {
    var reg = {
      l: Math.min(a.x, b.x) - REACH, t: Math.min(a.y, b.y) - REACH,
      r: Math.max(a.x + a.w, b.x + b.w) + REACH, b: Math.max(a.y + a.h, b.y + b.h) + REACH,
    };
    var kept = [];
    for (var round = 0; round < 3; round++) {
      kept = boxes.filter(function (n) { return n.x < reg.r && n.x + n.w > reg.l && n.y < reg.b && n.y + n.h > reg.t; });
      kept.forEach(function (n) {
        reg.l = Math.min(reg.l, n.x - STUB);
        reg.t = Math.min(reg.t, n.y - STUB);
        reg.r = Math.max(reg.r, n.x + n.w + STUB);
        reg.b = Math.max(reg.b, n.y + n.h + STUB);
      });
    }
    return kept;
  }

  /** The usable pins of a box: pin just outside the border, stub a bit further out. */
  function ports(n, rects) {
    var GC = global.GraphCanvas;
    return SIDE_NAMES.map(function (side) {
      var pin = GC.anchor(n, side);
      var stub = { x: pin.x + pin.nx * STUB, y: pin.y + pin.ny * STUB };
      pin.x += pin.nx * GC.PIN_GAP;
      pin.y += pin.ny * GC.PIN_GAP;
      return { pin: pin, stub: stub };
    }).filter(function (p) {
      return !rects.some(function (r) { return inside(p.stub, r) || crosses(p.pin, p.stub, r); });
    });
  }

  function push(heap, item) {
    var i = heap.push(item) - 1;
    while (i > 0) {
      var up = (i - 1) >> 1;
      if (heap[up].f <= item.f) break;
      heap[i] = heap[up];
      i = up;
    }
    heap[i] = item;
  }

  function pop(heap) {
    var top = heap[0];
    var last = heap.pop();
    if (heap.length) {
      var i = 0;
      for (;;) {
        var c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++;
        if (heap[c].f >= last.f) break;
        heap[i] = heap[c];
        i = c;
      }
      heap[i] = last;
    }
    return top;
  }

  function axis(values) {
    return values.sort(function (p, q) { return p - q; }).filter(function (v, i, all) { return !i || v - all[i - 1] > 0.5; });
  }

  function indexOf(list, v) {
    var best = 0;
    for (var i = 1; i < list.length; i++) if (Math.abs(list[i] - v) < Math.abs(list[best] - v)) best = i;
    return best;
  }

  /** A* over the grid made by the box edges and the stubs, preferring short paths with few turns. */
  function search(starts, goals, rects) {
    var xs = [];
    var ys = [];
    rects.forEach(function (r) { xs.push(r.l, r.r); ys.push(r.t, r.b); });
    starts.concat(goals).forEach(function (p) { xs.push(p.stub.x); ys.push(p.stub.y); });
    xs = axis(xs);
    ys = axis(ys);
    // directions in SIDE_NAMES order: up, right, down, left
    var step = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    var dirOf = function (nx, ny) { return ny < 0 ? 0 : nx > 0 ? 1 : ny > 0 ? 2 : 3; };
    var goalAt = {};
    goals.forEach(function (g) { goalAt[indexOf(xs, g.stub.x) + ',' + indexOf(ys, g.stub.y)] = g; });
    var est = function (ix, iy) {
      return Math.min.apply(null, goals.map(function (g) { return Math.abs(xs[ix] - g.stub.x) + Math.abs(ys[iy] - g.stub.y); }));
    };
    var heap = [];
    var best = {};
    function visit(ix, iy, dir, cost, prev, start) {
      var key = ix + ',' + iy + ',' + dir;
      if (best[key] !== undefined && best[key] <= cost) return;
      best[key] = cost;
      push(heap, { ix: ix, iy: iy, dir: dir, cost: cost, f: cost + est(ix, iy), prev: prev, start: start });
    }
    starts.forEach(function (s) {
      visit(indexOf(xs, s.stub.x), indexOf(ys, s.stub.y), dirOf(s.pin.nx, s.pin.ny), 0, null, s);
    });
    while (heap.length) {
      var at = pop(heap);
      if (at.done) return at;
      if (best[at.ix + ',' + at.iy + ',' + at.dir] < at.cost) continue;
      var goal = goalAt[at.ix + ',' + at.iy];
      // arriving must head into the box, never back out along its normal
      if (goal && at.dir !== dirOf(goal.pin.nx, goal.pin.ny)) {
        var turn = at.dir === dirOf(-goal.pin.nx, -goal.pin.ny) ? 0 : TURN;
        var end = [];
        for (var n = at; n; n = n.prev) end.unshift({ x: xs[n.ix], y: ys[n.iy] });
        push(heap, { done: true, f: at.cost + turn, pts: end, from: at.start, to: goal });
      }
      for (var d = 0; d < 4; d++) {
        if (d === (at.dir + 2) % 4) continue;
        var x = at.ix + step[d][0];
        var y = at.iy + step[d][1];
        if (x < 0 || y < 0 || x >= xs.length || y >= ys.length) continue;
        var p = { x: xs[at.ix], y: ys[at.iy] };
        var q = { x: xs[x], y: ys[y] };
        if (blocked(p, q, rects)) continue;
        var cost = at.cost + Math.abs(q.x - p.x) + Math.abs(q.y - p.y) + (d === at.dir ? 0 : TURN);
        visit(x, y, d, cost, at, at.start);
      }
    }
    return null;
  }

  /** Drop the points that sit on a straight run. */
  function simplify(pts) {
    return pts.filter(function (p, i) {
      var a = pts[i - 1];
      var c = pts[i + 1];
      if (!a || !c) return true;
      return Math.abs((p.x - a.x) * (c.y - p.y) - (p.y - a.y) * (c.x - p.x)) > 0.5;
    });
  }

  /** Null when the curve is clear (or no way around exists); else { pts, p1, p2 } from pin to pin. */
  function route(a, b, boxes) {
    var others = nearby(a, b, boxes.filter(function (n) { return n !== a && n !== b; }));
    var ends = [a, b];
    var plain = global.GraphCanvas.wireBetween(a, b);
    var tight = others.map(function (n) { return inflate(n, 2); })
      .concat(ends.map(function (n) { return inflate(n, -1); }));
    if (!curveHits(plain.d, tight)) return null;
    var rects = others.map(function (n) { return inflate(n, PAD); })
      .concat(ends.map(function (n) { return inflate(n, END_PAD); }));
    var starts = ports(a, rects);
    var goals = ports(b, rects);
    var found = starts.length && goals.length ? search(starts, goals, rects) : null;
    if (!found) return null;
    var pts = simplify([found.from.pin].concat(found.pts, [found.to.pin]));
    return { pts: pts, p1: found.from.pin, p2: found.to.pin };
  }

  var NEAR = 6;
  var GAP = 8;
  var SHIFT = 10; // stays under PAD, so a moved wire never enters a box

  /**
   * Pull apart the square wires that run on top of each other. `wires` is [{ pts, fixed }]; fixed ones (curves,
   * tree trunks) keep their place and the others make room. Returns a new point list per wire.
   */
  function spread(wires) {
    var out = wires.map(function (w) { return w.pts.map(function (p) { return { x: p.x, y: p.y }; }); });
    ['x', 'y'].forEach(function (axis) {
      var other = axis === 'x' ? 'y' : 'x';
      var segs = [];
      wires.forEach(function (w, wi) {
        for (var i = 1; i < w.pts.length; i++) {
          var p = w.pts[i - 1];
          var q = w.pts[i];
          if (Math.abs(p[axis] - q[axis]) > 0.5) continue;
          var before = w.pts[i - 2] || p;
          var after = w.pts[i + 1] || q;
          segs.push({
            wire: wi, i: i, at: p[axis], fixed: !!w.fixed,
            lo: Math.min(p[other], q[other]), hi: Math.max(p[other], q[other]),
            side: before[axis] + after[axis],
          });
        }
      });
      segs.sort(function (s, t) { return s.at - t.at; });
      var groups = [];
      segs.forEach(function (s) {
        var mine = groups.filter(function (g) {
          return g.some(function (t) { return Math.abs(t.at - s.at) < NEAR && Math.min(t.hi, s.hi) - Math.max(t.lo, s.lo) > 4; });
        });
        var merged = [s];
        mine.forEach(function (g) {
          merged = g.concat(merged);
          groups.splice(groups.indexOf(g), 1);
        });
        groups.push(merged);
      });
      groups.forEach(function (g) {
        var free = g.filter(function (s) { return !s.fixed; }).sort(function (s, t) { return s.side - t.side || s.wire - t.wire; });
        var taken = g.length > free.length;
        if (!free.length || (free.length < 2 && !taken)) return;
        var step = Math.min(GAP, SHIFT * 2 / Math.max(1, free.length - 1));
        var centre = g.reduce(function (sum, s) { return sum + s.at; }, 0) / g.length;
        free.forEach(function (s, k) {
          // beside a fixed wire the slots alternate around it; alone they are centred
          var off = taken ? (k % 2 ? -1 : 1) * Math.min(SHIFT, GAP * (1 + (k >> 1))) : (k - (free.length - 1) / 2) * step;
          out[s.wire][s.i - 1][axis] = centre + off;
          out[s.wire][s.i][axis] = centre + off;
        });
      });
    });
    return out;
  }

  /** The short straight ends of a curved wire, as fixed wires for spread(). */
  function stubs(p1, p2) {
    return [p1, p2].map(function (p) {
      return { fixed: true, pts: [{ x: p.x, y: p.y }, { x: p.x + p.nx * STUB, y: p.y + p.ny * STUB }] };
    });
  }

  /** Path data of a routed wire whose points were possibly spread: { line, hit, arrow, tip }. */
  function draw(around, pts) {
    var GC = global.GraphCanvas;
    var end = pts[pts.length - 1];
    var tip = GC.arrowJoin({ x: end.x, y: end.y, nx: around.p2.nx, ny: around.p2.ny });
    return { line: GC.roundedPath(pts.slice(0, -1).concat([tip.base]), 10), hit: GC.roundedPath(pts, 10), arrow: tip.d, tip: tip };
  }

  global.GraphRoute = { route: route, crosses: crosses, spread: spread, stubs: stubs, draw: draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.GraphRoute;
})(typeof window !== 'undefined' ? window : this);
