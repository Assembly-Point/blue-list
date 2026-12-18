/*
 * Role: Ctrl+F / Cmd+F search. Names are normalized once into an index; each keystroke only scores
 * that index and paints a short list, so a project or a task opens without waiting on the network.
 * The last row sends the same words to the assistant dock (a question, no board edit).
 *
 *   QuickFind.collect(cards, extra) -> records
 *   QuickFind.buildIndex(records) -> index
 *   QuickFind.search(index, query, limit, recent) -> [{ id, name, kind, hint }]
 *     kind: 'project' | 'task' | 'doc' | 'entity'
 *     recent: [{ id, kind }] floated first when the query is empty
 *
 * Cards come from the command palette already mounted by the view. Projects, documents and entities
 * are read from the page (data-iso-project, data-project, .dc-item, .en-row).
 */
(function (global) {
  'use strict';

  var LIMIT = 12;
  var RECENT_KEY = 'tp-quick-find-recent';
  var KIND_LABEL = { project: 'Projet', task: 'Tâche', doc: 'Document', entity: 'Entité' };
  var KIND_ICON = { project: 'stack-2', task: 'checkbox', doc: 'file-text', entity: 'puzzle' };
  var KIND_ORDER = { project: 0, task: 1, doc: 2, entity: 3 };
  // Headers over the result groups (plural, unlike the per-row KIND_LABEL).
  var GROUP_LABEL = { project: 'Projets', task: 'Tâches', doc: 'Documents', entity: 'Entités' };

  var bound = null;
  var ui = null;

  function norm(s) {
    var t = String(s == null ? '' : s).toLowerCase();
    return typeof t.normalize === 'function' ? t.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : t;
  }

  function wordsOf(s) {
    return norm(s).split(/[^a-z0-9]+/).filter(Boolean);
  }

  function keyOf(kind, id) {
    return kind + '\0' + id;
  }

  /** Cards from the view, plus projects carried on them, plus anything already collected (the page). */
  function collect(cards, extra) {
    var out = [];
    var seen = Object.create(null);
    function add(r) {
      if (!r || r.id == null || r.id === '') return;
      var kind = r.kind === 'project' || r.kind === 'doc' || r.kind === 'entity' ? r.kind : 'task';
      var name = String(r.name == null ? '' : r.name).replace(/\s+/g, ' ').trim();
      if (!name) name = kind === 'task' ? 'Sans titre' : '';
      if (!name || (kind === 'project' && norm(name) === 'sans projet')) return;
      var id = String(r.id);
      var k = keyOf(kind, id);
      if (seen[k]) return;
      seen[k] = true;
      out.push({ id: id, name: name, kind: kind, hint: r.hint ? String(r.hint) : '' });
    }
    (cards || []).forEach(function (c) {
      if (!c) return;
      add({ id: c.id, name: c.name, kind: c.kind || 'task', hint: c.hint || '' });
      if (c.projectId && c.project) add({ id: c.projectId, name: c.project, kind: 'project' });
    });
    (extra || []).forEach(add);
    return out;
  }

  function buildIndex(records) {
    var items = [];
    (records || []).forEach(function (r) {
      if (!r || !r.id || !r.name) return;
      var name = String(r.name).replace(/\s+/g, ' ').trim();
      if (!name) return;
      items.push({
        id: String(r.id),
        name: name,
        kind: r.kind || 'task',
        hint: r.hint ? String(r.hint) : '',
        norm: norm(name),
        hintNorm: norm(r.hint || ''),
        tokens: wordsOf(name).concat(wordsOf(r.hint || '')),
      });
    });
    return { items: items };
  }

  /** Query characters appear in order, with at most two extra letters in the span. */
  function loose(name, q) {
    if (!q || q.length < 3) return false;
    var i = 0;
    var j = 0;
    var start = -1;
    while (i < name.length && j < q.length) {
      if (name.charAt(i) === q.charAt(j)) {
        if (start < 0) start = i;
        j++;
      }
      i++;
    }
    return j === q.length && start >= 0 && (i - start) <= q.length + 2;
  }

  function hitOf(it) {
    return { id: it.id, name: it.name, kind: it.kind, hint: it.hint };
  }

  function findItem(items, rec) {
    var i;
    for (i = 0; i < items.length; i++) {
      if (items[i].id === rec.id && items[i].kind === (rec.kind || 'task')) return items[i];
    }
    return null;
  }

  function scoreItem(it, q, words) {
    var name = it.norm;
    var tokens = it.tokens;
    var w;
    var t;
    for (w = 0; w < words.length; w++) {
      var word = words[w];
      var ok = name.indexOf(word) !== -1 || it.hintNorm.indexOf(word) !== -1;
      if (!ok) {
        for (t = 0; t < tokens.length; t++) {
          if (tokens[t].indexOf(word) !== -1) { ok = true; break; }
        }
      }
      if (!ok) return 0;
    }
    var score = 100 - Math.min(name.length, 40);
    if (name === q) score += 800;
    else if (name.indexOf(q) === 0) score += 500;
    else if (name.indexOf(q) !== -1) score += 200;
    for (w = 0; w < words.length; w++) {
      for (t = 0; t < tokens.length; t++) {
        if (tokens[t] === words[w]) score += 120;
        else if (tokens[t].indexOf(words[w]) === 0) score += 80;
      }
    }
    if (it.kind === 'project') score += 8;
    return score;
  }

  function search(index, query, limit, recent) {
    var items = (index && index.items) || [];
    var cap = limit || LIMIT;
    var q = norm(query).trim();
    var i;
    if (!q) {
      var used = Object.create(null);
      var ordered = [];
      (recent || []).forEach(function (r) {
        if (!r) return;
        var it = findItem(items, r);
        if (!it || used[keyOf(it.kind, it.id)]) return;
        used[keyOf(it.kind, it.id)] = true;
        ordered.push(it);
      });
      items.forEach(function (it) {
        if (it.kind === 'project' && !used[keyOf(it.kind, it.id)]) ordered.push(it);
      });
      items.forEach(function (it) {
        if (it.kind !== 'project' && !used[keyOf(it.kind, it.id)]) ordered.push(it);
      });
      return ordered.slice(0, cap).map(hitOf);
    }
    var words = wordsOf(q);
    if (!words.length) return [];
    var recentBoost = Object.create(null);
    (recent || []).forEach(function (r) {
      if (r && r.id) recentBoost[keyOf(r.kind || 'task', r.id)] = 40;
    });
    var scored = [];
    for (i = 0; i < items.length; i++) {
      var s = scoreItem(items[i], q, words);
      if (!s && loose(items[i].norm, q.replace(/[^a-z0-9]+/g, ''))) s = 30;
      if (!s) continue;
      s += recentBoost[keyOf(items[i].kind, items[i].id)] || 0;
      scored.push({ it: items[i], s: s });
    }
    scored.sort(function (a, b) {
      if (b.s !== a.s) return b.s - a.s;
      var ka = KIND_ORDER[a.it.kind] == null ? 9 : KIND_ORDER[a.it.kind];
      var kb = KIND_ORDER[b.it.kind] == null ? 9 : KIND_ORDER[b.it.kind];
      if (ka !== kb) return ka - kb;
      return a.it.name < b.it.name ? -1 : a.it.name > b.it.name ? 1 : 0;
    });
    var out = [];
    var seen = Object.create(null);
    for (i = 0; i < scored.length && out.length < cap; i++) {
      var k = keyOf(scored[i].it.kind, scored[i].it.id);
      if (seen[k]) continue;
      seen[k] = true;
      out.push(hitOf(scored[i].it));
    }
    return out;
  }

  function textIn(el, sel) {
    var n = el.querySelector && el.querySelector(sel);
    return n && n.textContent ? n.textContent.replace(/\s+/g, ' ').trim() : '';
  }

  function domRecords() {
    var doc = global.document;
    if (!doc || !doc.querySelectorAll) return [];
    var out = [];
    function take(list, kind, nameOf) {
      Array.prototype.forEach.call(list, function (el) {
        if (!el || (el.classList && el.classList.contains('is-free'))) return;
        var id = el.getAttribute('data-iso-project') || el.getAttribute('data-project') || el.getAttribute('data-id');
        var name = nameOf(el);
        if (kind === 'project' && norm(name) === 'sans projet') return;
        if (id && name) out.push({ id: id, name: name, kind: kind });
      });
    }
    take(doc.querySelectorAll('[data-iso-project], [data-project]'), 'project', function (el) {
      return el.getAttribute('data-iso-label') || textIn(el, '.kb-proj-name, .tb-section-name, .tt-name');
    });
    take(doc.querySelectorAll('.dc-item[data-id]'), 'doc', function (el) {
      return textIn(el, '.dc-item-title');
    });
    take(doc.querySelectorAll('.en-row[data-id]'), 'entity', function (el) {
      return textIn(el, '.en-row-name');
    });
    return out;
  }

  function recent() {
    try {
      var raw = global.sessionStorage && sessionStorage.getItem(RECENT_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }

  function remember(hit) {
    if (!hit || !global.sessionStorage) return;
    var list = recent().filter(function (r) { return !(r && r.id === hit.id && r.kind === hit.kind); });
    list.unshift({ id: hit.id, kind: hit.kind });
    try { sessionStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8))); } catch (e) { /* ignore */ }
  }

  function escapeAttr(id) {
    return String(id).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function el(tag, cls) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    return n;
  }

  function icon(name) {
    var i = el('i', 'ti ti-' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  function close() {
    if (!ui) return;
    var root = ui.root;
    (ui.cleanup || []).forEach(function (fn) { fn(); });
    ui = null;
    if (root.parentNode) root.parentNode.removeChild(root);
  }

  function openHit(hit) {
    remember(hit);
    close();
    var id = escapeAttr(hit.id);
    if (hit.kind === 'doc') {
      var doc = document.querySelector('.dc-item[data-id="' + id + '"]');
      if (doc) doc.click();
      return;
    }
    if (hit.kind === 'entity') {
      var row = document.querySelector('.en-row[data-id="' + id + '"]');
      if (row) row.click();
      return;
    }
    if (hit.kind === 'project') {
      var sel = '[data-iso-project="' + id + '"]';
      var node = document.querySelector(sel) || document.querySelector('[data-project="' + id + '"]');
      if (node) {
        if (node.classList.contains('tt-project')) node.click();
        else if (node.getAttribute('aria-expanded') === 'false') node.click();
        else if (node.classList.contains('is-folded')) {
          var fold = node.querySelector('.kb-proj-fold');
          if (fold) fold.click();
        }
        node = document.querySelector(sel) || document.querySelector('[data-project="' + id + '"]');
        if (node && global.CommandPalette && global.CommandPalette.reveal) {
          global.CommandPalette.reveal(node.hasAttribute('data-iso-project') ? sel : '[data-project="' + id + '"]');
        } else if (node && node.scrollIntoView) node.scrollIntoView({ block: 'center', inline: 'nearest' });
        return;
      }
    }
    if (bound && typeof bound.onCard === 'function') bound.onCard(hit.id);
  }

  function askAI(query) {
    var Dock = global.AssistantDock;
    var q = String(query || '').trim();
    if (!q || !Dock || typeof Dock.ask !== 'function') return false;
    return !!Dock.ask(q);
  }

  var PREVIEW = 6;
  var FULL = 30;
  var JUMPS = 12;

  /** The views and actions of this page that match the words, so the same box also moves you around. */
  function jumpsFor(query) {
    var CP = global.CommandPalette;
    var VT = global.ViewTabs;
    if (!CP || typeof CP.buildItems !== 'function') return [];
    var views = ((VT && VT.VIEWS) || []).concat((VT && VT.UTILS) || []);
    var actions = bound && typeof bound.actions === 'function' ? bound.actions() || [] : [];
    var words = wordsOf(query);
    return CP.buildItems(views, actions, [], CP.activeViewKey(global.location)).filter(function (it) {
      var n = norm(it.label);
      return words.every(function (w) { return n.indexOf(w) !== -1; });
    }).slice(0, JUMPS).map(function (it) {
      var kind = it.id.slice(0, it.id.indexOf(':'));
      var key = it.id.slice(kind.length + 1);
      return {
        label: it.label,
        icon: it.icon,
        kind: kind === 'act' ? 'Action' : 'Vue',
        run: function () {
          if (kind === 'act') {
            var a = actions[Number(key)];
            if (a) a.run();
            return;
          }
          var v = views.filter(function (x) { return x.key === key; })[0];
          if (v && VT) global.location.assign(VT.hrefFor(v.page, global.location));
        },
      };
    });
  }

  /** Settings cards matching the words; picking one opens Paramètres on that card. */
  function settingsFor(query) {
    var SI = global.SettingsIndex;
    var VT = global.ViewTabs;
    if (!SI || !VT) return [];
    return SI.search(query).map(function (s) {
      return {
        type: 'jump',
        score: s.score,
        jump: {
          label: s.label,
          icon: s.icon,
          kind: 'Réglage',
          run: function () {
            var u = new URL(VT.hrefFor('./settings.html', global.location));
            u.searchParams.set('section', s.section);
            u.searchParams.set('open', s.id);
            global.location.assign(u.href);
          },
        },
      };
    });
  }

  /**
   * Writes `text` into `node` with the first occurrence of the query wrapped in <mark>. Text goes in as text nodes,
   * never as HTML, so a name with markup in it stays plain.
   */
  function markMatch(node, text, query) {
    var q = String(query || '').trim();
    var at = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (at < 0) { node.textContent = text; return; }
    node.appendChild(document.createTextNode(text.slice(0, at)));
    var m = el('mark', '');
    m.textContent = text.slice(at, at + q.length);
    node.appendChild(m);
    node.appendChild(document.createTextNode(text.slice(at + q.length)));
  }

  /** The row list under the query: what is on screen first (a few), "Voir plus", then jumps to views, then "Demander à l'IA". */
  function rowsFor(index, query, expanded) {
    var all = search(index, query, FULL, recent());
    var jumps = jumpsFor(query);
    var q = String(query || '').trim();
    var settings = settingsFor(q);
    var open = expanded || (!all.length && !settings.length && !!q);
    var rows = [];
    all.slice(0, open ? FULL : PREVIEW).forEach(function (h) { rows.push({ type: 'hit', hit: h }); });
    // A setting named by the query comes first; a looser match comes after the items.
    var shown = open ? settings : settings.slice(0, 3);
    rows = shown.filter(function (s) { return s.score >= 4; }).concat(rows, shown.filter(function (s) { return s.score < 4; }));
    var more = Math.max(0, all.length - PREVIEW) + settings.length - shown.length + jumps.length;
    if (!open && more) rows.push({ type: 'more', count: more });
    if (open) jumps.forEach(function (j) { rows.push({ type: 'jump', jump: j }); });
    if (q) rows.push({ type: 'ask', query: q });
    return rows;
  }

  /**
   * Opens the results. With opts.input (the top search bar) the list drops under that box and the box stays the
   * place you type; without it, a centred card with its own box (phones, and a view without a top bar).
   */
  function open(opts) {
    opts = opts || {};
    var external = opts.input || null;
    if (ui && external && ui.external === external) return;
    if (ui) close();
    if (!global.document || !document.body) return;
    if (global.LinearPick && global.LinearPick.isOpen && global.LinearPick.isOpen()) global.LinearPick.close();
    var cards = bound && typeof bound.cards === 'function' ? bound.cards() : [];
    var index = buildIndex(collect(cards, domRecords()));
    var root = el('div', external ? 'qf-pop' : 'qf-scrim');
    var card = external ? root : el('div', 'qf-card');
    var input = external;
    var list = el('div', 'qf-list');
    list.setAttribute('role', 'listbox');
    if (!external) {
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-label', 'Recherche');
      input = el('input', 'qf-input');
      input.type = 'text';
      input.placeholder = 'Rechercher…';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.setAttribute('aria-label', 'Recherche');
      card.appendChild(input);
      root.appendChild(card);
    }
    card.appendChild(list);
    document.body.appendChild(root);
    var rows = [];
    var active = 0;
    var expanded = false;
    var cleanups = [];
    ui = { root: root, external: external, input: input, cleanup: cleanups };

    function place() {
      if (!external) return;
      var r = (opts.anchor || external).getBoundingClientRect();
      root.style.left = Math.round(r.left) + 'px';
      root.style.top = Math.round(r.bottom + 6) + 'px';
      root.style.width = Math.round(r.width) + 'px';
    }

    function run(row) {
      if (!row) return;
      if (row.type === 'hit') return openHit(row.hit);
      if (row.type === 'more') { expanded = true; active = 0; paint(); return; }
      if (row.type === 'jump') { close(); row.jump.run(); return; }
      if (askAI(row.query)) close();
    }

    function paint() {
      rows = rowsFor(index, input.value, expanded);
      if (active >= rows.length) active = Math.max(0, rows.length - 1);
      list.textContent = '';
      var query = input.value;
      // Group headers are DOM only: they are not rows, so arrow keys skip them.
      var group = '';
      if (query.trim() && !rows.some(function (r) { return r.type === 'hit' || r.type === 'jump'; })) {
        var none = el('div', 'qf-empty');
        none.setAttribute('role', 'status');
        none.textContent = 'Aucun résultat';
        list.appendChild(none);
      }
      rows.forEach(function (row, i) {
        if (row.type === 'hit' && row.hit.kind !== group) {
          group = row.hit.kind;
          var head = el('div', 'qf-group');
          head.textContent = GROUP_LABEL[group] || '';
          list.appendChild(head);
        }
        var cls = 'qf-hit' + (row.type === 'ask' ? ' qf-ask' : '') + (i === active ? ' is-active' : '');
        var btn = el('button', cls);
        btn.type = 'button';
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', i === active ? 'true' : 'false');
        var label = '';
        var kind = '';
        var hint = '';
        var kindIcon = '';
        if (row.type === 'hit') {
          kindIcon = KIND_ICON[row.hit.kind] || 'checkbox';
          label = row.hit.name;
          kind = KIND_LABEL[row.hit.kind] || '';
          hint = row.hit.hint || '';
        } else if (row.type === 'jump') {
          kindIcon = row.jump.icon || 'bolt';
          label = row.jump.label;
          kind = row.jump.kind;
        } else if (row.type === 'more') {
          btn.appendChild(icon('chevron-down'));
          label = 'Voir plus';
          hint = String(row.count);
        } else {
          btn.appendChild(icon('sparkles'));
          label = 'Demander à l’IA';
          hint = row.query;
        }
        var name = el('span', 'qf-name');
        if (row.type === 'hit') markMatch(name, label, query);
        else name.textContent = label;
        btn.title = label;
        btn.appendChild(name);
        var k = el('span', 'qf-kind');
        if (kindIcon) k.appendChild(icon(kindIcon));
        k.appendChild(document.createTextNode(kind));
        btn.appendChild(k);
        var h = el('span', 'qf-hint');
        h.textContent = hint;
        btn.appendChild(h);
        btn.addEventListener('mouseenter', function () { if (active !== i) { active = i; paint(); } });
        btn.addEventListener('click', function () { run(row); });
        list.appendChild(btn);
      });
      var on = list.querySelector('.is-active');
      if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    }

    function onInput() { active = 0; expanded = false; paint(); }
    function onKeydown(e) {
      e.stopPropagation();
      var n = rows.length;
      if (e.key === 'ArrowDown') { e.preventDefault(); if (n) { active = (active + 1) % n; paint(); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (n) { active = (active - 1 + n) % n; paint(); } }
      else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (askAI(input.value.trim())) close();
      }
      else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); run(rows[active]); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    }
    input.addEventListener('input', onInput);
    input.addEventListener('keydown', onKeydown);
    cleanups.push(function () {
      input.removeEventListener('input', onInput);
      input.removeEventListener('keydown', onKeydown);
    });
    if (external) {
      var outside = function (e) {
        if (root.contains(e.target) || (opts.anchor || external).contains(e.target)) return;
        close();
      };
      document.addEventListener('mousedown', outside, true);
      global.addEventListener('resize', place);
      cleanups.push(function () {
        document.removeEventListener('mousedown', outside, true);
        global.removeEventListener('resize', place);
      });
      place();
    } else {
      root.addEventListener('mousedown', function (e) {
        if (e.target === root) close();
      });
    }
    paint();
    if (!external) { try { input.focus(); } catch (err) { /* ignore */ } }
  }

  /** The search box of the top bar, when the page has one on screen: Ctrl+K and Ctrl+F go there. */
  var field = null;
  var fieldAnchor = null;

  function attachField(input, anchor) {
    field = input;
    fieldAnchor = anchor || null;
    input.addEventListener('focus', function () { open({ input: input, anchor: fieldAnchor }); });
    input.addEventListener('input', function () { if (!ui) open({ input: input, anchor: fieldAnchor }); });
    input.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || ui) return;
      if (input.value) {
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      } else input.blur();
    });
  }

  function fieldShown() {
    return !!(field && field.isConnected && field.offsetParent);
  }

  function focusField() {
    try { field.focus(); field.select(); } catch (err) { /* ignore */ }
    open({ input: field, anchor: fieldAnchor });
  }

  function editable(t) {
    return !!(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || '')));
  }

  function onKey(e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    var key = String(e.key || '').toLowerCase();
    if (key !== 'f' && key !== 'k') return;
    if (key === 'k' && (e.defaultPrevented || (editable(e.target) && e.target !== field))) return;
    if (bound && typeof bound.isBusy === 'function' && bound.isBusy()) return;
    if (fieldShown()) {
      e.preventDefault();
      e.stopPropagation();
      focusField();
      return;
    }
    if (key === 'k') return; // no top bar: the palette of the view answers Ctrl+K
    if (e.repeat && !ui) return;
    if (ui) {
      e.preventDefault();
      var f = ui.root && ui.root.querySelector('.qf-input');
      if (f) try { f.focus(); } catch (err) { /* ignore */ }
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    open();
  }

  /** Opens the search from a button (the phone's search icon), with the same guards as Ctrl+F. Returns whether it opened. */
  function request() {
    if (bound && typeof bound.isBusy === 'function' && bound.isBusy()) return false;
    if (fieldShown()) { focusField(); return !!ui; }
    if (ui || !global.document || !document.body) return false;
    open();
    return !!ui;
  }

  function hookPalette() {
    var CP = global.CommandPalette;
    if (!CP || !CP.attach || CP.attach.__qf) return;
    var orig = CP.attach;
    function wrapped(o) {
      bound = o || bound;
      return orig.apply(this, arguments);
    }
    wrapped.__qf = true;
    CP.attach = wrapped;
  }

  function install() {
    hookPalette();
    if (global.document && document.addEventListener && !install.done) {
      install.done = true;
      document.addEventListener('keydown', onKey, true);
    }
  }

  install();
  global.QuickFind = {
    collect: collect,
    buildIndex: buildIndex,
    search: search,
    loose: loose,
    install: install,
    request: request,
    attachField: attachField,
    open: open,
    close: close,
  };
})(typeof window !== 'undefined' ? window : global);
