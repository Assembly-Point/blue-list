/*
 * Role: on wide screens, turns the view tab strip into a resizable left panel under a top bar (logo button,
 * brand, search). Wraps ViewTabs.mount, so it loads right after view-tabs.js. Styles: side-nav.css.
 * Phones keep the tab strip. Exposes window.SideNav.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SideNav = api;
})(typeof window !== 'undefined' ? window : globalThis, function (global) {
  'use strict';

  var MIN = 180;
  var MAX = 420;
  var DEFAULT = 240;
  var WIDTH_KEY = 'tp-nav-width';
  var CLOSED_KEY = 'tp-nav-collapsed';

  function clampWidth(w) {
    var n = parseFloat(w);
    return isFinite(n) ? Math.round(Math.max(MIN, Math.min(MAX, n))) : DEFAULT;
  }

  // Dragging the edge closer to the window side than this folds the panel into the icon rail.
  var SNAP = 130;

  /** What a drag to `x` pixels means: folded (the stored width is kept) or open at that width. */
  function dragTo(x) {
    return x < SNAP ? { closed: true } : { closed: false, width: clampWidth(x) };
  }

  /** One arrow step from the current state; narrower than the minimum folds, wider unfolds. */
  function stepTo(closed, width, step) {
    if (closed) return step > 0 ? { closed: false, width: width } : { closed: true };
    if (step < 0 && width <= MIN) return { closed: true };
    return { closed: false, width: clampWidth(width + step) };
  }

  function read(key) {
    try { return global.localStorage.getItem(key); } catch (e) { return null; }
  }
  function save(key, v) {
    try { global.localStorage.setItem(key, String(v)); } catch (e) {}
  }

  /** The stored width and open state, applied to this document (also when another view changed them). */
  function apply() {
    var html = global.document.documentElement;
    html.style.setProperty('--sn-open-w', clampWidth(read(WIDTH_KEY)) + 'px');
    html.classList.toggle('sn-closed', read(CLOSED_KEY) === '1');
  }

  function el(tag, cls) {
    var n = global.document.createElement(tag);
    n.className = cls;
    return n;
  }
  function icon(name) {
    return el('i', 'ti ti-' + name);
  }

  function search() {
    var QF = global.QuickFind;
    if (QF && typeof QF.request === 'function') return QF.request();
    if (global.CommandPalette) global.CommandPalette.open();
  }

  function topBar() {
    var bar = el('header', 'sn-top');

    var menu = el('button', 'sn-menu');
    menu.type = 'button';
    menu.title = 'Réduire ou ouvrir le menu';
    menu.setAttribute('aria-label', menu.title);
    var logo = el('img', 'sn-logo');
    logo.src = (global.PriorityBrand && global.PriorityBrand.iconSvg) || './assets/icon.svg';
    logo.alt = '';
    menu.appendChild(logo);
    menu.addEventListener('click', function () {
      save(CLOSED_KEY, global.document.documentElement.classList.contains('sn-closed') ? '0' : '1');
      apply();
    });
    bar.appendChild(menu);

    var brand = el('span', 'sn-brand');
    brand.textContent = 'Blue List';
    bar.appendChild(brand);

    // Assistant and Réglages have nothing to search.
    if (global.QuickFind || global.CommandPalette) {
      var find = el('button', 'sn-search');
      find.type = 'button';
      find.appendChild(icon('search'));
      find.appendChild(global.document.createTextNode('Chercher'));
      var key = el('kbd', 'sn-key');
      key.textContent = 'Ctrl K';
      find.appendChild(key);
      find.addEventListener('click', search);
      bar.appendChild(find);
    }
    return bar;
  }

  /** Right edge of the panel: drag to resize, arrows from the keyboard, double-click for the default. */
  function grip() {
    var doc = global.document;
    var g = el('div', 'sn-grip');
    g.tabIndex = 0;
    g.setAttribute('role', 'separator');
    g.setAttribute('aria-orientation', 'vertical');
    g.setAttribute('aria-label', 'Largeur du menu');
    function set(next) {
      if (next.width) save(WIDTH_KEY, next.width);
      save(CLOSED_KEY, next.closed ? '1' : '0');
      apply();
    }
    g.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      doc.documentElement.classList.add('sn-resizing');
      g.setPointerCapture(e.pointerId);
      function move(ev) { set(dragTo(ev.clientX)); }
      function stop() {
        doc.documentElement.classList.remove('sn-resizing');
        g.removeEventListener('pointermove', move);
        g.removeEventListener('pointerup', stop);
        g.removeEventListener('pointercancel', stop);
      }
      g.addEventListener('pointermove', move);
      g.addEventListener('pointerup', stop);
      g.addEventListener('pointercancel', stop);
    });
    g.addEventListener('keydown', function (e) {
      var step = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0;
      if (!step) return;
      e.preventDefault();
      set(stepTo(read(CLOSED_KEY) === '1', clampWidth(read(WIDTH_KEY)), step));
    });
    g.addEventListener('dblclick', function () { set({ closed: false, width: DEFAULT }); });
    return g;
  }

  /* The account circle (work-sdk) stays top right: in the top bar on wide screens, else in the tab strip. */
  function placeAccount(container) {
    var chip = global.document.getElementById('wk-acct');
    var utils = container.querySelector('.vt-utils');
    var bar = global.document.querySelector('.sn-top');
    if (!chip || !utils || !bar || !global.matchMedia) return;
    var wide = global.matchMedia('(min-width: 761px)');
    var place = function () { (wide.matches ? bar : utils).appendChild(chip); };
    wide.addEventListener('change', place);
    place();
  }

  function decorate(container) {
    var doc = global.document;
    if (!container || !doc.body || doc.querySelector('.sn-top')) return;
    apply();
    doc.body.classList.add('has-side-nav');
    doc.body.appendChild(topBar());
    container.appendChild(grip());
    placeAccount(container);
    global.addEventListener('storage', function (e) {
      if (e.key === WIDTH_KEY || e.key === CLOSED_KEY) apply();
    });
  }

  var VT = global.ViewTabs;
  if (VT && VT.mount) {
    var mount = VT.mount;
    VT.mount = function (container, opts) {
      var nav = mount(container, opts);
      decorate(container);
      return nav;
    };
  }

  return { clampWidth: clampWidth, dragTo: dragTo, stepTo: stepTo, decorate: decorate };
});
