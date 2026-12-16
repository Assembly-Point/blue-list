/*
 * Role: on wide screens, turns the view tab strip into a resizable left panel under a top bar (menu button,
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
    menu.appendChild(icon('menu-2'));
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
    function set(w) {
      save(WIDTH_KEY, clampWidth(w));
      apply();
    }
    g.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      doc.documentElement.classList.add('sn-resizing');
      g.setPointerCapture(e.pointerId);
      function move(ev) { set(ev.clientX); }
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
      set(clampWidth(read(WIDTH_KEY)) + step);
    });
    g.addEventListener('dblclick', function () { set(DEFAULT); });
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

  return { clampWidth: clampWidth, decorate: decorate };
});
