/*
 * Role: "Partager", the public progress links of a board, opened from the tab-strip tools of every view that loads
 * the board (nav-tools.js). One popup, two screens:
 *  - the links: ring and percent, address, Copier, Ouvrir, Modifier, Retirer (asks once), and a new link;
 *  - one link: page title, a few words, and the tick tree projects → cards → sub tasks (ShareModel).
 * A link is a snapshot of the ticked part of the board (Trello stays the source of truth). It is republished when
 * the popup opens and, quietly, at most every 10 min when a view loads (autoSync), so the public page keeps up.
 * The edit keys live in this browser (localStorage per board): another browser sees no links to manage.
 * Exposes window.ShareDialog = { available, open, autoSync }.
 */
(function (global) {
  'use strict';

  var API = '/share/api/views';
  var STORE = 'tp-share-links:';
  var SYNC_EVERY_MS = 10 * 60 * 1000;

  function SM() { return global.ShareModel; }

  /** The popup needs the board loader, the goal map and the completion rules: the main views load all three. */
  function available() {
    return !!(global.ShareModel && global.GanttTrello && global.GanttTrello.loadBoard && global.CompletionTrello);
  }

  function client() {
    var PT = global.PriorityTrello;
    if (PT && typeof PT.createIframeClientDeferred === 'function') return PT.createIframeClientDeferred();
    return Promise.resolve(global.TrelloPowerUp && global.TrelloPowerUp.iframe ? global.TrelloPowerUp.iframe() : null);
  }

  function boardOf(t) {
    try {
      var ctx = t && typeof t.getContext === 'function' ? t.getContext() : null;
      return (ctx && ctx.board) || 'local';
    } catch (e) {
      return 'local';
    }
  }

  function readStore(board) {
    try {
      var v = JSON.parse(global.localStorage.getItem(STORE + board) || 'null');
      return v && Array.isArray(v.links) ? v : { links: [], syncedAt: 0 };
    } catch (e) {
      return { links: [], syncedAt: 0 };
    }
  }
  function writeStore(board, v) {
    try { global.localStorage.setItem(STORE + board, JSON.stringify(v)); } catch (e) { /* private mode: the links live until the tab closes */ }
  }

  /** The board as projects → cards → sub tasks. */
  async function loadTree(t) {
    var board = await global.GanttTrello.loadBoard(t);
    var goals = null;
    try {
      if (global.MindmapGoalsTrello && global.MindmapGoalsTrello.load) goals = await global.MindmapGoalsTrello.load(t);
    } catch (e) { goals = null; }
    var places = goals && global.WorkOS && global.WorkOS.places ? global.WorkOS.places(goals) : {};
    var projects = ((goals && goals.nodes) || []).filter(function (n) { return n && n.level === 'project'; });
    var CT = global.CompletionTrello;
    return SM().buildTree(board.cards || [], places, projects, {
      progressOf: function (item) { return CT.itemProgress ? CT.itemProgress(item) : item.progress; },
      estimateOf: function (item) { return CT.itemAggregateEstimateMinutes ? CT.itemAggregateEstimateMinutes(item) : item.estimate; },
    });
  }

  /** The site of this copy of Blue List (brand.js), or the page's own origin when brand.js is not loaded. */
  function siteOrigin() {
    var brand = global.PriorityBrand;
    return (brand && brand.siteOrigin) || (global.location && global.location.origin) || '';
  }

  function publicUrl(id) {
    return siteOrigin() + '/share?v=' + encodeURIComponent(id);
  }

  /** The API lives on the site; the Power-Up pages are served from there too (and /app forwards it). */
  function apiBase() {
    var host = global.location && global.location.host;
    var site = siteOrigin();
    return !site || site.replace(/^https?:\/\//, '') === host || /^localhost(:\d+)?$/.test(host || '') ? '' : site;
  }

  async function call(method, path, body, key) {
    var headers = { 'content-type': 'application/json' };
    if (key) headers['x-share-key'] = key;
    var res = await fetch(apiBase() + path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined });
    if (method === 'DELETE' && res.status === 404) return {};
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  function publish(link, tree) {
    return call('POST', API, { view: SM().snapshot(link, tree) });
  }
  function republish(link, tree) {
    return call('PUT', API + '/' + link.id, { view: SM().snapshot(link, tree) }, link.key);
  }

  /** Republishes every link of the board, at most every 10 min. Quiet: a failure waits for the next view. */
  async function autoSync() {
    if (!available()) return;
    var t = await client();
    if (!t) return;
    var board = boardOf(t);
    var store = readStore(board);
    if (!store.links.length || Date.now() - (store.syncedAt || 0) < SYNC_EVERY_MS) return;
    var tree = await loadTree(t);
    await Promise.all(store.links.map(function (l) { return republish(l, tree).catch(function () {}); }));
    store = readStore(board);
    store.syncedAt = Date.now();
    writeStore(board, store);
  }

  /* ── DOM ─────────────────────────────────────────────────────────────── */

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function button(icon, label, cls, run, iconOnly) {
    var b = el('button', 'sd-btn' + (cls ? ' ' + cls : ''));
    b.type = 'button';
    b.appendChild(el('i', 'ti ti-' + icon));
    if (iconOnly) {
      b.title = label;
      b.setAttribute('aria-label', label);
    } else b.appendChild(el('span', null, label));
    b.addEventListener('click', run);
    return b;
  }
  function ring(progress) {
    return global.ProgressRing ? global.ProgressRing.create(progress) : el('span', null, '');
  }

  var current = null;

  function close() {
    if (!current) return;
    current.root.remove();
    document.removeEventListener('keydown', current.onKey, true);
    if (current.prevFocus && current.prevFocus.focus) current.prevFocus.focus();
    current = null;
  }

  async function open() {
    if (!available()) return false;
    close();
    var t = await client();
    var board = boardOf(t);
    var state = { tree: null, error: '', sync: {}, confirm: '', edit: null, busy: false, failed: false };
    var root = el('div', 'sd-scrim');
    var card = el('div', 'sd-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', 'Partager l’avancement');
    root.appendChild(card);
    root.addEventListener('mousedown', function (e) { if (e.target === root) close(); });
    var onKey = function (e) { if (e.key === 'Escape') { e.stopPropagation(); if (state.edit) { state.edit = null; render(); } else close(); } };
    document.addEventListener('keydown', onKey, true);
    current = { root: root, onKey: onKey, prevFocus: document.activeElement };
    document.body.appendChild(root);

    function links() { return readStore(board).links; }
    function saveLinks(list) {
      var s = readStore(board);
      s.links = list;
      writeStore(board, s);
    }

    function header(title, back) {
      var head = el('div', 'sd-head');
      if (back) head.appendChild(button('chevron-left', 'Retour', 'is-ghost', back, true));
      head.appendChild(el('h2', 'sd-title', title));
      head.appendChild(button('x', 'Fermer', 'is-ghost sd-close', close, true));
      return head;
    }

    function linkRow(link) {
      var picked = SM().pickTree(state.tree || [], (function () { var s = {}; link.chosen.forEach(function (id) { s[id] = true; }); return s; })());
      var p = state.tree ? SM().rollupAll(picked).progress : null;
      var row = el('li', 'sd-link');
      var top = el('div', 'sd-link-top');
      top.appendChild(ring(p || 0));
      top.appendChild(el('span', 'sd-link-title', link.title));
      top.appendChild(el('span', 'sd-link-pct', p == null ? '' : Math.round(p) + '\u00a0%'));
      row.appendChild(top);
      row.appendChild(el('span', 'sd-url', publicUrl(link.id)));
      var actions = el('div', 'sd-actions');
      if (state.confirm === link.id) {
        actions.appendChild(el('span', 'sd-ask', 'Retirer ce lien ? La page ne s’ouvrira plus.'));
        actions.appendChild(button('x', 'Annuler', 'is-ghost', function () { state.confirm = ''; render(); }));
        actions.appendChild(button('trash', 'Retirer', 'is-danger', function () {
          call('DELETE', API + '/' + link.id, null, link.key).then(function () {
            saveLinks(links().filter(function (l) { return l.id !== link.id; }));
            state.confirm = '';
            render();
          }, function () { state.sync[link.id] = 'failed'; state.confirm = ''; render(); });
        }));
      } else {
        var copy = button('copy', 'Copier le lien', '', function () {
          var done = function () { copy.lastChild.textContent = 'Lien copié'; setTimeout(function () { copy.lastChild.textContent = 'Copier le lien'; }, 1800); };
          if (navigator.clipboard) navigator.clipboard.writeText(publicUrl(link.id)).then(done, function () {});
        });
        actions.appendChild(copy);
        actions.appendChild(button('external-link', 'Ouvrir', 'is-ghost', function () { global.open(publicUrl(link.id), '_blank', 'noopener'); }));
        actions.appendChild(button('pencil', 'Modifier', 'is-ghost', function () { state.edit = { id: link.id, title: link.title, note: link.note || '', chosen: link.chosen.slice() }; render(); }));
        actions.appendChild(button('trash', 'Retirer le lien', 'is-ghost', function () { state.confirm = link.id; render(); }, true));
        var s = state.sync[link.id];
        var st = el('span', 'sd-sync' + (s === 'failed' ? ' is-error' : ''), s === 'busy' ? 'Mise à jour…' : s === 'failed' ? 'Mise à jour impossible' : s === 'ok' ? 'À jour' : '');
        st.setAttribute('role', 'status');
        actions.appendChild(st);
      }
      row.appendChild(actions);
      return row;
    }

    function listScreen() {
      card.appendChild(header('Partager l’avancement'));
      var list = links();
      if (!list.length) {
        var empty = el('div', 'sd-empty');
        empty.appendChild(el('i', 'ti ti-world'));
        empty.appendChild(el('p', null, 'Un lien public montre les projets et les tâches de votre choix, avec leur avancement, à qui vous voulez.'));
        card.appendChild(empty);
      } else {
        var ul = el('ul', 'sd-links');
        list.forEach(function (l) { ul.appendChild(linkRow(l)); });
        card.appendChild(ul);
      }
      var foot = el('div', 'sd-foot');
      if (state.error) foot.appendChild(el('span', 'sd-error', state.error));
      var add = button('plus', 'Nouveau lien public', 'is-primary', function () { state.edit = { id: '', title: 'Mon avancement', note: '', chosen: (state.tree || []).map(function (g) { return g.id; }) }; render(); });
      add.disabled = !state.tree || !state.tree.length;
      foot.appendChild(add);
      card.appendChild(foot);
    }

    function treeRows(items, depth, box) {
      items.forEach(function (node) {
        var tick = SM().tickOf(state.tree, state.edit.chosen, node.id);
        var label = el('label', 'sd-pick' + (node.project ? ' is-project' : ''));
        label.style.paddingInlineStart = 4 + depth * 22 + 'px';
        var input = el('input');
        input.type = 'checkbox';
        input.checked = tick === 'on';
        input.indeterminate = tick === 'some';
        input.addEventListener('change', function () { state.edit.chosen = SM().toggleChosen(state.tree, state.edit.chosen, node.id); render(); });
        label.appendChild(input);
        label.appendChild(ring(SM().rollup(node).progress));
        label.appendChild(el('span', 'sd-pick-title', node.title));
        var r = SM().rollup(node);
        label.appendChild(el('span', 'sd-pick-side', r.estimate ? SM().formatMinutes(r.estimate) : ''));
        box.appendChild(label);
        if (node.children && node.children.length) treeRows(node.children, depth + 1, box);
      });
    }

    function editScreen() {
      var ed = state.edit;
      var isNew = !ed.id;
      card.appendChild(header(isNew ? 'Nouveau lien public' : 'Modifier le lien', function () { state.edit = null; render(); }));
      var title = el('input', 'sd-input');
      title.type = 'text';
      title.maxLength = 200;
      title.value = ed.title;
      title.setAttribute('aria-label', 'Titre de la page');
      title.placeholder = 'Titre de la page';
      title.addEventListener('input', function () { ed.title = title.value; save.disabled = !canSave(); });
      var note = el('textarea', 'sd-input sd-note');
      note.rows = 2;
      note.maxLength = 1000;
      note.value = ed.note;
      note.placeholder = 'Un mot pour la personne';
      note.setAttribute('aria-label', 'Un mot pour la personne');
      note.addEventListener('input', function () { ed.note = note.value; });
      card.appendChild(title);
      card.appendChild(note);
      card.appendChild(el('div', 'sd-label', 'Ce qui est visible'));
      var box = el('div', 'sd-tree');
      treeRows(state.tree || [], 0, box);
      card.appendChild(box);
      card.appendChild(el('p', 'sd-hint', ed.chosen.length ? 'Toute personne qui a le lien voit les titres et l’avancement cochés ici.' : 'Cochez au moins un projet ou une tâche.'));
      var foot = el('div', 'sd-foot');
      if (state.failed) foot.appendChild(el('span', 'sd-error', 'La publication a échoué. Réessayez.'));
      foot.appendChild(button('x', 'Annuler', 'is-ghost', function () { state.edit = null; render(); }));
      function canSave() { return !state.busy && ed.chosen.length > 0 && ed.title.trim().length > 0; }
      var save = button(isNew ? 'world-upload' : 'device-floppy', isNew ? 'Publier' : 'Enregistrer', 'is-primary', function () {
        state.busy = true;
        state.failed = false;
        save.disabled = true;
        var link = { id: ed.id, title: ed.title.trim(), note: ed.note.trim(), chosen: ed.chosen.slice() };
        var job = isNew
          ? publish(link, state.tree).then(function (r) { link.id = r.id; link.key = r.key; saveLinks([link].concat(links())); })
          : (function () {
              var old = links().filter(function (l) { return l.id === ed.id; })[0];
              link.key = old && old.key;
              return republish(link, state.tree).then(function () { saveLinks(links().map(function (l) { return l.id === link.id ? link : l; })); });
            })();
        job.then(function () {
          state.busy = false;
          state.sync[link.id] = 'ok';
          state.edit = null;
          render();
        }, function () {
          state.busy = false;
          state.failed = true;
          render();
        });
      });
      save.disabled = !canSave();
      foot.appendChild(save);
      card.appendChild(foot);
    }

    function render() {
      var focusTitle = state.edit && !card.querySelector('.sd-input');
      card.textContent = '';
      if (!state.tree && !state.error) {
        card.appendChild(header('Partager l’avancement'));
        card.appendChild(el('div', 'sd-loading', 'Chargement des projets…'));
        return;
      }
      if (state.edit) editScreen();
      else listScreen();
      if (focusTitle) { var i = card.querySelector('.sd-input'); if (i) i.focus(); }
    }

    render();
    loadTree(t).then(function (tree) {
      state.tree = tree;
      render();
      // Opening the popup brings every link up to date.
      links().forEach(function (l) {
        state.sync[l.id] = 'busy';
        republish(l, tree).then(function () { state.sync[l.id] = 'ok'; if (current) render(); }, function () { state.sync[l.id] = 'failed'; if (current) render(); });
      });
      var s = readStore(board);
      s.syncedAt = Date.now();
      writeStore(board, s);
      render();
    }, function () {
      state.error = 'Impossible de charger les cartes.';
      state.tree = [];
      render();
    });
    return true;
  }

  global.ShareDialog = { available: available, open: open, autoSync: autoSync };
})(typeof window !== 'undefined' ? window : this);
