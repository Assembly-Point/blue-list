/*
 * Role: instant view switching in the standalone app (/app, /work, /life). Every view is still its own page, but
 * once opened it stays alive in a full-screen frame, so switching tabs only
 * changes which frame is visible. The first page loaded owns the stack; the address bar follows the shown view.
 * Inside Trello, or without the Navigation API, pages navigate as before. Exposes window.ViewStack.
 */
(function (global) {
  'use strict';

  var PAGES = ['dashboard', 'gantt', 'table', 'kanban', 'mindmap', 'journey', 'calendar', 'docs', 'drive', 'notes', 'performance', 'console', 'history', 'statistics', 'automations', 'entities', 'about', 'assistant', 'settings'];
  var FRAME_NAME = 'work-view';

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

  /** Runs `go` for the address of another view the pointer rests on, or presses. */
  function onIntent(go) {
    var timer = null;
    function aim(e, wait) {
      var a = e.target && e.target.closest && e.target.closest('a[href]');
      clearTimeout(timer);
      if (!a) return;
      var to = clean(a.href);
      var here = clean(global.location.href);
      if (to.origin !== here.origin || !pageOf(to) || pageOf(to) === pageOf(here)) return;
      timer = setTimeout(function () { go(to.href); }, wait);
    }
    global.document.addEventListener('pointerover', function (e) { aim(e, 80); }, { passive: true });
    global.document.addEventListener('pointerdown', function (e) { aim(e, 0); }, { passive: true, capture: true });
  }

  /** Inside Trello each view is a new page: fetch the pointed one's files ahead, so the click only has to run them. */
  function prefetch() {
    var seen = {};
    onIntent(function (href) {
      var page = pageOf(new URL(href));
      if (seen[page]) return;
      seen[page] = true;
      global.fetch(href).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
        (html.match(/components\/b\/\w+\.(?:js|css)/g) || []).forEach(function (file) {
          var url = new URL('./' + file, href).href;
          if (doc.querySelector('[href="' + url + '"]')) return;
          var link = doc.createElement('link');
          link.rel = 'prefetch';
          link.href = url;
          doc.head.appendChild(link);
        });
      }).catch(function () { seen[page] = false; });
    });
  }

  /** A view kept hidden in a frame never takes focus: its focus calls do nothing until it is shown (an inert frame still lets script move the page's focus). */
  function guardFocus(stack) {
    function hidden() { return !stack.isShown(global); }
    [global.HTMLElement, global.SVGElement].forEach(function (C) {
      if (!C || !C.prototype || !C.prototype.focus) return;
      var focus = C.prototype.focus;
      C.prototype.focus = function () { return hidden() ? undefined : focus.apply(this, arguments); };
    });
    var winFocus = global.focus;
    global.focus = function () { return hidden() ? undefined : winFocus.apply(this, arguments); };
  }

  var doc = global.document;
  if (!doc) return;
  if (!global.TrelloPowerUp || !global.TrelloPowerUp.__work) {
    if (global.TrelloPowerUp && global.fetch) prefetch();
    return;
  }
  if (!global.navigation) return;

  var above = owner();
  if (above) {
    global.ViewStack = above;
    guardFocus(above);
    intercept(above);
    onIntent(above.preload);
    // Filters and open items live in the URL: the address bar shows the visible view's.
    global.navigation.addEventListener('currententrychange', function () { above.mirror(global); });
    return;
  }
  if (global !== global.top || !pageOf(clean(global.location.href))) return;

  var entries = {};
  var active;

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
    // A hidden view must never take focus or Tab stops: it is inert until it is shown.
    frame.inert = true;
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
      if (!f) return;
      f.classList.toggle('is-on', entries[k] === entry);
      f.inert = entries[k] !== entry;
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
  function refresh(entry) {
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
    });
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
    } // else: still loading, its own onReady reveals it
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

  /** A view wrote to the board: every other one is out of date and is drawn again when next shown. Writes made by a hidden view while it loads do not count. */
  global.__workOnWrite = function (writer) {
    var mine = Object.keys(entries).filter(function (k) {
      try { return winOf(entries[k]) === writer; } catch (e) { return false; }
    })[0];
    if (mine && entries[mine] !== active) return;
    Object.keys(entries).forEach(function (k) {
      if (entries[k] !== (mine ? active : null)) entries[k].stale = true;
    });
  };

  /** Loads a view in the background, so showing it later is instant. */
  function preload(href, onReady) {
    var url = clean(href);
    var page = pageOf(url);
    if (!page || entries[page]) return onReady && onReady();
    open(entries[page] = { page: page, href: url.href, frame: null, stale: false }, onReady);
  }

  /** Once this page is quiet, the most used views are loaded one after the other (not on phones or small machines). */
  function warm() {
    var nav = global.navigator;
    if (global.innerWidth <= 760 || nav.deviceMemory < 4 || (nav.connection && nav.connection.saveData)) return;
    var queue = ['dashboard', 'table', 'gantt', 'kanban'].filter(function (p) { return p !== host.page; });
    var idle = global.requestIdleCallback || function (f) { global.setTimeout(f, 200); };
    (function next() {
      var page = queue.shift();
      if (!page) return;
      var url = new URL(page, global.location.href);
      url.search = global.location.search.replace(/([?&])section=[^&]*&?/, '$1').replace(/[?&]$/, '');
      idle(function () { preload(url.href, next); });
    })();
  }

  intercept({ show: show });
  // Last defence: if focus still lands in a frame that is not shown, give it back to the one that is.
  doc.addEventListener('focusin', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'IFRAME' || t.className.indexOf('vs-frame') < 0 || t.classList.contains('is-on')) return;
    global.setTimeout(function () {
      if (doc.activeElement !== t) return;
      if (active.frame) active.frame.contentWindow.focus();
      else if (lastTop && lastTop.isConnected) lastTop.focus();
    }, 0);
  });
  var lastTop = null;
  doc.addEventListener('focusin', function (e) { if (e.target && e.target.tagName !== 'IFRAME') lastTop = e.target; });
  onIntent(preload);
  if (doc.readyState === 'complete') global.setTimeout(warm, 1500);
  else global.addEventListener('load', function () { global.setTimeout(warm, 1500); });
  global.addEventListener('popstate', function () {
    var url = clean(global.location.href);
    if (pageOf(url)) show(url.href, true);
  });

  global.ViewStack = {
    show: show,
    preload: preload,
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
})(typeof window !== 'undefined' ? window : this);
