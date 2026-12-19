/*
 * Role: pull down at the top of a page to reload it, on touch screens, like Facebook. The views scroll inside their
 * own boxes and the page itself never overscrolls (view-shell.css), so the browser's own gesture never starts.
 * The pull counts only when everything under the finger is already at its top, and never on a surface that uses the
 * drag itself (Mindmap, Parcours, sliders: touch-action none), while a field is being typed in, or under an open panel.
 * Pending writes are safe: work-saves.js keeps them on the device and sends them after the reload.
 * Styles: mobile-nav.css. Exposes window.PullRefresh.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PullRefresh = api;
})(typeof window !== 'undefined' ? window : globalThis, function (global) {
  'use strict';

  var TRIGGER = 64; // px the disc travels before letting go reloads
  var MAX = 96;
  var SLOP = 10; // px before the gesture is read as a pull, a scroll or a swipe

  /** How far the disc follows the finger: slower and slower, never past MAX. */
  function travel(dy) {
    return dy <= 0 ? 0 : Math.round(MAX * (1 - Math.exp(-dy / 130)));
  }

  /** 'wait' under the slop, 'pull' for a clear downward move, else 'no'. */
  function intent(dx, dy) {
    if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return 'wait';
    return dy > 0 && dy > Math.abs(dx) * 1.5 ? 'pull' : 'no';
  }

  var BLOCK = 'input[type="range"], canvas, .mn-bar, .mn-sheet, .ad-dock, .agent-composer--dock, ' +
    '[role="dialog"], [role="menu"], [role="slider"], .tp-context-menu, .wk-backdrop, .tf-panel, .kb-detail, .k-shade, .k-composer.is-open';

  /** True when a pull that starts on `el` has nothing left to scroll up and nothing else that wants the drag. */
  function canStart(el) {
    if (!el || !el.closest || el.closest(BLOCK)) return false;
    var a = global.document.activeElement;
    if (a && a.matches && a.matches('input, textarea, [contenteditable="true"]')) return false; // writing: keep the text on screen
    for (var n = el; n && n !== global.document.documentElement; n = n.parentElement) {
      if (n.scrollTop > 0) return false;
      if (/^(?:none|pan-x)$/.test(global.getComputedStyle(n).touchAction)) return false;
    }
    return (global.scrollY || 0) <= 0;
  }

  function mount() {
    var doc = global.document;
    if (!doc || !doc.body || doc.querySelector('.pr-disc')) return;
    var disc = doc.createElement('div');
    disc.className = 'pr-disc';
    disc.setAttribute('role', 'status');
    disc.setAttribute('aria-label', '');
    var icon = doc.createElement('i');
    icon.className = 'ti ti-refresh';
    icon.setAttribute('aria-hidden', 'true');
    disc.appendChild(icon);
    doc.body.appendChild(disc);

    var start = null;
    var pulling = false;
    var dist = 0;
    var loading = false;

    function draw(px) {
      dist = px;
      disc.style.transform = 'translate(-50%, ' + px + 'px)';
      disc.style.opacity = String(Math.min(1, px / (TRIGGER * 0.6)));
      icon.style.transform = 'rotate(' + px * 3 + 'deg)';
      disc.classList.toggle('is-ready', px >= TRIGGER);
    }
    function settle() {
      start = null;
      pulling = false;
      disc.classList.remove('is-pulling');
      draw(0);
    }

    doc.addEventListener('touchstart', function (e) {
      if (loading) return;
      if (e.touches.length !== 1 || !canStart(e.target)) { if (pulling) settle(); start = null; return; }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    doc.addEventListener('touchmove', function (e) {
      if (!start || loading) return;
      var dx = e.touches[0].clientX - start.x;
      var dy = e.touches[0].clientY - start.y;
      if (!pulling) {
        // Another handler took this move (a card being dragged).
        var how = e.defaultPrevented ? 'no' : intent(dx, dy);
        if (how === 'no') start = null;
        if (how !== 'pull') return;
        pulling = true;
        disc.classList.add('is-pulling');
      }
      if (e.cancelable) e.preventDefault();
      draw(travel(dy - SLOP));
    }, { passive: false });
    doc.addEventListener('touchend', function () {
      if (!pulling || loading) { start = null; return; }
      if (dist < TRIGGER) { settle(); return; }
      loading = true;
      disc.classList.remove('is-pulling');
      disc.classList.add('is-loading');
      disc.setAttribute('aria-label', 'Actualisation…');
      draw(TRIGGER);
      icon.style.transform = '';
      global.setTimeout(function () { global.location.reload(); }, 150);
    });
    doc.addEventListener('touchcancel', function () { if (!loading) settle(); });
  }

  if (global.document && global.matchMedia && global.matchMedia('(pointer: coarse)').matches) {
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', mount);
    else mount();
  }

  return { travel: travel, intent: intent, TRIGGER: TRIGGER };
});
