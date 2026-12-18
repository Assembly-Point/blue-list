/*
 * Role: back, forward, undo, redo, history and share buttons in the tab strip of every page. Undo, redo and history act on
 * the page's HistoryPanel; records none of its own gets auto-history.js (standalone app). Exposes window.NavTools.
 */
(function (global) {
  'use strict';

  function topWindow() {
    try {
      void global.top.document;
      return global.top;
    } catch (e) {
      return global;
    }
  }

  /** Pages with no history of their own: load the shared recorder (auto-history.js). */
  var AUTO = ['dashboard', 'calendar', 'journey', 'notes', 'entities', 'assistant', 'settings'];
  function autoHistory() {
    var doc = global.document;
    var page = String((global.location && global.location.pathname) || '').split('/').pop().replace(/\.html$/, '');
    if (!global.__WORK__ || AUTO.indexOf(page) < 0) return;
    function add(tag, attrs, done) {
      var el = doc.createElement(tag);
      Object.keys(attrs).forEach(function (k) { el[k] = attrs[k]; });
      if (done) el.onload = done;
      doc.head.appendChild(el);
    }
    function recorder() { add('script', { src: './components/shared/auto-history.js' }); }
    add('link', { rel: 'stylesheet', href: './components/shared/history-panel.css' });
    if (global.HistoryPanel) recorder();
    else add('script', { src: './components/shared/history-panel.js' }, recorder);
  }

  function mount(parent) {
    autoHistory();
    var doc = global.document;
    var top = topWindow();
    var box = doc.createElement('div');
    box.className = 'vt-hist';

    function button(name, icon, label, withText, run) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'vt-hist-btn';
      b.title = label;
      b.setAttribute('aria-label', label);
      b.setAttribute('data-nav', name);
      var i = doc.createElement('i');
      i.className = 'ti ti-' + icon;
      b.appendChild(i);
      if (withText) {
        var text = doc.createElement('span');
        text.textContent = label;
        b.appendChild(text);
      }
      b.addEventListener('click', run);
      box.appendChild(b);
      return b;
    }
    function panel() {
      return global.HistoryPanel && global.HistoryPanel.current;
    }

    var back = button('back', 'chevron-left', 'Précédent', false, function () { top.history.back(); });
    var next = button('forward', 'chevron-right', 'Suivant', false, function () { top.history.forward(); });
    var undo = button('undo', 'arrow-back-up', 'Annuler', true, function () { if (panel()) panel().undoLast(); });
    var redo = button('redo', 'arrow-forward-up', 'Rétablir', true, function () { if (panel()) panel().redoLast(); });
    var history = button('history', 'history', 'Historique', true, function () { if (panel()) panel().toggleDrawer(); });
    // Public progress links (share-dialog.js), on the pages that load the board.
    var SD = global.ShareDialog;
    if (SD && SD.available()) {
      button('share', 'share', 'Partager l’avancement', false, function () { SD.open(); });
      // Keeps the board's public links current, quietly and at most every 10 min.
      global.setTimeout(function () { SD.autoSync().catch(function () {}); }, 8000);
    }

    function sync() {
      var p = panel();
      var nav = top.navigation;
      back.disabled = nav ? !nav.canGoBack : false;
      next.disabled = nav ? !nav.canGoForward : false;
      undo.disabled = !p || !p.canUndo();
      redo.disabled = !p || !p.canRedo();
      history.disabled = !p;
    }
    doc.addEventListener('historypanel:change', sync);
    global.addEventListener('viewstack:shown', sync);
    global.addEventListener('popstate', sync);
    // Another view moves the shared address history without telling this one.
    setInterval(sync, 1000);
    sync();

    parent.insertBefore(box, parent.firstChild);
    return box;
  }

  /** Undo, redo and history leave the tab strip for the view's toolbar (page-toolbar.js). One cached node, so redraws keep it. */
  var group = null;
  function historyGroup() {
    var doc = global.document;
    // Wide screens keep all five together, top left in the app bar (side-nav.js).
    if (doc.querySelector('.sn-top') && global.matchMedia('(min-width: 761px)').matches) return null;
    if (group) return group;
    var moved = doc.querySelectorAll('.vt-hist [data-nav="undo"], .vt-hist [data-nav="redo"], .vt-hist [data-nav="history"]');
    if (!moved.length) return null;
    group = doc.createElement('div');
    group.className = 'vt-hist pt-hist';
    Array.prototype.forEach.call(moved, function (b) { group.appendChild(b); });
    return group;
  }

  global.NavTools = { mount: mount, historyGroup: historyGroup };
})(typeof window !== 'undefined' ? window : this);
