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
  var KEYS_KEY = 'tp-show-shortcuts';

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
    html.classList.toggle('tp-hide-keys', read(KEYS_KEY) === '0');
  }

  /** Settings toggle: show the keyboard shortcut hints (on by default). */
  function setShowShortcuts(on) {
    save(KEYS_KEY, on ? '1' : '0');
    apply();
  }
  function showShortcuts() {
    return read(KEYS_KEY) !== '0';
  }

  function el(tag, cls) {
    var n = global.document.createElement(tag);
    n.className = cls;
    return n;
  }
  function icon(name) {
    return el('i', 'ti ti-' + name);
  }

  function topBar() {
    var bar = el('header', 'sn-top');

    var menu = el('a', 'sn-menu');
    var vt = global.ViewTabs;
    menu.href = vt && vt.hrefFor ? vt.hrefFor('./dashboard.html', global.location) : './dashboard.html';
    menu.title = 'Dashboard';
    menu.setAttribute('aria-label', menu.title);
    var logo = el('img', 'sn-logo');
    logo.src = (global.PriorityBrand && global.PriorityBrand.iconSvg) || './assets/icon.svg';
    logo.alt = '';
    menu.appendChild(logo);
    bar.appendChild(menu);

    // The name goes where the blueberry goes; one tab stop for both.
    var brand = el('a', 'sn-brand bl-word');
    brand.href = menu.href;
    brand.title = menu.title;
    brand.tabIndex = -1;
    brand.appendChild(global.document.createElement('em')).textContent = 'Blue';
    brand.appendChild(document.createTextNode(' List'));
    bar.appendChild(brand);
    // Back, forward, undo, redo and history sit top left, by the brand (placeActions fills it).
    bar.appendChild(el('div', 'sn-nav'));

    // Only on pages that load Quick Find (Réglages has its own search).
    if (global.QuickFind || global.CommandPalette) {
      var find = el('label', 'sn-search');
      find.appendChild(icon('search'));
      var field = el('input', 'sn-search-input');
      field.type = 'search';
      field.placeholder = 'Chercher';
      field.autocomplete = 'off';
      field.spellcheck = false;
      field.setAttribute('aria-label', 'Chercher');
      find.appendChild(field);
      // A chip while the shared search text narrows the page; its × clears the text everywhere. Hidden when empty.
      var scope = el('button', 'sn-scope');
      scope.type = 'button';
      scope.appendChild(icon('filter'));
      scope.appendChild(icon('x'));
      scope.hidden = true;
      scope.addEventListener('click', function () {
        if (global.SearchScope) global.SearchScope.set('', scope);
      });
      if (global.SearchScope) {
        var showScope = function (text) {
          scope.hidden = !text;
          scope.title = text ? 'Filtre actif : ' + text : '';
          scope.setAttribute('aria-label', 'Effacer le filtre');
        };
        showScope(global.SearchScope.get());
        global.SearchScope.subscribe(function (text) { showScope(text); });
      }
      find.appendChild(scope);
      var key = el('kbd', 'sn-key');
      key.textContent = 'Ctrl K';
      find.appendChild(key);
      // One search text for the app: it narrows this page, follows you to the next, and the list under the box adds more.
      if (global.SearchScope) global.SearchScope.bind(field);
      if (global.QuickFind && global.QuickFind.attachField) global.QuickFind.attachField(field, find);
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

  /** Top of the panel: opens the composer of this view, or goes to the Tableau and opens it there. */
  function newTaskButton() {
    var b = el('button', 'sn-new');
    b.type = 'button';
    b.title = 'Nouvelle tâche';
    b.setAttribute('aria-label', b.title);
    b.appendChild(icon('plus'));
    b.appendChild(global.document.createElement('span')).textContent = b.title;
    b.addEventListener('click', function () {
      var LK = global.LinearKeys;
      if (LK && LK.newCard && LK.newCard()) return;
      try { global.sessionStorage.setItem('bluelist.newcard', '1'); } catch (e) {}
      var vt = global.ViewTabs;
      global.location.href = vt && vt.hrefFor ? vt.hrefFor('./table.html', global.location) : './table.html';
    });
    return b;
  }

  /*
   * On wide screens the history buttons go top left, the isolation chip and the account circle (work-sdk)
   * top right; else all three stay in the tab strip.
   */
  function placeActions(container) {
    var doc = global.document;
    var utils = container.querySelector('.vt-utils');
    var bar = doc.querySelector('.sn-top');
    if (!utils || !bar || !global.matchMedia) return;
    var hist = utils.querySelector('.vt-hist');
    // The light / dark switch and its Dark Reader notice follow the account circle, top right on wide screens.
    var items = [utils.querySelector('.vt-iso'), utils.querySelector('.vt-dr'), utils.querySelector('.vt-theme'), doc.getElementById('wk-acct')].filter(Boolean);
    var nav = bar.querySelector('.sn-nav');
    var actions = el('div', 'sn-actions');
    bar.appendChild(actions);
    var wide = global.matchMedia('(min-width: 761px)');
    var place = function () {
      var host = wide.matches ? actions : utils;
      if (hist) {
        if (wide.matches) nav.appendChild(hist);
        else utils.insertBefore(hist, utils.firstChild);
      }
      items.forEach(function (item) { host.appendChild(item); });
    };
    wide.addEventListener('change', place);
    place();
  }

  /** Right, bottom and top panels get the same resize and fold handles (panel-resize.js, loaded once). */
  function loadPanelResize(doc) {
    if (global.PanelResize || doc.getElementById('pr-script')) return;
    var css = doc.createElement('link');
    css.rel = 'stylesheet';
    css.href = './components/shared/panel-resize.css';
    doc.head.appendChild(css);
    var js = doc.createElement('script');
    js.id = 'pr-script';
    js.src = './components/shared/panel-resize.js';
    doc.body.appendChild(js);
  }

  function decorate(container) {
    var doc = global.document;
    if (!container || !doc.body || doc.querySelector('.sn-top')) return;
    apply();
    loadPanelResize(doc);
    doc.body.classList.add('has-side-nav');
    doc.body.appendChild(topBar());
    container.insertBefore(newTaskButton(), container.firstChild);
    container.appendChild(grip());
    placeActions(container);
    global.addEventListener('storage', function (e) {
      if (e.key === WIDTH_KEY || e.key === CLOSED_KEY || e.key === KEYS_KEY) apply();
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

  return { clampWidth: clampWidth, dragTo: dragTo, stepTo: stepTo, decorate: decorate, setShowShortcuts: setShowShortcuts, showShortcuts: showShortcuts };
});
