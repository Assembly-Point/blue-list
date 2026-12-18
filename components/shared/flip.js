/*
 * Role: smooth reordering. A view that rebuilds a list or grid captures where its items are, rebuilds, then plays:
 * each item that moved glides from its old place to its new one (the FLIP technique, on the Web Animations API).
 * Items are matched by a key (a row id, a column key), so a rebuilt element still counts as the same item.
 * Exposes window.Flip.capture(root, group) / .play(root, group, snapshot) and the pure .shifts(); group = { selector, key(el) }.
 * Does nothing when the user asks for reduced motion, and skips items that are off screen both before and after.
 */
(function (global) {
  'use strict';

  var MS = 260;
  var EASING = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
  var MAX = 400;

  function still() {
    return !global.matchMedia || global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function box(r) { return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; }
  function inside(r, bounds) {
    return !bounds || (r.right > bounds.left && r.left < bounds.right && r.bottom > bounds.top && r.top < bounds.bottom);
  }

  /** What moved: for each key seen before and now, how far it must travel back to look unmoved. Pure, so testable. */
  function shifts(before, now, bounds) {
    var out = [];
    Object.keys(now).forEach(function (key) {
      var a = before[key];
      var b = now[key];
      if (!a || !b) return;
      var dx = a.left - b.left;
      var dy = a.top - b.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      if (!inside(a, bounds) && !inside(b, bounds)) return;
      out.push({ key: key, dx: dx, dy: dy });
    });
    return out;
  }

  function read(root, group) {
    var rects = {};
    var seen = {};
    var nodes = {};
    root.querySelectorAll(group.selector).forEach(function (el) {
      var key = group.key(el);
      if (key == null || seen[key]) return; // a duplicate key cannot be matched: leave it still
      seen[key] = true;
      var r = el.getBoundingClientRect();
      // Not displayed (hidden or folded): it has no place to glide from or to, so it simply appears or goes.
      if (!r.width && !r.height) return;
      rects[key] = box(r);
      nodes[key] = el;
    });
    return { rects: rects, nodes: nodes };
  }

  /** Remember where the items are now. Call before the rebuild. Returns null when there is nothing to animate. */
  function capture(root, group) {
    if (!root || !group || still()) return null;
    return { rects: read(root, group).rects };
  }

  /**
   * Glide every item that moved since capture() from where it was. Call after the rebuild.
   * opts.enter: items that were not there before (a folder just opened) fade in. Items that left cannot be animated.
   */
  function play(root, group, snapshot, opts) {
    if (!root || !snapshot || still()) return 0;
    var now = read(root, group);
    if (opts && opts.enter) {
      Object.keys(now.rects).forEach(function (key) {
        if (snapshot.rects[key] || !now.nodes[key].animate) return;
        now.nodes[key].animate([{ opacity: 0 }, { opacity: 1 }], { duration: MS, easing: EASING });
      });
    }
    var bounds = box(root.getBoundingClientRect());
    var list = shifts(snapshot.rects, now.rects, bounds);
    if (!list.length || list.length > MAX) return 0;
    list.forEach(function (s) {
      var el = now.nodes[s.key];
      if (!el.animate) return;
      el.animate(
        [{ transform: 'translate(' + s.dx + 'px, ' + s.dy + 'px)' }, { transform: 'translate(0, 0)' }],
        { duration: MS, easing: EASING }
      );
    });
    return list.length;
  }

  var api = { capture: capture, play: play, shifts: shifts, still: still, MS: MS };
  global.Flip = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
