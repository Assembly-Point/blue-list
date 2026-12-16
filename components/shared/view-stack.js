/*
 * Role: instant view switching in the standalone app (/app, /work, /life). Every view is still its own page, but
 * once opened (or prefetched in the background) it stays alive in a full-screen frame, so switching tabs only
 * changes which frame is visible. The first page loaded owns the stack; the address bar follows the shown view.
 * Inside Trello, or without the Navigation API, pages navigate as before. Exposes window.ViewStack.
 */
(function (global) {
  'use strict';

  var PAGES = ['dashboard', 'gantt', 'table', 'kanban', 'mindmap', 'journey', 'docs', 'notes', 'performance', 'console', 'history', 'saves', 'statistics', 'entities', 'assistant', 'settings'];
  var FRAME_NAME = 'work-view';
  var REBUILD_MS = 1500;

  function pageOf(url) {
    var name = url.pathname.split('/').pop().replace(/\.html$/, '');
    return PAGES.indexOf(name) >= 0 ? name : '';
  }
  /** The address without ".html" (the Worker would answer it with a redirect first). */
  function clean(href) {
    var u = new URL(href, global.location.href);
    u.pathname = u.pathname.replace(/\.html$/, '');
    return u;
  }

  /** The stack of the page that owns the frames: this window's parent when this page is one of them. */
  function owner() {
    try {
      if (global.parent !== global && global.name === FRAME_NAME && global.parent.ViewStack) return global.parent.ViewStack;
    } catch (e) { /* cross-origin parent: Trello */ }
    return null;
  }

  /** Sends a move to another view to the stack instead of loading a new page. */
  function intercept(stack) {
    global.navigation.addEventListener('navigate', function (e) {
      if (!e.cancelable || e.navigationType !== 'push' || e.hashChange || e.destination.sameDocument || e.formData || e.downloadRequest) return;
      var to = clean(e.destination.url);
      var here = clean(global.location.href);
      if (to.origin !== here.origin || !pageOf(to) || pageOf(to) === pageOf(here)) return;
      e.preventDefault();
      stack.show(to.href);
    });
  }

  var doc = global.document;
  if (!doc || !global.navigation || !global.TrelloPowerUp || !global.TrelloPowerUp.__work) return;

  var above = owner();
  if (above) {
    global.ViewStack = above;
    intercept(above);
    // Filters and open items live in the URL: the address bar shows the visible view's.
    global.navigation.addEventListener('currententrychange', function () { above.mirror(global); });
    return;
  }
  if (global !== global.top || !pageOf(clean(global.location.href))) return;

  var entries = {};
  var active;
  var rebuildTimer = null;

  var first = clean(global.location.href);
  var host = { page: pageOf(first), href: first.href, frame: null, ready: true, stale: false };
  entries[host.page] = host;
  active = host;

  var style = doc.createElement('style');
  style.textContent =
    '.vs-frame{position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147481000;background:var(--tp-bg,#fff);visibility:hidden}' +
    'html[data-color-mode="dark"] .vs-frame{background:#1d2125}.vs-frame.is-on{visibility:visible}';
  doc.head.appendChild(style);

  /** Loads a view in a hidden frame. onReady runs once, when its tab strip is drawn (the skeleton shows then). */
  function load(href, onReady) {
    var frame = doc.createElement('iframe');
    frame.className = 'vs-frame';
    frame.name = FRAME_NAME;
    frame.title = 'view';
    var done = false;
    var poll = setInterval(function () {
      var d = frame.contentDocument;
      if (d && d.querySelector('.vt-tab')) finish();
    }, 50);
    function finish() {
      if (done) return;
      done = true;
      clearInterval(poll);
      onReady(frame);
    }
    frame.addEventListener('load', finish);
    frame.src = href;
    doc.body.appendChild(frame);
    return frame;
  }

  function winOf(entry) {
    return entry.frame ? entry.frame.contentWindow : global;
  }

  function reveal(entry) {
    Object.keys(entries).forEach(function (k) {
      var f = entries[k].frame;
      if (f) f.classList.toggle('is-on', entries[k] === entry);
    });
    var win = winOf(entry);
    try {
      var bar = win.document.querySelector('.vt-bar');
      if (bar) bar.classList.remove('is-leaving');
      var on = win.document.querySelector('.vt-tab.is-on');
      if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (win.document.title) doc.title = win.document.title;
      win.focus();
      win.dispatchEvent(new win.Event('viewstack:shown'));
    } catch (e) { /* still loading */ }
  }

  /** Replaces a view whose data changed with a fresh copy, unless the person is already using the old one. */
  function refresh(entry, done) {
    if (entry.loading) return;
    entry.loading = true;
    entry.stale = false;
    var shownAndUsed = false;
    var mark = function () { shownAndUsed = true; };
    var watched = active === entry ? winOf(entry) : null;
    if (watched) ['pointerdown', 'keydown', 'wheel'].forEach(function (n) { watched.addEventListener(n, mark, true); });
    load(entry.href, function (frame) {
      entry.loading = false;
      if (shownAndUsed) {
        frame.remove();
        entry.stale = true;
      } else {
        var old = entry.frame;
        entry.frame = frame;
        if (old) old.remove();
        if (active === entry) reveal(entry);
      }
      if (done) done();
    });
  }

  function rebuildStale() {
    var next = Object.keys(entries).map(function (k) { return entries[k]; }).filter(function (e) { return e.stale && !e.loading && e !== active; })[0];
    if (next) refresh(next, rebuildStale);
  }

  function open(entry, onReady) {
    entry.ready = false;
    entry.frame = load(entry.href, function () {
      entry.ready = true;
      if (onReady) onReady();
    });
  }

  function show(href, fromHistory) {
    var url = clean(href);
    var page = pageOf(url);
    if (!page) return global.location.assign(url.href);
    var entry = entries[page];
    var moved = entry && url.search && url.search !== new URL(entry.href).search;
    if (!entry) entry = entries[page] = { page: page, href: url.href, frame: null, stale: false };
    if (moved) {
      // Another card or subject on a view already open: it has to load again.
      if (entry.frame) entry.frame.remove();
      entry.frame = null;
      entry.href = url.href;
    }
    active = entry;
    if (!fromHistory && clean(global.location.href).href !== url.href) global.history.pushState({ vs: page }, '', url.href);
    if (!entry.frame && (entry !== host || moved)) {
      open(entry, function () { if (active === entry) reveal(entry); });
    } else if (entry.ready !== false) {
      reveal(entry);
      if (entry.stale) refresh(entry);
    } // else: still prefetching, its own onReady reveals it
    if (!entry.ready && entry.frame) waitFor(entry);
  }

  function waitFor(entry) {
    var timer = setInterval(function () {
      if (entry.ready || active !== entry) {
        clearInterval(timer);
        if (active === entry) reveal(entry);
      }
    }, 30);
  }

  /** A view wrote to the board: every other one is out of date. Writes made by a hidden view while it loads do not count. */
  global.__workOnWrite = function (writer) {
    var mine = Object.keys(entries).filter(function (k) {
      try { return winOf(entries[k]) === writer; } catch (e) { return false; }
    })[0];
    if (mine && entries[mine] !== active) return;
    Object.keys(entries).forEach(function (k) {
      if (entries[k] !== (mine ? active : null)) entries[k].stale = true;
    });
    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(rebuildStale, REBUILD_MS);
  };

  intercept({ show: show });
  global.addEventListener('popstate', function () {
    var url = clean(global.location.href);
    if (pageOf(url)) show(url.href, true);
  });

  global.ViewStack = {
    show: show,
    /** Draws the view in this window again, behind the old one so there is no blank. */
    reload: function (win) {
      Object.keys(entries).forEach(function (k) {
        var entry = entries[k];
        if (winOf(entry) !== win) return;
        entry.loading = false;
        refresh(entry);
      });
    },
    /** Called by a framed view when its own URL changes. */
    mirror: function (win) {
      if (!active.frame || active.frame.contentWindow !== win) return;
      var url = clean(win.location.href);
      if (pageOf(url) !== active.page) return;
      active.href = url.href;
      global.history.replaceState(global.history.state, '', url.href);
    },
    isShown: function (win) { return winOf(active) === win; },
  };

  /** Loads the other views one at a time, once this one is done. */
  function prefetch() {
    var saving = global.navigator.connection && global.navigator.connection.saveData;
    if (saving) return;
    var queue = PAGES.filter(function (p) { return !entries[p]; });
    (function next() {
      var page = queue.shift();
      if (!page) return;
      if (entries[page]) return next();
      var u = new URL(global.location.href);
      u.pathname = u.pathname.replace(/[^/]*$/, page);
      var entry = entries[page] = { page: page, href: u.href, frame: null, stale: false };
      open(entry, next);
    })();
  }
  if (doc.readyState === 'complete') setTimeout(prefetch, 800);
  else global.addEventListener('load', function () { setTimeout(prefetch, 800); });
})(typeof window !== 'undefined' ? window : this);
