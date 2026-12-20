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

  /** Landscape phone: short and touch. Same query as the short-screen rules in mobile-nav.css and assistant-dock.css. */
  var SHORT_TOUCH = '(max-height: 500px) and (pointer: coarse)';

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
    // A landscape phone wider than 761 px gets the side panel too: there it starts as the icon rail, so the view
    // keeps its width. The person's own open or closed choice always wins.
    var stored = read(CLOSED_KEY);
    var shortTouch = !!(global.matchMedia && global.matchMedia(SHORT_TOUCH).matches);
    html.classList.toggle('sn-closed', stored === '1' || (stored == null && shortTouch));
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
    // Top centre: the task in hand and its points (focus-bar.js, loaded below).
    bar.appendChild(el('div', 'sn-focus'));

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
    } else if (!global.__snFindKey) {
      // A page with its own main search bar (Notes, Réglages) gets no second field: Ctrl+K goes to that bar.
      global.__snFindKey = true;
      global.document.addEventListener('keydown', function (e) {
        if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || String(e.key).toLowerCase() !== 'k' || e.defaultPrevented) return;
        var own = global.document.querySelector('.k-search, #settingsSearch');
        if (!own || !own.offsetParent) return;
        e.preventDefault();
        own.focus();
        if (own.select) own.select();
      });
    }
    return bar;
  }

  // Page blocks the search lines up with (left and right edges). Views without one keep the full page width.
  var CONTENT_SELECTOR = '.td-widget';

  /** Horizontal extent of the visible content blocks, or null when the page has none. */
  function contentSpan(doc) {
    var left = Infinity;
    var right = -Infinity;
    doc.querySelectorAll(CONTENT_SELECTOR).forEach(function (n) {
      var r = n.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      left = Math.min(left, r.left);
      right = Math.max(right, r.right);
    });
    return right > left ? { left: left, right: right } : null;
  }

  /** The search follows the page content: same left and right edges, never over the buttons beside it. */
  function alignFind(bar, find) {
    var nav = bar.querySelector('.sn-nav');
    var actions = bar.querySelector('.sn-actions');
    var focusBar = bar.querySelector('.sn-focus');
    var hasFocus = !!(focusBar && focusBar.offsetWidth);
    var span = contentSpan(global.document);
    // With the focus bar in the middle, a page without content blocks still needs a right edge.
    if (!span && hasFocus) span = { left: -Infinity, right: Infinity };
    var want = { flex: '', width: '', marginLeft: '', marginRight: '' };
    if (span && nav) {
      var gap = 8;
      // Where the box would start with no margin of its own (after the nav buttons and the bar's gap).
      var minLeft = find.getBoundingClientRect().left - (parseFloat(global.getComputedStyle(find).marginLeft) || 0);
      // From the bar's edge, not the buttons' position: they move when the search changes width.
      var maxRight = bar.getBoundingClientRect().right - 12 - (actions ? actions.offsetWidth : 0) - gap;
      // Never under the focus bar in the middle.
      if (hasFocus) maxRight = Math.min(maxRight, focusBar.getBoundingClientRect().left - gap * 2);
      var left = Math.max(span.left, minLeft);
      var right = Math.min(span.right, maxRight);
      if (right - left >= 160) {
        want = { flex: 'none', width: Math.round(right - left) + 'px', marginLeft: Math.round(left - minLeft) + 'px', marginRight: '0px' };
      } else if (hasFocus) {
        // Little room: the search keeps the space up to the bar, from where it starts.
        want = { flex: 'none', width: Math.max(44, Math.round(maxRight - minLeft)) + 'px', marginLeft: '0px', marginRight: '0px' };
      }
    }
    // Write only what changed: the observer below watches the page, and an equal write must not wake it.
    Object.keys(want).forEach(function (k) {
      if (find.style[k] !== want[k]) find.style[k] = want[k];
    });
  }

  /** Re-measures when the window, the page or a card changes size or place (cards can be dragged and resized). */
  function followContent(bar) {
    var doc = global.document;
    var find = bar.querySelector('.sn-search');
    if (!find) return;
    var queued = false;
    var run = function () {
      queued = false;
      alignFind(bar, find);
    };
    var schedule = function () {
      if (queued) return;
      queued = true;
      (global.requestAnimationFrame || global.setTimeout)(run);
    };
    global.addEventListener('resize', schedule);
    global.addEventListener('storage', schedule);
    if (global.MutationObserver) {
      var watch = new global.MutationObserver(schedule);
      watch.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
      watch.observe(doc.documentElement, { attributes: true, attributeFilter: ['style', 'class'] }); // panel width and fold
    }
    if (global.ResizeObserver) {
      var board = doc.querySelector('.td-board');
      if (board) new global.ResizeObserver(schedule).observe(board);
    }
    schedule();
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

  /*
   * On wide screens the view's own toolbar (.pt-bar, page-toolbar.js) moves up into the top bar, so the two
   * stacked rows become one. Its duplicate search box is hidden: the top bar's search drives the same shared text
   * (SearchScope). On a phone the toolbar goes back to its view.
   */
  function hoistToolbar(top) {
    var doc = global.document;
    if (!top || !global.matchMedia) return;
    // Below this the row has no room for the tools beside the brand, the search and the focus bar: they stay in their view.
    var wide = global.matchMedia('(min-width: 1100px)');
    var anchor = top.querySelector('.sn-actions');
    var busy = false;
    var sync = function () {
      if (busy) return;
      busy = true;
      try {
        var bars = doc.querySelectorAll('.pt-bar');
        Array.prototype.forEach.call(bars, function (bar) {
          if (wide.matches && !bar.classList.contains('pt-bar--top')) {
            bar.__snHome = bar.parentNode;
            bar.__snNext = bar.nextSibling;
            bar.classList.add('pt-bar--top');
            top.insertBefore(bar, anchor);
          } else if (!wide.matches && bar.classList.contains('pt-bar--top') && bar.__snHome && bar.__snHome.isConnected) {
            bar.classList.remove('pt-bar--top');
            bar.__snHome.insertBefore(bar, bar.__snNext && bar.__snNext.parentNode === bar.__snHome ? bar.__snNext : null);
          }
        });
        top.classList.toggle('sn-has-tools', !!top.querySelector('.pt-bar'));
      } finally { busy = false; }
    };
    if (global.MutationObserver) new global.MutationObserver(sync).observe(doc.body, { childList: true, subtree: true });
    wide.addEventListener('change', sync);
    sync();
  }

  /** Right, bottom and top panels get the same resize and fold handles (panel-resize.js, loaded once). */
  /** A file loaded from here carries the deploy's version (?v=), like the page's own tags: no stale copy after a deploy. */
  function built(url) {
    var B = global.PriorityBrand;
    return B && typeof B.withBuild === 'function' ? B.withBuild(url) : url;
  }

  function loadPanelResize(doc) {
    if (global.PanelResize || doc.getElementById('pr-script')) return;
    var css = doc.createElement('link');
    css.rel = 'stylesheet';
    css.href = built('./components/shared/panel-resize.css');
    doc.head.appendChild(css);
    var js = doc.createElement('script');
    js.id = 'pr-script';
    js.src = built('./components/shared/panel-resize.js');
    doc.body.appendChild(js);
  }

  /** Shows the search box again: it stays invisible (but keeps its place) until the focus bar has taken its width. */
  function revealSearch() {
    var top = global.document.querySelector('.sn-top');
    if (top) top.classList.remove('sn-pending');
  }

  /** The focus bar (top centre): its model, then the bar, once per page. */
  function loadFocusBar(doc, container) {
    var slot = doc.querySelector('.sn-focus');
    if (!slot) return;
    var mount = function () {
      global.FocusBar.mount(slot);
      placeFocusBar(doc, container, slot);
      // The search was waiting for the bar's width: two frames later followContent has aligned it.
      var raf = global.requestAnimationFrame || function (fn) { global.setTimeout(fn, 16); };
      raf(function () { raf(revealSearch); });
    };
    if (global.FocusBar) { mount(); return; }
    if (doc.getElementById('fb-script')) return;
    var css = doc.createElement('link');
    css.rel = 'stylesheet';
    css.href = built('./components/shared/focus-bar.css');
    doc.head.appendChild(css);
    // A page (the Table) may already hold the model, which it needs for its own columns.
    var loadBar = function () {
      var js = doc.createElement('script');
      js.id = 'fb-script';
      js.src = built('./components/shared/focus-bar.js');
      js.onload = function () { if (global.FocusBar) mount(); };
      doc.body.appendChild(js);
    };
    if (global.FocusBarModel) { loadBar(); return; }
    var model = doc.createElement('script');
    model.src = built('./components/shared/focus-bar-model.js');
    model.onload = loadBar;
    doc.body.appendChild(model);
  }

  /** Phones have no top bar: the focus bar moves into the view's header, before its buttons on the right. */
  function placeFocusBar(doc, container, slot) {
    var bar = slot.querySelector('.fb');
    if (!bar || !global.matchMedia) return;
    var phoneSlot = el('div', 'vt-focus');
    var wide = global.matchMedia('(min-width: 761px)');
    var place = function () {
      if (wide.matches) {
        slot.appendChild(bar);
        if (phoneSlot.parentNode) phoneSlot.parentNode.removeChild(phoneSlot);
        return;
      }
      var utils = container.querySelector('.vt-utils');
      if (utils) container.insertBefore(phoneSlot, utils);
      else container.appendChild(phoneSlot);
      phoneSlot.appendChild(bar);
    };
    wide.addEventListener('change', place);
    place();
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
    // Without this the search is drawn at full width, then shrinks when the focus bar (loaded after first paint) appears.
    var topBarEl = doc.querySelector('.sn-top');
    if (topBarEl) topBarEl.classList.add('sn-pending');
    global.setTimeout(revealSearch, 2000); // never stay hidden if the focus bar cannot load
    loadFocusBar(doc, container);
    followContent(topBarEl);
    hoistToolbar(topBarEl);
    global.addEventListener('storage', function (e) {
      if (e.key === WIDTH_KEY || e.key === CLOSED_KEY || e.key === KEYS_KEY) apply();
    });
    // Turning the phone changes the short-screen default (icon rail in landscape).
    var shortTouch = global.matchMedia && global.matchMedia(SHORT_TOUCH);
    if (shortTouch && typeof shortTouch.addEventListener === 'function') shortTouch.addEventListener('change', apply);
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
