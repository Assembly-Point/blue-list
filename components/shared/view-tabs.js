/*
 * Role: top tab strip that switches between the project views (Gantt, Table, Kanban, Documents, Entities) inside the same
 * Trello modal. Switching navigates the iframe to the sibling page and keeps the query/hash that
 * carry the Trello iframe context, so the handshake works on the new page.
 *
 *   ViewTabs.mount(el, { active: 'dashboard' | 'gantt' | 'table' | 'kanban' | 'mindmap' | 'journey' | 'calendar' | 'docs' | 'entities' | 'assistant' | 'settings' | 'task' } — one list (VIEWS) for every page; add a view there only)
 *     UTILS[0] (Assistant) is a labelled tab after Dashboard; Settings is a labelled tab after the views. The task page (popup.html) passes
 *     { active: 'task', task: true, fixed: true, resolveCardId }: a first "Tâche" tab, and the views open on (and highlight) that card.
 */
(function (global) {
  'use strict';

  var VIEWS = [
    // `sections` show as children of the tab in the wide side panel (?section=), and as the Dashboard's own list on phones.
    { key: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard', page: './dashboard.html', sections: [
      { key: 'today', label: 'Aujourd’hui', icon: 'sun', hint: '1' },
      { key: 'triage', label: 'Triage', icon: 'circle-arrow-down', hint: '2' },
      { key: 'orchestrator', label: 'Orchestrateur', icon: 'calendar-event', hint: '3' },
    ] },
    { key: 'gantt', label: 'Gantt', icon: 'timeline', page: './gantt.html' },
    { key: 'calendar', label: 'Calendrier', icon: 'calendar', page: './calendar.html' },
    { key: 'table', label: 'Tableau', icon: 'table', page: './table.html' },
    { key: 'kanban', label: 'Kanban', icon: 'layout-kanban', page: './kanban.html' },
    { key: 'mindmap', label: 'Mindmap', icon: 'hierarchy-2', page: './mindmap.html' },
    { key: 'journey', label: 'Parcours', icon: 'route', page: './journey.html' },
    { key: 'docs', label: 'Documents', icon: 'file-text', page: './docs.html' },
    // Only the open app can read the person's Drive.
    ...(global.__WORK__ && global.__WORK__.app === 'app' ? [{ key: 'drive', label: 'Drive', icon: 'brand-google-drive', page: './drive.html' }] : []),
    // A child of Documents in the wide side panel, with its own children.
    { key: 'notes', label: 'Notes', icon: 'post-it', page: './notes.html', sections: [
      { key: 'pinned', label: 'Épinglées', icon: 'pin' },
      { key: 'archive', label: 'Archive', icon: 'archive' },
    ] },
    // Children of the "Avancé" group (ADVANCED) in the wide side panel; Console and À propos sit under Paramètres.
    { key: 'performance', label: 'Performance', icon: 'gauge', page: './performance.html', parent: 'advanced' },
    { key: 'console', label: 'Console', icon: 'terminal-2', page: './console.html', parent: 'settings', under: 'developer' },
    { key: 'history', label: 'Historique', icon: 'history', page: './history.html', parent: 'advanced' },
    { key: 'onboarding', label: 'Onboarding', icon: 'sparkles', page: './onboarding.html', parent: 'advanced' },
    { key: 'statistics', label: 'Statistiques', icon: 'chart-bar', page: './statistics.html', parent: 'advanced' },
    { key: 'automations', label: 'Automatisations', icon: 'bolt', page: './automations.html', parent: 'advanced' },
    { key: 'entities', label: 'Entités', icon: 'stack-2', page: './entities.html', parent: 'advanced' },
    // One page, three sections (?section=): the changelog, the roadmap and the deployed build.
    // The changelog, one click away in Avancé (À propos keeps its own copy under Paramètres).
    { key: 'whatsnew', label: 'Nouveautés', icon: 'sparkles', page: './whats-new.html', parent: 'advanced' },
    { key: 'about', label: 'À propos', icon: 'info-circle', page: './about.html', parent: 'settings', sections: [
      { key: 'changelog', label: 'Nouveautés', icon: 'sparkles' },
      { key: 'roadmap', label: 'Feuille de route', icon: 'map' },
      { key: 'status', label: 'État', icon: 'activity' },
    ] },
  ];

  /** A folding header in the side panel with no page of its own: a click only folds or unfolds its children. */
  var ADVANCED = { key: 'advanced', label: 'Avancé', icon: 'adjustments-horizontal' };

  /** Icon-only pages pinned to the right of the strip (not views): the full AI chat and the settings. */
  var UTILS = [
    { key: 'assistant', label: 'Assistant', icon: 'message-chatbot', page: './assistant.html' },
    { key: 'settings', label: 'Paramètres', icon: 'settings', page: './settings.html', sections: [
      { key: 'appearance', label: 'Apparence', icon: 'brush' },
      { key: 'language', label: 'Langue de l’IA', icon: 'language' },
      { key: 'tasks', label: 'Tâches', icon: 'checkbox' },
      { key: 'people', label: 'Profil et annuaires', icon: 'user' },
      { key: 'assistant', label: 'Assistant', icon: 'message-chatbot' },
      { key: 'developer', label: 'Développeur', icon: 'code' },
      // Only the open app (bluelist.io/app) saves to Google Drive.
      ...(global.__WORK__ && global.__WORK__.app === 'app' ? [{ key: 'notifications', label: 'Notifications', icon: 'bell' }, { key: 'saves', label: 'Sauvegardes', icon: 'brand-google-drive' }, { key: 'trello', label: 'Trello', icon: 'brand-trello' }] : []),
      ...(global.__WORK__ && global.__WORK__.app === 'app' ? [{ key: 'security', label: 'Sécurité', icon: 'shield' }] : []), // last, like its card
    ] },
  ];

  /** The open task (card): the first tab on the task page only, not a view. */
  var TASK = { key: 'task', label: 'Tâche', icon: 'checkbox', page: './popup.html' };

  var LAST_VIEW_KEY = 'trello-cerveau:lastView:';

  function lastView(boardId) {
    if (!boardId) return null;
    try { return global.localStorage.getItem(LAST_VIEW_KEY + boardId); } catch (e) { return null; }
  }

  function rememberView(t, view) {
    // A view loaded in the background is not the last one looked at (view-stack.js).
    var VS = global.ViewStack;
    if (VS && !VS.isShown(global)) return global.addEventListener('viewstack:shown', function () { rememberView(t, view); }, { once: true });
    t.board('id').then(function (board) {
      if (board && board.id) global.localStorage.setItem(LAST_VIEW_KEY + board.id, view);
    }).catch(function () { /* board or storage unavailable */ });
  }

  /** The row marked as home in the side panel: "view" or "view:section", '' when none. */
  var HOME_STORE = 'bluelist.home';

  /** Page and section of a home id, or null when it names no page. */
  function homeTarget(id) {
    var parts = String(id || '').split(':');
    var view = VIEWS.concat(UTILS).filter(function (v) { return v.key === parts[0]; })[0];
    if (!view) return null;
    return { page: view.page, section: parts[1] || '' };
  }
  function home() {
    try { var id = global.localStorage.getItem(HOME_STORE); return homeTarget(id) ? id : ''; } catch (e) { return ''; }
  }
  /** Also kept in a cookie: the open app's sign-in route lands there (workers/.../work/app.js). */
  function setHome(id) {
    var to = homeTarget(id);
    try {
      if (to) global.localStorage.setItem(HOME_STORE, id);
      else global.localStorage.removeItem(HOME_STORE);
    } catch (e) { /* private mode */ }
    var value = to ? to.page.slice(2, -'.html'.length) + (to.section ? '?section=' + to.section : '') : '';
    if (global.document) global.document.cookie = 'bl_home=' + value + '; Path=/; SameSite=Lax; Max-Age=' + (to ? 31536000 : 0);
  }
  /** Where the brand link goes: the home, else the Dashboard. */
  function homeHref(loc) {
    var to = homeTarget(home()) || { page: './dashboard.html', section: '' };
    var u = new URL(hrefFor(to.page, loc));
    if (to.section) u.searchParams.set('section', to.section);
    return u.href;
  }

  /** URL of a sibling page carrying over the current search + hash (pure; used by tests). */
  function hrefFor(page, loc) {
    var u = new URL(page, loc.href);
    // ?section= is the Dashboard's own: another view has no use for it.
    var search = global.ItemUrl ? global.ItemUrl.strip(loc.search) : loc.search || '';
    u.search = search.replace(/([?&])section=[^&]*&?/, '$1').replace(/[?&]$/, '');
    u.hash = loc.hash || '';
    return u.href;
  }

  var sectionHandler = null;

  /** The Dashboard page takes over its child links: switches in place instead of loading. */
  function onSection(fn) { sectionHandler = fn; }

  // A view opened without ?section= shows this one (Notes shows all notes: none).
  var FIRST_SECTION = { dashboard: 'today', about: 'changelog', settings: 'appearance' };

  /** Pure: the section of `view` the address names, else the one it opens on, else ''. */
  function sectionFromUrl(view, search) {
    var m = /[?&]section=([a-z-]+)/.exec(search || '');
    return (m && m[1]) || FIRST_SECTION[view] || '';
  }

  /** Last known count of each child link, kept so every page can show them. */
  var COUNTS_STORE = 'bluelist.navCounts';

  function storedCounts() {
    try { return JSON.parse(global.localStorage.getItem(COUNTS_STORE)) || {}; } catch (e) { return {}; }
  }

  /** Writes "(n)" on every child link with a known count; a zero one is grayed out. */
  function paintCounts(links, all) {
    Array.prototype.forEach.call(links, function (a) {
      var k = a.getAttribute('data-section');
      var n = a.querySelector('.vt-count');
      if (!n || all[k] === undefined) return;
      n.textContent = '(' + all[k] + ')';
      a.classList.toggle('is-zero', !all[k]);
    });
  }

  /** Marks the open section; `counts` ({ section: n }) updates the numbers of those child links. */
  function showSection(key, counts) {
    var links = global.document ? global.document.querySelectorAll('.vt-sub') : [];
    Array.prototype.forEach.call(links, function (a) {
      a.classList.toggle('is-on', a.getAttribute('data-section') === key);
    });
    var all = storedCounts();
    if (counts) {
      Object.keys(counts).forEach(function (k) { all[k] = Number(counts[k]) || 0; });
      try { global.localStorage.setItem(COUNTS_STORE, JSON.stringify(all)); } catch (e) { /* not kept */ }
    }
    paintCounts(links, all);
  }

  function sectionLink(view, s, active) {
    var a = document.createElement('a');
    a.className = 'vt-sub' + (view.parent ? ' vt-sub--deep' : '');
    a.setAttribute('data-section', s.key);
    a.title = s.hint ? s.label + ' (' + s.hint + ')' : s.label;
    a.setAttribute('aria-label', s.label);
    var u = new URL(hrefFor(view.page, global.location));
    u.searchParams.set('section', s.key);
    a.href = u.href;
    var i = document.createElement('i');
    i.className = 'ti ti-' + s.icon;
    a.appendChild(i);
    var label = document.createElement('span');
    label.className = 'vt-sub-label';
    label.textContent = s.label;
    a.appendChild(label);
    var n = document.createElement('span');
    n.className = 'vt-count';
    a.appendChild(n);
    a.addEventListener('click', function (e) {
      if (!sectionHandler || view.key !== active || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault();
      sectionHandler(s.key);
    });
    return a;
  }

  /** The search icon of the tab strip. QuickFind (projects, tasks, documents, entities, "ask the assistant") when loaded, else the palette. */
  function searchButton() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'vt-util vt-search';
    b.title = 'Chercher';
    b.setAttribute('aria-label', 'Chercher');
    var i = document.createElement('i');
    i.className = 'ti ti-search';
    b.appendChild(i);
    b.addEventListener('click', function () {
      var QF = global.QuickFind;
      if (QF && typeof QF.request === 'function') return QF.request();
      if (global.CommandPalette) global.CommandPalette.open();
    });
    return b;
  }

  /** Light / dark switch, top right of every page. It forces the mode (Theme.setMode); the picker in Réglages still holds Auto. */
  function themeButton() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'vt-util vt-theme';
    var i = document.createElement('i');
    i.setAttribute('aria-hidden', 'true');
    b.appendChild(i);
    function isDark() {
      return document.documentElement.getAttribute('data-color-mode') === 'dark';
    }
    // The icon names the mode a click gives: the moon goes dark, the sun goes light.
    function draw() {
      var label = isDark() ? 'Mode clair' : 'Mode sombre';
      i.className = 'ti ti-' + (isDark() ? 'sun' : 'moon');
      b.title = label;
      b.setAttribute('aria-label', label);
    }
    b.addEventListener('click', function () {
      global.Theme.setMode(isDark() ? 'light' : 'dark');
      draw();
    });
    // Trello or another page can change the mode while this strip stays on screen.
    new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-color-mode'] });
    draw();
    return b;
  }

  /** Dark Reader (browser extension) darkens the page whatever the app's mode: it marks <html> or adds its own style. */
  function darkReaderOn() {
    var root = document.documentElement;
    return !!(
      root.getAttribute('data-darkreader-mode') ||
      root.getAttribute('data-darkreader-scheme') ||
      document.querySelector('meta[name="darkreader"], style.darkreader')
    );
  }

  /** A small notice beside the switch while Dark Reader is on. Checked again after load, as the extension injects late. */
  function darkReaderNotice() {
    var n = document.createElement('span');
    n.className = 'vt-dr';
    n.setAttribute('role', 'status');
    var i = document.createElement('i');
    i.className = 'ti ti-moon';
    i.setAttribute('aria-hidden', 'true');
    var text = document.createElement('span');
    text.textContent = 'Dark Reader actif';
    n.title = 'Dark Reader assombrit toute la page, même en mode clair. Désactivez-le pour voir les couleurs de l’application.';
    n.appendChild(i);
    n.appendChild(text);
    function sync() { n.hidden = !darkReaderOn(); }
    sync();
    global.addEventListener('load', sync);
    global.setTimeout(sync, 1500);
    global.setTimeout(sync, 4000);
    return n;
  }

  /** Keep the current light / dark mode for the page we are about to open. */
  function keepColorMode() {
    try {
      var mode = document.documentElement.getAttribute('data-color-mode');
      var key =
        (global.PriorityTrello && global.PriorityTrello.COLOR_MODE_STORAGE_KEY) ||
        'trello-priority-powerup/color-mode';
      if ((mode === 'dark' || mode === 'light') && global.localStorage) {
        global.localStorage.setItem(key, mode);
      }
    } catch (err) {
      /* storage unavailable */
    }
  }

  /** Leave for another view, like a click on its tab. False when it is unknown or already on screen. */
  function go(key) {
    var view = VIEWS.filter(function (v) { return v.key === key; })[0];
    if (!view || !global.location) return false;
    var here = String(global.location.pathname || '').split('/').pop().replace(/\.html$/, '');
    if (here === view.page.slice(2, -'.html'.length)) return false;
    keepColorMode();
    var isolated = key === 'docs' ? isolationDocsHref() : '';
    global.location.assign(isolated || hrefFor(view.page, global.location));
    return true;
  }

  var ONBOARDED_KEY = 'tp-onboarded';

  /** First launch in this browser: open the Onboarding instead of the view. Seeing it once is enough. */
  function firstRun(active) {
    var loc = global.location;
    var VS = global.ViewStack;
    // The demo opens on the app itself (and must not mark the visitor's real first launch as done).
    if (global.__WORK__ && global.__WORK__.app === 'demo') return;
    if (!loc || !loc.replace || !VIEWS.some(function (v) { return v.key === active; })) return;
    var root = global.document && global.document.documentElement;
    if ((VS && !VS.isShown(global)) || (root && root.classList && root.classList.contains('is-embed'))) return;
    try {
      if (active !== 'onboarding' && global.localStorage.getItem(ONBOARDED_KEY)) return;
      global.localStorage.setItem(ONBOARDED_KEY, '1');
    } catch (e) {
      return; // nothing to remember it with: never loop
    }
    if (active === 'onboarding') return;
    var url = new URL(hrefFor('./onboarding.html', loc));
    url.searchParams.set('from', active);
    loc.replace(url.href);
  }

  function mount(container, opts) {
    if (!container) return null;
    var active = (opts && opts.active) || '';
    firstRun(active);
    container.textContent = '';
    container.classList.add('vt-bar');
    var nav = document.createElement('nav');
    nav.className = 'vt-tabs';
    nav.setAttribute('role', 'tablist');
    var utils = document.createElement('div');
    utils.className = 'vt-utils';
    var resolveCardId = opts && typeof opts.resolveCardId === 'function' ? opts.resolveCardId : null;
    if (opts && opts.fixed) container.classList.add('vt-bar--fixed');

    function link(v, cls, withLabel) {
      var a = document.createElement('a');
      a.className = cls + (v.key === active ? ' is-on' : '');
      a.setAttribute('role', 'tab');
      a.setAttribute('aria-selected', v.key === active ? 'true' : 'false');
      a.title = v.label;
      a.setAttribute('data-view', v.key);
      a.setAttribute('aria-label', v.label);
      a.href = hrefFor(v.page, global.location);
      var i = document.createElement('i');
      i.className = 'ti ti-' + v.icon;
      a.appendChild(i);
      if (withLabel) a.appendChild(document.createTextNode(v.label));
      a.addEventListener('click', function (e) {
        if (v.key === active) { e.preventDefault(); if (collapse) collapse.toggle(v.key); return; }
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
        e.preventDefault();
        keepColorMode();
        container.classList.add('is-leaving');
        if (v.key === 'docs') {
          var isoHref = isolationDocsHref();
          if (isoHref) return global.location.assign(isoHref);
        }
        if (!resolveCardId || VIEWS.indexOf(v) < 0) return global.location.assign(a.href);
        // From the task page: open the view on this card.
        Promise.resolve()
          .then(resolveCardId)
          .then(
            function (id) {
              global.location.assign(id ? hrefForCard(v.page, global.location, id) : a.href);
            },
            function () {
              global.location.assign(a.href);
            }
          );
      });
      return a;
    }

    function groupLink(g) {
      var a = document.createElement('a');
      a.className = 'vt-tab';
      a.setAttribute('role', 'tab');
      a.setAttribute('aria-selected', 'false');
      a.title = g.label;
      a.setAttribute('data-view', g.key);
      a.setAttribute('aria-label', g.label);
      a.tabIndex = 0;
      var i = document.createElement('i');
      i.className = 'ti ti-' + g.icon;
      a.appendChild(i);
      a.appendChild(document.createTextNode(g.label));
      a.addEventListener('click', function (e) { e.preventDefault(); if (collapse) collapse.toggle(g.key); });
      a.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (collapse) collapse.toggle(g.key); } });
      return a;
    }

    var collapse = null;
    if (opts && opts.task) nav.appendChild(link(TASK, 'vt-tab', true));
    VIEWS.forEach(function (v) {
      if (v.parent === 'settings') return; // listed under Settings below
      if (v.parent === ADVANCED.key && !nav.querySelector('[data-view="advanced"]')) nav.appendChild(groupLink(ADVANCED));
      nav.appendChild(link(v, v.parent ? 'vt-tab vt-child' : 'vt-tab', true));
      (v.sections || []).forEach(function (s) { nav.appendChild(sectionLink(v, s, active)); });
      // The Assistant is a labelled tab right after the Dashboard (it is not a view of the cards).
      if (v.key === 'dashboard') nav.appendChild(link(UTILS[0], 'vt-tab', true));
    });
    // Touch has no Ctrl+F: a search button (shown on phones by view-tabs.css) opens the same search. Pages
    // without a palette (Assistant, Réglages) have nothing to search, so they get no button.
    if (global.CommandPalette && typeof global.CommandPalette.open === 'function') utils.appendChild(searchButton());
    // Settings is a labelled tab after the views, like Kanban and Documents.
    UTILS.slice(1).forEach(function (v) {
      nav.appendChild(link(v, 'vt-tab', true));
      // Settings' children: right under the section they name (`under`), else after all of its sections.
      var children = VIEWS.filter(function (c) { return c.parent === v.key; });
      (v.sections || []).forEach(function (s) {
        nav.appendChild(sectionLink(v, s, active));
        children.forEach(function (c) { if (c.under === s.key) nav.appendChild(link(c, 'vt-tab vt-child vt-grand', true)); });
      });
      children.forEach(function (c) {
        if (c.under) return;
        nav.appendChild(link(c, 'vt-tab vt-child', true));
        (c.sections || []).forEach(function (s) { nav.appendChild(sectionLink(c, s, active)); });
      });
    });
    if (global.Isolation && typeof global.Isolation.mountChip === 'function') global.Isolation.mountChip(utils);
    if (global.Isolation && typeof global.Isolation.observe === 'function' && global.document && global.document.body) {
      global.Isolation.observe(global.document.body);
    }
    if (global.NavTools) global.NavTools.mount(utils);
    if (global.Theme && typeof global.Theme.setMode === 'function') {
      utils.appendChild(darkReaderNotice());
      utils.appendChild(themeButton());
    }
    // Open app only: the account chip closes the strip, top right.
    if (global.WorkAccount) global.WorkAccount.mount(utils);
    container.appendChild(nav);
    container.appendChild(utils);
    // Mark the open sub-page now: its page may wait on Trello, or never answer, before saying which one it is.
    var open = sectionFromUrl(active, global.location && global.location.search);
    Array.prototype.forEach.call(nav.querySelectorAll ? nav.querySelectorAll('.vt-sub') : [], function (a) {
      a.classList.toggle('is-on', a.getAttribute('data-section') === open);
    });
    collapse = collapsible(nav, active);
    paintCounts(nav.querySelectorAll ? nav.querySelectorAll('.vt-sub') : [], storedCounts());
    // A global filter (isolation) keeps the counts on screen; otherwise they show on hover.
    var doc = global.document;
    var markFiltered = function () {
      var Iso = global.Isolation;
      container.classList.toggle('vt-filtered', !!(Iso && typeof Iso.read === 'function' && Iso.read()));
    };
    markFiltered();
    if (doc && doc.addEventListener) doc.addEventListener('tp-isolation', markFiltered);
    var on = container.querySelector('.is-on');
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return nav;
  }

  /**
   * Side panel: every tab with children (Dashboard, Assistant, Documents, Notes...) folds with a chevron.
   * Only the open tab's group starts unfolded, so moving to another view folds the previous one (each view is its own page).
   * Groups are read from the flat nav (a tab, then its children), so children added later by another component fold too.
   */
  function collapsible(nav, active) {
    var state = {};
    var view = VIEWS.filter(function (v) { return v.key === active; })[0];
    var chain = [active, view && view.parent];
    var groups = [];

    function build() {
      groups = [];
      var top = null, mid = null;
      Array.prototype.forEach.call(nav.children, function (el) {
        var tab = el.classList.contains('vt-tab');
        if (tab && !el.classList.contains('vt-child')) { top = { el: el, kids: [], level: 1 }; mid = null; groups.push(top); return; }
        if (!top) return;
        top.kids.push(el);
        if (tab) { mid = { el: el, kids: [], level: 2, top: top }; groups.push(mid); return; }
        if (mid && el.classList.contains('vt-sub--deep')) mid.kids.push(el); else mid = null;
      });
    }

    function isOpen(g) {
      var key = g.el.getAttribute('data-view');
      if (state[key] !== undefined) return state[key];
      return chain.indexOf(key) >= 0 || g.kids.some(function (k) { return k.classList.contains('is-on') || (k.querySelector && k.querySelector('.is-on')); }) ||
        (g.level === 1 && g.kids.some(function (k) { return chain.indexOf(k.getAttribute('data-view')) >= 0; }));
    }

    function apply() {
      groups.forEach(function (g) {
        var open = isOpen(g);
        var parentClosed = !!g.top && !isOpen(g.top);
        g.kids.forEach(function (k) { k.classList.toggle('vt-collapsed', !open || parentClosed); });
        if (g.top) g.el.classList.toggle('vt-collapsed', parentClosed);
        var chev = g.el.querySelector('.vt-chev');
        if (!g.kids.length) { if (chev) g.el.removeChild(chev); return; }
        if (!chev) {
          chev = document.createElement('span');
          chev.className = 'vt-chev';
          chev.setAttribute('role', 'button');
          // Keyboard reachable: Enter or Space folds the group like a click (the tab itself is a link).
          chev.tabIndex = 0;
          chev.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); toggle(g.el.getAttribute('data-view')); });
          chev.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault(); e.stopPropagation();
            toggle(g.el.getAttribute('data-view'));
          });
          g.el.appendChild(chev);
          chev.icon = chev.appendChild(document.createElement('i'));
        }
        chev.icon.className = 'ti ti-chevron-' + (open ? 'down' : 'right');
        chev.setAttribute('aria-label', open ? 'Replier' : 'Déplier');
        chev.setAttribute('aria-expanded', open ? 'true' : 'false');
        g.el.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }

    function toggle(key) {
      var g = groups.filter(function (x) { return x.el.getAttribute('data-view') === key; })[0];
      if (!g || !g.kids.length) return;
      state[key] = !isOpen(g);
      apply();
    }

    function sync() { build(); apply(); }
    sync();
    if (global.MutationObserver) new global.MutationObserver(sync).observe(nav, { childList: true });
    return { toggle: toggle };
  }

  /** URL of a view page that opens on (and highlights) one card. */
  function hrefForCard(page, loc, cardId) {
    var u = new URL(page, loc.href);
    var sp = new URLSearchParams(global.ItemUrl ? global.ItemUrl.strip(loc.search) : loc.search || '');
    sp.set('hl', cardId);
    u.search = '?' + sp.toString();
    u.hash = loc.hash || '';
    return u.href;
  }

  /** Documents URL for the active isolation, or '' when nothing is isolated. */
  function isolationDocsHref() {
    var Iso = global.Isolation;
    if (!Iso || typeof Iso.docTarget !== 'function' || !global.location) return '';
    var target = Iso.docTarget();
    if (!target || !target.kind || !target.id) return '';
    return hrefForSubject('./docs.html', global.location, target.kind, target.id, target.name || '');
  }

  /**
   * URL that opens the document page of a task (`docTask`), an entity (`docEntity`),
   * a project (`docProject`) or a person (`docPerson`). `name` titles a new project or person page.
   * Pointing at Entités with kind `entity` selects that entity (`entity`) instead.
   */
  function hrefForSubject(page, loc, kind, id, name) {
    var u = new URL(page, loc.href);
    var sp = new URLSearchParams(global.ItemUrl ? global.ItemUrl.strip(loc.search) : loc.search || '');
    sp.delete('docTask');
    sp.delete('docEntity');
    sp.delete('docProject');
    sp.delete('docPerson');
    sp.delete('docName');
    sp.delete('entity');
    var docs = /\/docs\.html$/.test(u.pathname) || u.pathname === 'docs.html';
    var entities = /\/entities\.html$/.test(u.pathname) || u.pathname === 'entities.html';
    if (kind === 'entity' && entities) sp.set('entity', id);
    else if (kind === 'entity') sp.set('docEntity', id);
    else if (kind === 'project') {
      sp.set('docProject', id);
      if (name) sp.set('docName', name);
    } else if (kind === 'person') {
      sp.set('docPerson', id);
      if (name) sp.set('docName', name);
    } else sp.set('docTask', id);
    var q = sp.toString();
    u.search = q ? '?' + q : '';
    u.hash = loc.hash || '';
    return u.href;
  }

  /** Leave the current view for the full document page of a task, an entity, a project or a person. */
  function openSubjectBig(kind, id, name) {
    if (!id || !global.location) return;
    global.location.assign(hrefForSubject('./docs.html', global.location, kind, id, name || ''));
  }

  /**
   * A document opens as a popup first: the Documents page in a frame, without its chrome (?embed=1).
   * "Ouvrir en grand" leaves for the full page. Documents itself, and a page with no room for a frame, go straight to the big view.
   */
  function openSubject(kind, id, name) {
    if (!id || !global.location) return;
    var onDocs = /\/docs(\.html)?$/.test(global.location.pathname);
    if (onDocs || !global.document || !global.document.body || typeof global.document.createElement !== 'function') return openSubjectBig(kind, id, name);
    var old = global.document.querySelector('.vt-docpop');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var src = new URL(hrefForSubject('./docs.html', global.location, kind, id, name || ''));
    src.searchParams.set('embed', '1');
    var wrap = global.document.createElement('div');
    wrap.className = 'vt-docpop';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', 'Document');
    var card = global.document.createElement('div');
    card.className = 'vt-docpop-card';
    var bar = global.document.createElement('div');
    bar.className = 'vt-docpop-bar';
    function btn(icon, label, fn) {
      var b = global.document.createElement('button');
      b.type = 'button';
      b.className = 'vt-docpop-btn';
      b.title = label;
      b.setAttribute('aria-label', label);
      b.innerHTML = '<i class="ti ti-' + icon + '" aria-hidden="true"></i>';
      b.addEventListener('click', fn);
      return b;
    }
    function close() {
      global.document.removeEventListener('keydown', onKey, true);
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      if (global.ItemUrl) global.ItemUrl.clear('popup', kind + '.' + id);
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
    }
    var grow = global.document.createElement('span');
    grow.className = 'vt-docpop-grow';
    bar.appendChild(grow);
    bar.appendChild(btn('arrows-maximize', 'Ouvrir en grand', function () { close(); openSubjectBig(kind, id, name); }));
    bar.appendChild(btn('x', 'Fermer', close));
    var frame = global.document.createElement('iframe');
    frame.className = 'vt-docpop-frame';
    frame.title = 'Document';
    frame.src = src.href;
    card.appendChild(bar);
    card.appendChild(frame);
    wrap.appendChild(card);
    wrap.addEventListener('mousedown', function (e) { if (e.target === wrap) close(); });
    global.document.addEventListener('keydown', onKey, true);
    global.document.body.appendChild(wrap);
    if (global.ItemUrl) global.ItemUrl.set('popup', kind + '.' + id, name);
  }

  /** A link with ?popup= reopens the document popup over the view. */
  function restorePopup() {
    if (!global.ItemUrl) return;
    global.ItemUrl.restore('popup', function (value) {
      var dot = value.indexOf('.');
      if (dot < 0) return;
      var named = new URLSearchParams(global.location.search).get('popup') || '';
      openSubject(value.slice(0, dot), value.slice(dot + 1), named.split('_')[0].replace(/-/g, ' '));
    });
  }
  if (global.ItemUrl && global.document && global.document.addEventListener) global.document.addEventListener('DOMContentLoaded', restorePopup);

  /** Leave the current view for a document by id: Documents reopens the last document it showed. */
  function openDoc(id) {
    if (!id || !global.location) return;
    try { global.localStorage.setItem('cerveau.docs.last', String(id)); } catch (e) { /* Documents opens its usual page */ }
    global.location.assign(new URL('./docs.html', global.location.href).href);
  }

  /** "Ouvrir dans" targets: view key, label, icon. Documents opens the task's document. */
  var OPEN_IN = [
    { key: 'mindmap', label: 'Mindmap', icon: 'hierarchy-2' },
    { key: 'gantt', label: 'Gantt', icon: 'timeline' },
    { key: 'docs', label: 'Documents', icon: 'file-text' },
  ];

  /** Leave the current view for another one, centred on a card. */
  function openIn(key, cardId) {
    if (!cardId || !global.location) return;
    if (key === 'docs') return openSubject('task', cardId);
    var view = VIEWS.filter(function (v) { return v.key === key; })[0];
    if (view) global.location.assign(hrefForCard(view.page, global.location, cardId));
  }

  /**
   * Highlight the card named by ?hl= : scroll its row into view and pulse it.
   * rowSelector(cardId) returns a CSS selector; the grid re-renders as data loads, so poll for a while.
   */
  function highlightFromUrl(rowSelector) {
    var id = new URLSearchParams(global.location.search).get('hl');
    if (!id) return;
    var scrolled = false;
    var tries = 0;
    var timer = setInterval(function () {
      tries += 1;
      var el = null;
      try {
        el = document.querySelector(rowSelector(id.replace(/["\\]/g, '')));
      } catch (e) {}
      if (el) {
        el.classList.add('vt-highlight');
        if (!scrolled) {
          scrolled = true;
          if (el.scrollIntoView) el.scrollIntoView({ block: 'center' });
        }
      }
      if (tries > 40) clearInterval(timer);
    }, 250);
  }

  global.ViewTabs = {
    lastView: lastView,
    home: home,
    setHome: setHome,
    homeHref: homeHref,
    rememberView: rememberView,
    mount: mount,
    onSection: onSection,
    sectionFromUrl: sectionFromUrl,
    showSection: showSection,
    go: go,
    hrefFor: hrefFor,
    hrefForCard: hrefForCard,
    hrefForSubject: hrefForSubject,
    openSubject: openSubject,
    openSubjectBig: openSubjectBig,
    openDoc: openDoc,
    openIn: openIn,
    OPEN_IN: OPEN_IN,
    highlightFromUrl: highlightFromUrl,
    VIEWS: VIEWS,
    UTILS: UTILS,
    TASK: TASK,
  };
})(typeof window !== 'undefined' ? window : this);
