/* Three-axis diagram of the Priorité row (TriageAxes): Impact, Urgence and Facilité as a triangle.
 * Drag a corner (or click along an axis, or use the arrow keys) to change that axis; the priority is computed from the three.
 *
 *   TriageAxes.create({
 *     axes: [{ key, label, steps, value, text(v) }, …3],   // value: 0..steps, text(v): the label shown for it
 *     onCommit(index, value),                              // once per change, when the drag ends
 *   }) -> { el, set(index, value) }
 */
(function (global) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var W = 290, H = 196, CX = 145, CY = 116, R = 76, FLOOR = 0.1; // FLOOR: a zero still has a corner you can grab
  var ANGLES = [-90, 30, 150].map(function (d) { return (d * Math.PI) / 180; });

  function s(tag, attrs, parent) {
    var el = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(el);
    return el;
  }

  function frac(v, steps) { return FLOOR + (1 - FLOOR) * (v / steps); }
  function at(i, f) { return [CX + Math.cos(ANGLES[i]) * R * f, CY + Math.sin(ANGLES[i]) * R * f]; }

  function create(spec) {
    var axes = spec.axes;
    var vals = axes.map(function (a) { return a.value; });
    var svg = s('svg', { class: 'tri-axes', viewBox: '0 0 ' + W + ' ' + H, role: 'group', 'aria-label': 'Impact, urgence et facilité' });

    [0.5, 1].forEach(function (g) {
      s('polygon', { class: 'tri-axes-grid', points: axes.map(function (_, i) { return at(i, g).join(','); }).join(' ') }, svg);
    });
    var shape = s('polygon', { class: 'tri-axes-shape' }, svg);
    var parts = axes.map(function (a, i) {
      var tip = at(i, 1);
      s('line', { class: 'tri-axes-line', x1: CX, y1: CY, x2: tip[0], y2: tip[1] }, svg);
      var hit = s('line', { class: 'tri-axes-hit', x1: CX, y1: CY, x2: tip[0], y2: tip[1] }, svg);
      var label = s('text', { class: 'tri-axes-t', 'text-anchor': 'middle', x: tip[0], y: i === 0 ? 16 : tip[1] + 24 }, svg);
      var dot = s('circle', { class: 'tri-axes-dot', r: 7, tabindex: 0, role: 'slider', 'aria-label': a.label, 'aria-valuemin': 0, 'aria-valuemax': a.steps }, svg);
      return { hit: hit, label: label, dot: dot };
    });

    function paint() {
      shape.setAttribute('points', axes.map(function (a, i) { return at(i, frac(vals[i], a.steps)).join(','); }).join(' '));
      axes.forEach(function (a, i) {
        var p = at(i, frac(vals[i], a.steps));
        parts[i].dot.setAttribute('cx', p[0]);
        parts[i].dot.setAttribute('cy', p[1]);
        parts[i].dot.setAttribute('aria-valuenow', vals[i]);
        parts[i].dot.setAttribute('aria-valuetext', a.text(vals[i]));
        parts[i].label.textContent = '';
        s('tspan', {}, parts[i].label).textContent = a.label + ' ';
        var v = s('tspan', { class: 'tri-axes-v' }, parts[i].label);
        v.textContent = a.text(vals[i]);
      });
    }

    // The pointer's place along axis i, as a whole step.
    function valueAt(i, ev) {
      var m = svg.getScreenCTM();
      if (!m) return vals[i];
      var pt = svg.createSVGPoint();
      pt.x = ev.clientX;
      pt.y = ev.clientY;
      var p = pt.matrixTransform(m.inverse());
      var along = ((p.x - CX) * Math.cos(ANGLES[i]) + (p.y - CY) * Math.sin(ANGLES[i])) / R;
      var f = Math.min(1, Math.max(0, (along - FLOOR) / (1 - FLOOR)));
      return Math.round(f * axes[i].steps);
    }

    parts.forEach(function (part, i) {
      var from = null;
      function down(e) {
        if (e.button != null && e.button !== 0) return;
        e.preventDefault();
        from = vals[i];
        part.dot.focus({ preventScroll: true });
        part.dot.setPointerCapture ? part.dot.setPointerCapture(e.pointerId) : null;
        move(e);
      }
      function move(e) {
        if (from == null) return;
        var v = valueAt(i, e);
        if (v !== vals[i]) { vals[i] = v; paint(); }
      }
      function up() {
        if (from == null) return;
        var changed = vals[i] !== from;
        from = null;
        if (changed) spec.onCommit(i, vals[i]);
      }
      part.dot.addEventListener('pointerdown', down);
      part.hit.addEventListener('pointerdown', down);
      part.dot.addEventListener('pointermove', move);
      part.dot.addEventListener('pointerup', up);
      part.dot.addEventListener('pointercancel', up);
      part.dot.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        e.stopPropagation();
        var v = Math.min(axes[i].steps, Math.max(0, vals[i] + d));
        if (v === vals[i]) return;
        vals[i] = v;
        paint();
        spec.onCommit(i, v);
      });
    });

    paint();
    return {
      el: svg,
      set: function (i, v) { if (vals[i] !== v) { vals[i] = v; paint(); } },
    };
  }

  global.TriageAxes = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
