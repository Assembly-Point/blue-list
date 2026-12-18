/*
 * Role: screen of the Notes app, header with one search and new-note field, navigation drawer on phones (Notes, Épinglées, Archive),
 * composer above a masonry grid of cards, note editor dialog. Rich content like Documents. Everything is
 * written to the device first (KeepSync.save) and sent to Trello in the background, so it works offline. DOM only, no Trello
 * calls except through KeepSync. Exposes window.KeepUI.mount(root).
 */
(function (global) {
  'use strict';

  var KM = function () { return global.KeepModel; };
  var POLL_MS = 10000;
  var DRAWER_WIDE = 960;
  // Note colour names (values live in keep-ui.css).
  var COLOR_LABEL = { yellow: 'Sable', green: 'Menthe', blue: 'Brume', pink: 'Corail', purple: 'Crépuscule', gray: 'Argile' };

  function el(tag, cls, attrs) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    return n;
  }

  function icon(name) {
    return el('i', 'ti ti-' + name, { 'aria-hidden': 'true' });
  }

  function setIcon(b, name) {
    b.firstChild.className = 'ti ti-' + name;
  }

  function btn(iconName, label, onClick, cls) {
    var b = el('button', 'k-btn' + (cls ? ' ' + cls : ''), { type: 'button', title: label, 'aria-label': label });
    b.appendChild(icon(iconName));
    b.addEventListener('click', function (e) { e.stopPropagation(); onClick(e); });
    return b;
  }

  function navItem(iconName, label) {
    var b = el('button', 'k-nav-item', { type: 'button' });
    b.appendChild(icon(iconName));
    b.appendChild(el('span', '', { text: label }));
    return b;
  }

  /* ── Colour palette (Keep's round swatches in a popover) ─────────── */

  function palette(current, onPick) {
    var wrap = el('div', 'k-palette', { role: 'group', 'aria-label': 'Couleur' });
    [''].concat(KM().COLORS).forEach(function (c) {
      var label = c ? COLOR_LABEL[c] : 'Sans couleur';
      var b = el('button', 'k-dot' + (c === (current || '') ? ' is-on' : ''), { type: 'button', title: label, 'aria-label': label });
      b.setAttribute('data-color', c);
      b.addEventListener('click', function (e) { e.stopPropagation(); onPick(c); });
      wrap.appendChild(b);
    });
    return wrap;
  }

  /** Opens the palette above host (a position:relative wrapper), or closes it when already open. */
  function togglePalette(host, current, onPick) {
    if (host.querySelector('.k-palette')) { host.querySelector('.k-palette').remove(); return; }
    var pal = null;
    function close() {
      if (pal) pal.remove();
      document.removeEventListener('click', away);
    }
    function away(e) { if (!host.contains(e.target)) close(); }
    pal = palette(current, function (c) { close(); onPick(c); });
    host.appendChild(pal);
    document.addEventListener('click', away);
  }

  /* ── Editor (shared by the composer and the note dialog) ─────────── */

  /** Title + rich body (Markdown, same editor model as Documents). getNote() returns the edited note. */
  function buildEditor(note, onChange) {
    var state = { note: Object.assign({}, note) };
    var root = el('div', 'k-editor');
    var title = el('input', 'k-title', { type: 'text', placeholder: 'Titre', value: note.title || '' });
    root.appendChild(title);

    function changed() {
      state.note.title = title.value;
      if (onChange) onChange(state.note);
    }
    title.addEventListener('input', changed);

    var rich = global.KeepRich.create({
      md: note.body || '',
      onChange: function (md) { state.note.body = md; changed(); },
    });
    root.appendChild(rich.el);

    return {
      el: root,
      focusTitle: function () { title.focus(); },
      focusBody: function () { rich.focus(); },
      getNote: function () { state.note.title = title.value; return state.note; },
      setBody: function (b) { state.note.body = b; rich.setMd(b); },
      patch: function (p) { Object.assign(state.note, p); changed(); },
      destroy: function () { rich.destroy(); },
    };
  }

  /* ── App ──────────────────────────────────────────────────────────── */

  var SORT_KEY = 'keep-sort';
  var STASH_KEY = 'keep-drafts';

  function loadSort() {
    try {
      var v = global.localStorage.getItem(SORT_KEY);
      return KM().SORTS.some(function (s) { return s.id === v; }) ? v : 'manual';
    } catch (e) { return 'manual'; }
  }

  function mount(root, deps) {
    var sync = deps.sync;
    var store = deps.store;
    var ui = {
      notes: [], query: '', archive: false, pinnedOnly: false, status: 'idle', composing: null, dialog: null,
      ai: null, hidden: {}, dragId: null, undo: null, showHidden: false, sort: loadSort(),
      drawer: (global.innerWidth || 1200) >= DRAWER_WIDE,
    };
    var syncTimer = null;
    var lastCols = 0;

    root.textContent = '';

    /* header: menu, logo, search pill, sync status */
    var header = el('header', 'k-header');
    var menuBtn = btn('menu-2', 'Menu principal', function () { setDrawer(!ui.drawer); }, 'k-menu-btn');
    var brand = el('div', 'k-brand');
    brand.appendChild(menuBtn);
    var pill = el('div', 'k-pill');
    pill.appendChild(icon('search'));
    var search = el('input', 'k-search', { type: 'search', placeholder: 'Rechercher ou prendre une note…', 'aria-label': 'Rechercher ou prendre une note' });
    var askBtn = btn('sparkles', 'Demander à l’assistant', function () { askAssistant(); }, 'k-ask');
    var clear = btn('x', 'Effacer la recherche', function () {
      resetSearch();
      search.focus();
    }, 'k-clear');
    var newNote = btn('edit', 'Nouvelle note (Maj+Entrée)', function () {}, 'k-new');
    var newList = btn('checkbox', 'Nouvelle liste', function () {}, 'k-new');
    // Stopped here: the outside-click handler would close the composer this click opens.
    newNote.addEventListener('click', function (e) { e.stopPropagation(); takeNote(false); });
    newList.addEventListener('click', function (e) { e.stopPropagation(); takeNote(true); });
    clear.hidden = true;
    var statusEl = el('span', 'k-status');
    pill.appendChild(search);
    pill.appendChild(askBtn);
    pill.appendChild(clear);
    pill.appendChild(newNote);
    pill.appendChild(newList);
    pill.appendChild(statusEl);
    header.appendChild(brand);
    header.appendChild(pill);

    /* drawer (phones; wide screens have these in the side panel): Notes, Épinglées, Archive (+ sign out) */
    var body = el('div', 'k-body');
    var drawer = el('nav', 'k-drawer', { 'aria-label': 'Navigation des notes' });
    var navs = [
      { key: '', btn: navItem('notes', 'Notes') },
      { key: 'pinned', btn: navItem('pin', 'Épinglées') },
      { key: 'archive', btn: navItem('archive', 'Archive') },
    ];
    navs.forEach(function (it) {
      it.btn.addEventListener('click', function () {
        if ((global.innerWidth || 1200) < DRAWER_WIDE) setDrawer(false);
        setSection(it.key);
      });
      drawer.appendChild(it.btn);
    });
    if (deps.onSignOut) {
      var out = navItem('logout', 'Se déconnecter');
      out.classList.add('k-nav-foot');
      out.addEventListener('click', function () { deps.onSignOut(); });
      drawer.appendChild(out);
    }
    // The grid changes width when the drawer slides: re-count the columns once it has moved.
    drawer.addEventListener('transitionend', function () { if (columnCount() !== lastCols) drawGrid(); });

    /* content: composer slot above the grid */
    var content = el('div', 'k-content');
    var main = el('main', 'k-main');
    var composerSlot = el('div', 'k-composer-slot');
    var aiSlot = el('div', 'k-ai-slot');
    aiSlot.hidden = true;
    var toolbar = el('div', 'k-toolbar');
    var sortBtn = el('button', 'k-tool', { type: 'button' });
    var eyeBtn = el('button', 'k-tool k-tool-eye', { type: 'button' });
    toolbar.appendChild(sortBtn);
    toolbar.appendChild(eyeBtn);
    sortBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      openSort(sortBtn);
    });
    function openSort(anchor) {
      if (!global.ContextMenu || typeof global.ContextMenu.show !== 'function') return;
      var r = anchor.getBoundingClientRect();
      global.ContextMenu.show({ clientX: r.left, clientY: r.bottom + 4 }, KM().SORTS.map(function (s) {
        return { id: 'sort-' + s.id, label: s.label, icon: s.icon, checked: ui.sort === s.id, action: function () { setSort(s.id); } };
      }));
    }
    eyeBtn.addEventListener('click', function () {
      ui.showHidden = !ui.showHidden;
      drawGrid();
    });
    var gridArea = el('div', 'k-grid-area');
    main.appendChild(composerSlot);
    main.appendChild(aiSlot);
    main.appendChild(toolbar);
    main.appendChild(gridArea);
    content.appendChild(main);
    body.appendChild(drawer);
    body.appendChild(content);
    root.appendChild(header);
    root.appendChild(body);

    function setDrawer(open) {
      ui.drawer = open;
      root.classList.toggle('k-drawer-open', open);
    }
    setDrawer(ui.drawer);

    // Phones: the Keep layout, with the menu button inside the search pill.
    var phone = global.KeepPhone ? global.KeepPhone.mount({
      root: root, pill: pill, button: btn, openSort: openSort,
      redraw: function () { drawGrid(); },
      create: function (asList) { openComposer(asList); },
    }) : null;
    if (phone) {
      var pillMenu = btn('menu-2', 'Menu principal', function () { setDrawer(!ui.drawer); }, 'k-phone k-menu-btn');
      pill.insertBefore(pillMenu, pill.firstChild);
    }

    search.addEventListener('input', function () {
      ui.query = search.value;
      ui.ai = null;
      clear.hidden = !ui.query;
      askBtn.classList.toggle('is-ready', !!ui.query.trim());
      drawAi();
      drawGrid();
    });
    search.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) takeNote(false);
        else askAssistant();
      } else if (e.key === 'Escape' && (ui.query || ui.ai)) {
        e.stopPropagation();
        clear.click();
      }
    });

    function resetSearch() {
      search.value = '';
      ui.query = '';
      ui.ai = null;
      clear.hidden = true;
      askBtn.classList.remove('is-ready');
      drawAi();
      drawGrid();
    }

    /** A new note from the search field: what was typed there becomes its text. */
    function takeNote(asList) {
      var typed = search.value.trim();
      if (ui.composing) { ui.composing.ed.focusBody(); return; }
      if (typed) resetSearch();
      if (ui.archive || ui.pinnedOnly) setSection('');
      openComposer(asList, typed);
    }

    /* assistant: Enter asks, the answer strip sits above the ranked notes; typing or clearing goes back to the plain filter */
    function askAssistant() {
      var q = ui.query.trim();
      if (!q || !global.KeepAI) return;
      var mine = { q: q, status: 'busy', answer: '', ids: null };
      ui.ai = mine;
      drawAi();
      drawGrid();
      global.KeepAI.ask(deps.t, q, ui.notes.filter(function (n) { return !ui.hidden[n.id]; })).then(function (res) {
        if (ui.ai !== mine) return;
        mine.status = 'done';
        mine.answer = res.answer;
        mine.ids = res.ids;
      }, function (err) {
        if (ui.ai !== mine) return;
        mine.status = 'error';
        mine.setup = !!err && err.reason === 'no-provider';
        mine.answer = (err && err.message) || 'Assistant indisponible : recherche simple.';
      }).then(function () {
        if (ui.ai !== mine) return;
        drawAi();
        drawGrid();
      });
    }

    function openAiSettings() {
      var url = new URL(global.ViewTabs.hrefFor('./settings.html', global.location));
      url.searchParams.set('section', 'assistant');
      url.searchParams.set('open', 'assistantPrefSection');
      url.searchParams.set('connect', '1'); // Settings scrolls to the AI provider card
      global.location.assign(url.href);
    }

    function drawAi() {
      var a = ui.ai;
      aiSlot.textContent = '';
      aiSlot.hidden = !a;
      if (!a) return;
      var strip = el('div', 'k-ai' + (a.status === 'error' ? ' is-quiet' : ''));
      strip.appendChild(icon(a.status === 'busy' ? 'loader-2' : 'sparkles'));
      if (a.status === 'busy') strip.firstChild.classList.add('k-spin');
      strip.appendChild(el('span', 'k-ai-text', { text: a.status === 'busy' ? 'Je cherche…' : a.answer || (a.ids && a.ids.length ? '' : 'Aucune note ne correspond.') }));
      if (a.setup) {
        var setup = el('button', 'k-ai-setup', { type: 'button', text: 'Configurer' });
        setup.addEventListener('click', openAiSettings);
        strip.appendChild(setup);
      }
      strip.appendChild(btn('x', 'Fermer la réponse', function () { ui.ai = null; drawAi(); drawGrid(); }, 'k-ai-close'));
      aiSlot.appendChild(strip);
    }

    /* clicking outside an open composer saves it and folds it back, like Keep */
    var pressedInComposer = false;
    document.addEventListener('mousedown', function (e) {
      pressedInComposer = !!(ui.composing && ui.composing.box && ui.composing.box.contains(e.target));
    }, true);
    document.addEventListener('click', function (e) {
      var d = ui.composing;
      if (pressedInComposer) { pressedInComposer = false; return; } // selection drag released outside the composer
      // A target already removed by the re-render (the click that opened the composer) is not an outside click.
      if (d && d.box && e.target.isConnected && !d.box.contains(e.target) && !ui.dialog) closeComposer(true);
    });

    function setStatus(s, pending) {
      ui.status = s;
      statusEl.className = 'k-status is-' + s;
      statusEl.textContent = '';
      statusEl.hidden = s !== 'offline' && s !== 'syncing' && !pending;
      if (s === 'offline' && global.Connection) statusEl.appendChild(global.Connection.indicator());
      else statusEl.appendChild(icon(s === 'offline' ? 'cloud-off' : 'refresh'));
      if (pending) statusEl.appendChild(el('span', 'k-pending', { text: String(pending) }));
      statusEl.title = s === 'offline' ? 'Hors ligne' : 'En attente d’envoi';
    }

    async function reload() {
      ui.notes = await store.visible();
      ui.loaded = true;
      drawGrid();
      setStatus(ui.status === 'offline' ? 'offline' : 'idle', await store.pending());
    }

    async function runSync() {
      // A note being composed is already on the device: a pass now would swap its id and the next autosave would duplicate it.
      if (ui.composing && ui.composing.draftId) return;
      if (ui.status === 'syncing') { sync.run(); return; }
      setStatus('syncing', await store.pending());
      var res = await sync.run();
      ui.status = res.offline ? 'offline' : 'idle';
      await reload();
    }

    function queueSync() {
      global.clearTimeout(syncTimer);
      syncTimer = global.setTimeout(runSync, 400);
    }

    async function saveNote(note) {
      await sync.save(note);
      await reload();
      queueSync();
    }

    function sectionKey() { return ui.archive ? 'archive' : ui.pinnedOnly ? 'pinned' : ''; }

    /** Switches between all notes, pinned and archived; ?section= keeps it across reloads and links. */
    function setSection(key, silent) {
      ui.archive = key === 'archive';
      ui.pinnedOnly = key === 'pinned';
      if (!silent && global.history && global.location) {
        var url = new URL(global.location.href);
        if (key) url.searchParams.set('section', key);
        else url.searchParams.delete('section');
        global.history.replaceState(null, '', url.href);
      }
      draw();
    }

    function draw() {
      navs.forEach(function (it) { it.btn.classList.toggle('is-on', it.key === sectionKey()); });
      composerSlot.hidden = !ui.composing || ui.archive || ui.pinnedOnly;
      drawGrid();
    }

    /* composer: opened from the search field, the same editor as a note */
    function renderComposer() {
      composerSlot.textContent = '';
      composerSlot.hidden = !ui.composing;
      if (ui.composing) composerSlot.appendChild(composingBox(ui.composing));
    }

    function openComposer(asList, text) {
      if (ui.composing) { ui.composing.ed.focusBody(); return; }
      var n = KM().blank('');
      n.id = '';
      var d = { ed: null, box: null, draftId: '', saved: '', pending: Promise.resolve() };
      var ed = buildEditor(n, function () { scheduleDraft(); });
      d.ed = ed;
      if (asList) ed.setBody('- [ ] ' + (text || ''));
      else if (text) ed.setBody(text);
      ui.composing = d;
      renderComposer();
      global.setTimeout(function () { ed.focusBody(); }, 0);
    }

    function composingBox(d) {
      var box = el('div', 'k-composer is-open', { 'data-color': d.ed.getNote().color || '' });
      d.box = box;
      box.appendChild(btn('arrow-left', 'Retour', function () { closeComposer(true); }, 'k-phone k-back'));
      box.appendChild(d.ed.el);
      var bar = el('div', 'k-bar');
      var host = el('span', 'k-palette-host');
      host.appendChild(btn('palette', 'Couleur', function () {
        togglePalette(host, d.ed.getNote().color, function (c) {
          d.ed.patch({ color: c });
          box.setAttribute('data-color', c || '');
        });
      }));
      bar.appendChild(host);
      var close = el('button', 'k-close', { type: 'button', text: 'Fermer' });
      close.addEventListener('click', function () { closeComposer(true); });
      bar.appendChild(close);
      box.appendChild(bar);
      return box;
    }

    /* Drafts: what is typed is written to the device after a short pause, so a reload or a closed tab loses nothing. */
    var DRAFT_MS = 800;
    var draftTimer = 0;

    function scheduleDraft() {
      global.clearTimeout(draftTimer);
      draftTimer = global.setTimeout(flushDrafts, DRAFT_MS);
    }

    /** Writes the open composer and note dialog to the device without closing them. */
    function flushDrafts() {
      global.clearTimeout(draftTimer);
      var c = ui.composing;
      if (c) {
        var next = Object.assign({}, c.ed.getNote());
        if (KM().draftDue(next, c.saved)) {
          if (c.draftId) next.id = c.draftId; else delete next.id;
          var snap = KM().snapshot(next);
          c.pending = c.pending.then(function () { return sync.save(next); }).then(function (rec) { c.draftId = rec.id; c.saved = snap; }, function () {});
        }
      }
      var d = ui.dialog;
      if (d) {
        var cur = Object.assign({}, d.ed.getNote());
        var curSnap = KM().snapshot(cur);
        if (curSnap !== (d.saved || KM().snapshot(d.original))) {
          d.saved = curSnap;
          sync.save(cur).catch(function () { d.saved = ''; });
        }
      }
    }

    function closeComposer(save) {
      var d = ui.composing;
      if (!d) return;
      global.clearTimeout(draftTimer);
      clearStash();
      ui.composing = null;
      renderComposer();
      if (!save) return;
      var next = Object.assign({}, d.ed.getNote());
      // The last autosave may still be running: wait for it so the note keeps one id.
      d.pending.then(function () {
        if (KM().hasContent(next)) {
          if (d.draftId) next.id = d.draftId; else delete next.id;
          return KM().snapshot(next) === d.saved && d.draftId ? (reload(), queueSync()) : saveNote(next);
        }
        // Emptied after an autosave: the draft goes away instead of staying as a blank note.
        if (d.draftId) return sync.remove(d.draftId).then(reload);
      });
    }

    /* grid */
    function emptyState() {
      var e = el('div', 'k-empty');
      e.appendChild(icon(ui.archive ? 'archive' : ui.query ? 'search' : ui.pinnedOnly ? 'pin' : 'notes'));
      var txt = ui.archive ? 'Aucune note archivée' : ui.query ? 'Aucun résultat' : ui.pinnedOnly ? 'Aucune note épinglée' : '';
      if (txt) e.appendChild(el('p', '', { text: txt }));
      return e;
    }

    function setSort(id) {
      ui.sort = id;
      try { global.localStorage.setItem(SORT_KEY, id); } catch (e) { /* private mode: the choice lasts until reload */ }
      drawGrid();
    }

    /** Sort and eye buttons: always there, the eye is quieter when no note is hidden. */
    function drawToolbar() {
      var cur = KM().SORTS.filter(function (s) { return s.id === ui.sort; })[0] || KM().SORTS[0];
      sortBtn.textContent = '';
      sortBtn.appendChild(icon(cur.icon));
      sortBtn.appendChild(el('span', '', { text: cur.label }));
      sortBtn.title = 'Trier les notes';
      var count = ui.notes.filter(function (n) { return n.hide && !n.arch === !ui.archive; }).length;
      eyeBtn.textContent = '';
      eyeBtn.appendChild(icon(ui.showHidden ? 'eye' : 'eye-off'));
      if (count) eyeBtn.appendChild(el('span', '', { text: String(count) }));
      eyeBtn.title = ui.showHidden ? 'Masquer les notes masquées' : 'Afficher les notes masquées';
      eyeBtn.setAttribute('aria-label', eyeBtn.title);
      eyeBtn.setAttribute('aria-pressed', ui.showHidden ? 'true' : 'false');
      eyeBtn.classList.toggle('is-on', ui.showHidden);
      eyeBtn.classList.toggle('is-empty', !count);
    }

    // Every redraw (a drag, a pin, a new sort, a resize that changes the columns) glides the cards that moved to their new place.
    var FLIP_CARDS = { selector: '.k-card[data-id]', key: function (node) { return node.getAttribute('data-id'); } };
    function scrollParent(node) {
      for (var p = node.parentElement; p; p = p.parentElement) {
        var oy = global.getComputedStyle(p).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
      }
      return document.scrollingElement;
    }
    function drawGrid() {
      var flip = global.Flip && ui.loaded ? global.Flip.capture(gridArea, FLIP_CARDS) : null;
      // The rebuild empties the grid first, which can reset the scroll and would skew the glide.
      var scroller = flip ? scrollParent(gridArea) : null;
      var top = scroller ? scroller.scrollTop : 0;
      paintGrid();
      if (!flip) return;
      if (scroller) scroller.scrollTop = top;
      global.Flip.play(gridArea, FLIP_CARDS, flip);
    }
    function paintGrid() {
      if (global.ViewTabs && global.ViewTabs.showSection) {
        global.ViewTabs.showSection(sectionKey(), ui.loaded && {
          pinned: ui.notes.filter(function (n) { return n.pin && !n.arch; }).length,
          archive: ui.notes.filter(function (n) { return n.arch; }).length,
        });
      }
      gridArea.textContent = '';
      drawToolbar();
      var visible = ui.notes.filter(function (n) { return !ui.hidden[n.id] && (ui.showHidden || !n.hide); });
      var ranked = ui.ai && ui.ai.status === 'done' && ui.ai.ids && ui.ai.ids.length;
      if (ranked) {
        // The assistant's answer: its notes in its order (archived ones too), no groups, no drag.
        var byId = {};
        visible.forEach(function (n) { byId[n.id] = n; });
        lastCols = columnCount();
        section('', ui.ai.ids.map(function (id) { return byId[id]; }).filter(Boolean), true);
        return;
      }
      var list = KM().sortNotes(visible.filter(function (n) { return !!n.arch === ui.archive && (!ui.pinnedOnly || n.pin) && KM().matches(n, ui.query); }), ui.sort);
      if (!list.length) {
        gridArea.appendChild(emptyState());
        return;
      }
      lastCols = columnCount();
      var pinned = list.filter(function (n) { return n.pin; });
      var others = list.filter(function (n) { return !n.pin; });
      if (pinned.length && others.length) section('Épinglées', pinned);
      section(pinned.length && others.length ? 'Autres' : '', pinned.length && others.length ? others : list);
    }

    function section(label, notes, noDrag) {
      if (label) gridArea.appendChild(el('h2', 'k-section', { text: label }));
      var grid = el('div', 'k-grid');
      // Real columns, not CSS multi-columns: iOS WebKit overlaps text when a card is split across them.
      var count = columnCount();
      var cols = [];
      var load = [];
      for (var i = 0; i < count; i++) {
        cols.push(grid.appendChild(el('div', 'k-col')));
        load.push(0);
      }
      notes.forEach(function (n) {
        var at = load.indexOf(Math.min.apply(null, load));
        cols[at].appendChild(card(n, !noDrag && !ui.query.trim() && ui.sort === 'manual'));
        load[at] += 2 + (n.title ? 1 : 0) + String(n.body || '').split('\n').length;
      });
      gridArea.appendChild(grid);
    }

    function columnCount() {
      if (phone && phone.isList()) return 1;
      var w = gridArea.clientWidth || global.innerWidth || 360;
      return w <= 520 ? 2 : Math.max(1, Math.floor((w + 12) / 252));
    }
    function recount() {
      var n = columnCount();
      if (n !== lastCols && lastCols) { lastCols = n; drawGrid(); }
    }
    global.addEventListener('resize', recount);
    // The side panel opening, closing or being dragged changes the width without a window resize.
    if (global.ResizeObserver) new global.ResizeObserver(recount).observe(gridArea);

    function card(n, canDrag) {
      var done = KM().isDone(n);
      var c = el('article', 'k-card' + (done ? ' is-done' : '') + (n.hide ? ' is-hidden' : ''), { 'data-color': n.color || '', tabindex: '0', 'data-id': n.id });
      if (canDrag) bindReorder(c, n);
      c.appendChild(btn(n.pin ? 'pin-filled' : 'pin', n.pin ? 'Désépingler' : 'Épingler', function () {
        saveNote(Object.assign({}, n, { pin: !n.pin }));
      }, 'k-pin' + (n.pin ? ' is-on' : '')));
      if (n.title) c.appendChild(el('h3', 'k-card-title', { text: n.title }));
      var body = el('div', 'k-card-body dc-editor k-rich-view');
      // The heading that repeats the title is not shown twice; the checklist indexes still match the stored body.
      var shown = KM().bodyWithoutTitle(n.body, n.title);
      if (String(shown || '').trim()) global.KeepRich.renderInto(body, shown);
      body.addEventListener('click', function (e) {
        var li = e.target && e.target.tagName === 'LI' ? e.target : null;
        if (!li || !li.parentNode.classList.contains('dc-todo')) return;
        if (e.clientX - li.getBoundingClientRect().left > 26) return;
        e.stopPropagation();
        var at = Array.prototype.indexOf.call(body.querySelectorAll('ul.dc-todo > li'), li);
        var next = global.KeepRich.toggleTodoAt(n.body, at);
        saveNote(Object.assign({}, n, { body: KM().isFlatList(next) ? KM().sinkDone(next) : next }));
      });
      c.appendChild(body);
      var stamp = KM().dateStamp(n, ui.sort);
      if (stamp) c.appendChild(el('div', 'k-card-date', { text: stamp }));
      c.appendChild(cardFoot(n));
      c.appendChild(ring(n));
      c.addEventListener('click', function () { openDialog(n); });
      c.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target === c) openDialog(n); });
      c.addEventListener('contextmenu', function (e) {
        if (!global.ContextMenu || typeof global.ContextMenu.show !== 'function') return;
        e.preventDefault();
        global.ContextMenu.show({ clientX: e.clientX, clientY: e.clientY }, noteMenuItems(n));
      });
      return c;
    }

    /* progress ring (bottom right, fixed spot): click completes or reopens, press and drag up or right sets a % */
    function ring(n) {
      var pct = KM().clampPct(n.pct);
      var b = el('button', 'k-ring' + (pct > 0 ? ' has-pct' : ''), { type: 'button' });
      var svg = global.ProgressRing.create(pct);
      b.appendChild(svg);
      b.title = pct >= 100 ? 'Terminé · cliquer pour rouvrir' : pct > 0 ? pct + ' % · cliquer pour terminer' : 'Cliquer pour terminer, glisser pour régler';
      b.setAttribute('aria-label', b.title);
      global.ProgressRing.bindDrag(b, {
        get: function () { return pct; },
        onPreview: function (p) {
          global.ProgressRing.set(svg, p);
          b.classList.toggle('has-pct', p > 0);
          b.title = p + ' %';
        },
        onCommit: function (p) { setProgress(n, p); },
        onClick: function () { setProgress(n, pct >= 100 ? 0 : 100); },
      });
      return b;
    }

    function setProgress(n, p) {
      saveNote(Object.assign({}, n, { pct: p }));
    }

    /* drag a card onto another card of the same group (pinned or not) to move it before or after it */
    function groupOf(n) {
      return KM().sortNotes(ui.notes.filter(function (x) { return !ui.hidden[x.id] && !!x.arch === !!n.arch && !!x.pin === !!n.pin; }));
    }

    function dropSide(card, e) {
      var r = card.getBoundingClientRect();
      return e.clientY > r.top + r.height / 2 ? 'after' : 'before';
    }

    var mark = el('div', 'k-drop-mark');
    mark.hidden = true;

    function showMark(card, side) {
      var host = gridArea.getBoundingClientRect();
      var r = card.getBoundingClientRect();
      mark.style.left = (r.left - host.left) + 'px';
      mark.style.width = r.width + 'px';
      mark.style.top = ((side === 'after' ? r.bottom : r.top) - host.top - 6) + 'px';
      if (mark.parentNode !== gridArea) gridArea.appendChild(mark);
      mark.hidden = false;
    }

    function clearDrag() {
      ui.dragId = null;
      mark.hidden = true;
      gridArea.querySelectorAll('.k-card.is-dragging').forEach(function (c) { c.classList.remove('is-dragging'); });
    }

    function bindReorder(c, n) {
      c.draggable = true;
      c.addEventListener('dragstart', function (e) {
        ui.dragId = n.id;
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', n.id); } catch (err) { /* ignore */ }
        global.setTimeout(function () { c.classList.add('is-dragging'); }, 0);
      });
      c.addEventListener('dragend', clearDrag);
    }

    function dragTarget(e) {
      if (!ui.dragId) return null;
      var c = e.target && e.target.closest ? e.target.closest('.k-card') : null;
      if (!c || c.getAttribute('data-id') === ui.dragId) return null;
      var dragged = ui.notes.filter(function (x) { return x.id === ui.dragId; })[0];
      var over = ui.notes.filter(function (x) { return x.id === c.getAttribute('data-id'); })[0];
      // Pinned and other notes are separate groups: a drop across them is refused (the pin moves a note between groups).
      if (!dragged || !over || !!dragged.pin !== !!over.pin || !!dragged.arch !== !!over.arch) return null;
      return { el: c, note: over, dragged: dragged, side: dropSide(c, e) };
    }

    gridArea.addEventListener('dragover', function (e) {
      var t = dragTarget(e);
      if (!t) { mark.hidden = true; return; }
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      showMark(t.el, t.side);
    });
    gridArea.addEventListener('drop', function (e) {
      var t = dragTarget(e);
      clearDrag();
      if (!t) return;
      e.preventDefault();
      var group = groupOf(t.dragged);
      var rest = group.filter(function (x) { return x.id !== t.dragged.id; });
      var at = rest.map(function (x) { return x.id; }).indexOf(t.note.id) + (t.side === 'after' ? 1 : 0);
      var plan = KM().reorderPlan(group, t.dragged.id, at);
      if (!plan.length) return;
      Promise.all(plan.map(function (ch) {
        return store.get(ch.id).then(function (rec) { return sync.save(Object.assign({}, rec, { ord: ch.ord })); });
      })).then(reload).then(queueSync);
    });

    /* undo toast (Ctrl+Z too): archive and delete act at once and can be taken back */
    var toast = null;
    var toastTimer = null;

    function showToast(text, undo) {
      if (toast) toast.remove();
      global.clearTimeout(toastTimer);
      toast = el('div', 'k-toast', { role: 'status' });
      toast.appendChild(el('span', '', { text: text }));
      var b = el('button', 'k-toast-undo', { type: 'button', text: 'Annuler' });
      b.addEventListener('click', function () { runUndo(); });
      toast.appendChild(b);
      document.body.appendChild(toast);
      ui.undo = undo;
      toastTimer = global.setTimeout(hideToast, 6000);
    }

    function hideToast() {
      if (toast) toast.remove();
      toast = null;
      ui.undo = null;
    }

    function runUndo() {
      var fn = ui.undo;
      hideToast();
      if (fn) fn();
    }

    document.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || String(e.key).toLowerCase() !== 'z' || !ui.undo) return;
      var tg = e.target;
      if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA)$/.test(tg.tagName))) return;
      e.preventDefault();
      runUndo();
    });

    /** Sets a note's archive flag at once; the toast takes it back. `next` is the note to save (it may carry unsaved edits). */
    function archiveNote(next, wasArchived) {
      saveNote(next);
      showToast(wasArchived ? 'Note désarchivée' : 'Note archivée', function () {
        store.get(next.id).then(function (rec) { return rec && saveNote(Object.assign({}, rec, { arch: wasArchived })); });
      });
    }

    /** Hides a note from the grid (or shows it again) at once; the toast takes it back. */
    function hideNote(n) {
      var was = !!n.hide;
      saveNote(Object.assign({}, n, { hide: !was }));
      showToast(was ? 'Note affichée' : 'Note masquée', function () {
        store.get(n.id).then(function (rec) { return rec && saveNote(Object.assign({}, rec, { hide: was })); });
      });
    }

    function deleteNote(n) {
      store.get(n.id).then(function (rec) {
        if (!rec) return;
        return sync.remove(n.id).then(reload).then(queueSync).then(function () {
          showToast('Note supprimée', function () {
            store.get(rec.id).then(function (cur) {
              // Still marked deleted here: bring it back. Already gone from Trello: recreate it from its content.
              if (cur) return store.put(Object.assign({}, rec, { deleted: false })).then(reload).then(queueSync);
              var copy = Object.assign({}, rec);
              delete copy.id;
              return saveNote(copy);
            });
          });
        });
      });
    }

    function duplicateNote(n) {
      var copy = Object.assign({}, n, { ord: null, rev: 1, props: null });
      delete copy.id;
      delete copy.updatedAt;
      saveNote(copy);
    }

    /* right-click menu of a note: the same actions as the card, plus open, finish, convert, duplicate and delete */
    function noteMenuItems(n) {
      var colors = [{ color: '', label: 'Sans couleur' }].concat(KM().COLORS.map(function (c) {
        return { color: c, label: COLOR_LABEL[c] };
      }));
      var done = KM().isDone(n);
      var list = KM().isList(n.body);
      return [
        { title: n.title || 'Note' },
        { id: 'open', label: 'Ouvrir', icon: 'arrows-maximize', action: function () { openDialog(n); } },
        {
          id: 'done',
          label: done ? 'Rouvrir' : 'Terminer',
          icon: done ? 'rotate' : 'circle-check',
          success: !done,
          action: function () { setProgress(n, done ? 0 : 100); },
        },
        { sep: true },
        { id: 'pin', label: n.pin ? 'Désépingler' : 'Épingler', icon: n.pin ? 'pin-filled' : 'pin', action: function () { saveNote(Object.assign({}, n, { pin: !n.pin })); } },
        {
          id: 'color',
          label: 'Couleur',
          icon: 'palette',
          children: colors.map(function (c) {
            return { id: 'color-' + (c.color || 'none'), label: c.label, checked: (n.color || '') === c.color, action: function () { saveNote(Object.assign({}, n, { color: c.color })); } };
          }),
        },
        {
          id: 'convert',
          label: list ? 'Convertir en texte' : 'Convertir en liste',
          icon: list ? 'align-left' : 'checkbox',
          action: function () { saveNote(Object.assign({}, n, { body: list ? KM().toText(n.body) : KM().toList(n.body) })); },
        },
        { id: 'duplicate', label: 'Dupliquer', icon: 'copy', action: function () { duplicateNote(n); } },
        { sep: true },
        { id: 'hide', label: n.hide ? 'Afficher' : 'Masquer', icon: n.hide ? 'eye' : 'eye-off', action: function () { hideNote(n); } },
        { id: 'archive', label: n.arch ? 'Désarchiver' : 'Archiver', icon: n.arch ? 'archive-off' : 'archive', action: function () { archiveNote(Object.assign({}, n, { arch: !n.arch }), !!n.arch); } },
        { id: 'delete', label: 'Supprimer', icon: 'trash', danger: true, action: function () { deleteNote(n); } },
      ];
    }

    /* hover actions under the card: colour and archive */
    function cardFoot(n) {
      var foot = el('div', 'k-card-foot');
      var host = el('span', 'k-palette-host');
      host.appendChild(btn('palette', 'Couleur', function () {
        togglePalette(host, n.color, function (c) { saveNote(Object.assign({}, n, { color: c })); });
      }));
      foot.appendChild(host);
      foot.appendChild(btn(n.hide ? 'eye' : 'eye-off', n.hide ? 'Afficher' : 'Masquer', function () { hideNote(n); }));
      foot.appendChild(btn(n.arch ? 'archive-off' : 'archive', n.arch ? 'Désarchiver' : 'Archiver', function () {
        archiveNote(Object.assign({}, n, { arch: !n.arch }), !!n.arch);
      }));
      return foot;
    }

    /* note dialog: edits a copy; closing saves what changed */
    function openDialog(n) {
      closeDialog(true);
      var original = Object.assign({}, n);
      var ed = buildEditor(n, function () { scheduleDraft(); });
      var shade = el('div', 'k-shade');
      var box = el('div', 'k-dialog', { role: 'dialog', 'aria-modal': 'true', 'data-color': n.color || '' });

      // Fullscreen on a phone: a way back at the top left (hidden on wide screens, where the note floats over the list).
      box.appendChild(btn('arrow-left', 'Retour', function () { closeDialog(true); }, 'k-phone k-back'));
      var top = el('div', 'k-top');
      var pinBtn = btn(n.pin ? 'pin-filled' : 'pin', n.pin ? 'Désépingler' : 'Épingler', function () {
        var pinned = !ed.getNote().pin;
        ed.patch({ pin: pinned });
        setIcon(pinBtn, pinned ? 'pin-filled' : 'pin');
        pinBtn.classList.toggle('is-on', pinned);
      }, n.pin ? 'is-on' : '');
      top.appendChild(pinBtn);
      box.appendChild(top);
      box.appendChild(ed.el);

      var bar = el('div', 'k-bar');
      var host = el('span', 'k-palette-host');
      host.appendChild(btn('palette', 'Couleur', function () {
        togglePalette(host, ed.getNote().color, function (c) {
          ed.patch({ color: c });
          box.setAttribute('data-color', c || '');
        });
      }));
      bar.appendChild(host);
      bar.appendChild(btn(n.arch ? 'archive-off' : 'archive', n.arch ? 'Désarchiver' : 'Archiver', function () {
        ui.dialog = null;
        shade.remove();
        if (global.ItemUrl) global.ItemUrl.clear('note', original.id);
        archiveNote(Object.assign({}, ed.getNote(), { arch: !original.arch }), !!original.arch);
      }));
      bar.appendChild(btn('trash', 'Supprimer', function () {
        ui.dialog = null;
        shade.remove();
        if (global.ItemUrl) global.ItemUrl.clear('note', original.id);
        deleteNote(original);
      }));
      var close = el('button', 'k-close', { type: 'button', text: 'Fermer' });
      close.addEventListener('click', function () { closeDialog(true); });
      bar.appendChild(close);
      box.appendChild(bar);

      shade.appendChild(box);
      // Close only when the press AND the release are on the backdrop (a text-selection drag ending there is not a click).
      var pressedShade = false;
      shade.addEventListener('mousedown', function (e) { pressedShade = e.target === shade; });
      shade.addEventListener('click', function (e) { if (e.target === shade && pressedShade) closeDialog(true); pressedShade = false; });
      document.body.appendChild(shade);
      ui.dialog = { shade: shade, ed: ed, original: original };
      if (global.ItemUrl) global.ItemUrl.set('note', n.id, n.title || String(n.body || '').split('\n')[0]);
    }

    function closeDialog(save) {
      var d = ui.dialog;
      if (!d) return;
      ui.dialog = null;
      clearStash();
      d.shade.remove();
      if (global.ItemUrl) global.ItemUrl.clear('note', d.original.id);
      if (!save) return;
      var next = d.ed.getNote();
      if (KM().snapshot(next) === (d.saved || KM().snapshot(d.original))) { if (d.saved) { reload(); queueSync(); } return; }
      saveNote(next);
    }

    // A closing tab or Trello popup may never fire a click: write the drafts as soon as the page is hidden. The device
    // database answers too late for an unloading page, so a synchronous copy goes to localStorage and is replayed on the next load.
    function stashDrafts() {
      var list = [];
      if (ui.composing) {
        var c = Object.assign({}, ui.composing.ed.getNote());
        if (KM().hasContent(c)) { if (ui.composing.draftId) c.id = ui.composing.draftId; else delete c.id; list.push(c); }
      }
      if (ui.dialog) list.push(Object.assign({}, ui.dialog.ed.getNote()));
      try {
        if (list.length) global.localStorage.setItem(STASH_KEY, JSON.stringify(list));
        else global.localStorage.removeItem(STASH_KEY);
      } catch (e) { /* private mode or full: the database write below still runs */ }
    }
    function clearStash() { try { global.localStorage.removeItem(STASH_KEY); } catch (e) { /* nothing stored */ } }
    function onHide() { stashDrafts(); flushDrafts(); }
    global.addEventListener('pagehide', onHide);
    global.addEventListener('beforeunload', stashDrafts);
    document.addEventListener('visibilitychange', function () { if (document.hidden) onHide(); else clearStash(); });

    /** Replays what a closed page had no time to save. */
    async function recoverStash() {
      var list = [];
      try {
        list = JSON.parse(global.localStorage.getItem(STASH_KEY) || '[]');
        global.localStorage.removeItem(STASH_KEY);
      } catch (e) { return; }
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (!n || !KM().hasContent(n)) continue;
        var rec = n.id ? await store.get(n.id) : null;
        if (rec && KM().snapshot(rec) === KM().snapshot(n)) continue;
        if (!rec) delete n.id;
        await sync.save(n);
      }
    }

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (ui.dialog) closeDialog(true);
      else closeComposer(true);
    });

    /* sync triggers */
    global.addEventListener('online', function () { ui.status = 'idle'; runSync(); });
    global.addEventListener('offline', function () { setStatus('offline', 0); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) runSync(); });
    global.setInterval(function () {
      if (!document.hidden && !ui.dialog && !ui.composing && global.navigator.onLine !== false) runSync();
    }, POLL_MS);

    if (global.ViewTabs && global.ViewTabs.onSection) global.ViewTabs.onSection(setSection);
    setSection(new URLSearchParams((global.location && global.location.search) || '').get('section') || '', true);
    renderComposer();
    recoverStash().catch(function () {}).then(reload).then(function () {
      if (global.ItemUrl) global.ItemUrl.restore('note', function (id) {
        var note = ui.notes.filter(function (n) { return n.id === id; })[0];
        if (!note) return false;
        openDialog(note);
      });
    }).then(runSync);
    return { reload: reload, sync: runSync };
  }

  global.KeepUI = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
