/*
 * Role: the Historique page (Avancé). One list of what was changed in every view (Tableau, Gantt, Kanban, Documents,
 * Parcours...), read from the per-view records the HistoryPanel keeps in localStorage (tp-*-history keys).
 * Read only: undo stays in each view's own Historique panel, which knows how to write the change back.
 */
(function (global) {
  'use strict';

  var VIEW_LABELS = { table: 'Tableau', gantt: 'Gantt', kanban: 'Kanban', mindmap: 'Mindmap', docs: 'Documents' };
  var PAGE_LABELS = { dashboard: 'Dashboard', journey: 'Parcours', notes: 'Notes', entities: 'Entités', assistant: 'Assistant', settings: 'Paramètres' };

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  /** Pure: the view name for a storage key ("tp-gantt-history:board", "tp-auto-history:journey:board"), or ''. */
  function viewOf(key) {
    var m = /^tp-(auto|[a-z]+)-history(?::([^:]*))?/.exec(key);
    if (!m) return '';
    if (m[1] === 'auto') return PAGE_LABELS[m[2]] || m[2] || '';
    return VIEW_LABELS[m[1]] || m[1];
  }

  /** Pure: every entry of every view, newest first, each tagged with its view. `store` is a Storage-like object. */
  function collect(store) {
    var out = [];
    for (var i = 0; i < store.length; i++) {
      var key = store.key(i);
      var view = viewOf(key);
      if (!view) continue;
      var list;
      try { list = JSON.parse(store.getItem(key) || '[]'); } catch (e) { list = []; }
      if (!Array.isArray(list)) continue;
      list.forEach(function (e) { if (e && e.ts && e.type) out.push({ e: e, view: view }); });
    }
    return out.sort(function (a, b) { return b.e.ts - a.e.ts; });
  }

  var VIEW_ICONS = { Tableau: 'table', Gantt: 'timeline', Kanban: 'layout-kanban', Mindmap: 'hierarchy-2', Documents: 'file-text', Dashboard: 'layout-dashboard', Parcours: 'route', Notes: 'notes', 'Entités': 'stack-2', Assistant: 'message-chatbot', 'Paramètres': 'settings' };
  var TYPE_LABELS = { archive: 'Archivage', create: 'Création', edit: 'Modification', progress: 'Progrès', field: 'Champ', dates: 'Dates', move: 'Déplacement', reorder: 'Réorganisation', delete: 'Suppression', merge: 'Fusion' };
  var COLUMNS = [
    { key: 'action', label: 'Action', icon: 'bolt' },
    { key: 'title', label: 'Élément', icon: 'cards' },
    { key: 'detail', label: 'Changement', icon: 'arrows-exchange' },
    { key: 'view', label: 'Vue', icon: 'eye' },
    { key: 'time', label: 'Quand', icon: 'clock' },
  ];

  /** Pure: the text of one column for one collected entry ('time' is the timestamp). */
  function value(x, key) {
    var e = x.e;
    if (key === 'time') return e.ts;
    if (key === 'view') return x.view;
    if (key === 'title') return e.title || 'Sans titre';
    if (key === 'action') return e.verb || e.label || TYPE_LABELS[e.type] || e.type;
    return e.detail || (e.before || e.after ? String(e.before || '(vide)') + ' → ' + String(e.after || '(vide)') : '');
  }

  /** Pure: a sorted copy. dir is 1 (ascending) or -1; empty values stay last, ties newest first. */
  function sortRows(rows, key, dir) {
    return rows.slice().sort(function (a, b) {
      var av = value(a, key);
      var bv = value(b, key);
      if (av === '' || bv === '') {
        if (av !== bv) return av === '' ? 1 : -1;
        return b.e.ts - a.e.ts;
      }
      var d = key === 'time' ? av - bv : String(av).localeCompare(String(bv), 'fr-CA', { numeric: true, sensitivity: 'base' });
      return d * dir || b.e.ts - a.e.ts;
    });
  }

  function icon(name) { return h('i', { class: 'ti ti-' + name, 'aria-hidden': 'true' }); }

  function mount(root) {
    root.className = 'st-page cs-page hs-page';
    var HP = global.HistoryPanel || {};
    var types = HP.TYPES || {};
    var query = '';
    var list = h('div', { class: 'hs-list', role: 'table' });
    var count = h('span', { class: 'cs-count' });
    var search = h('input', { type: 'search', class: 'cs-search', placeholder: 'Chercher…', 'aria-label': 'Chercher dans l’historique' });

    // The sort lives in the URL (?tri=vue&sens=asc is restored by a link).
    var params = new URLSearchParams((global.location && global.location.search) || '');
    var sortKey = COLUMNS.some(function (c) { return c.key === params.get('tri'); }) ? params.get('tri') : 'time';
    var sortDir = params.get('sens') === 'asc' ? 1 : params.get('sens') === 'desc' || sortKey === 'time' ? -1 : 1;

    var head = h('div', { class: 'hs-row hs-head', role: 'row' });
    var heads = COLUMNS.map(function (c) {
      var arrow = icon('arrow-up');
      var btn = h('button', { type: 'button', class: 'hs-col hs-' + c.key, role: 'columnheader' }, [icon(c.icon), h('span', { text: c.label }), arrow]);
      btn.addEventListener('click', function () {
        sortDir = sortKey === c.key ? -sortDir : c.key === 'time' ? -1 : 1;
        sortKey = c.key;
        var url = new URL(global.location.href);
        url.searchParams.set('tri', sortKey);
        url.searchParams.set('sens', sortDir > 0 ? 'asc' : 'desc');
        global.history.replaceState(global.history.state, '', url);
        draw();
      });
      head.appendChild(btn);
      return { key: c.key, btn: btn, arrow: arrow };
    });

    function line(x) {
      var e = x.e;
      var meta = types[e.type] || { icon: 'pencil' };
      var d = new Date(e.ts);
      var time = d.toTimeString().slice(0, 5);
      var when = sortKey === 'time' ? time : d.toLocaleDateString('fr-CA').slice(5) + ' ' + time;
      return h('div', { class: 'hs-row' + (e.state === 'undone' ? ' is-undone' : ''), role: 'row' }, [
        h('span', { class: 'hs-action', role: 'cell' }, [icon(meta.icon), h('span', { text: value(x, 'action') })]),
        h('span', { class: 'hs-title', role: 'cell', text: value(x, 'title') }),
        h('span', { class: 'hs-detail', role: 'cell', text: value(x, 'detail') }),
        h('span', { class: 'hs-view', role: 'cell' }, [icon(VIEW_ICONS[x.view] || 'eye'), h('span', { text: x.view })]),
        h('span', { class: 'hs-time', role: 'cell', title: d.toLocaleString('fr-CA'), text: when }),
      ]);
    }

    function draw() {
      var q = query.trim().toLowerCase();
      var all = collect(global.localStorage);
      var shown = q ? all.filter(function (x) { return [x.e.title, x.e.verb, x.e.label, x.e.detail, x.e.before, x.e.after, x.view].join(' ').toLowerCase().indexOf(q) !== -1; }) : all;
      heads.forEach(function (c) {
        var on = c.key === sortKey;
        c.btn.classList.toggle('is-sorted', on);
        c.btn.setAttribute('aria-sort', on ? (sortDir > 0 ? 'ascending' : 'descending') : 'none');
        c.arrow.className = 'ti ti-arrow-' + (on && sortDir < 0 ? 'down' : 'up') + ' hs-arrow';
      });
      list.textContent = '';
      // Without rows there is no table to draw: one short line instead of a header over an empty box.
      list.classList.toggle('is-empty', !shown.length);
      if (!shown.length) {
        list.appendChild(h('div', { class: 'st-empty', text: q ? 'Aucun résultat.' : 'Rien à afficher.' }));
      } else {
        list.appendChild(head);
      }
      var day = '';
      sortRows(shown, sortKey, sortDir).forEach(function (x) {
        // Day separators only make sense when the rows are in time order.
        if (sortKey === 'time') {
          var label = HP._dayLabel ? HP._dayLabel(x.e.ts) : new Date(x.e.ts).toLocaleDateString('fr-CA');
          if (label !== day) { day = label; list.appendChild(h('div', { class: 'hs-day', text: label })); }
        }
        list.appendChild(line(x));
      });
      count.textContent = shown.length + (shown.length > 1 ? ' changements' : ' changement');
    }

    search.addEventListener('input', function () { query = search.value; draw(); });
    global.addEventListener('storage', draw);
    root.textContent = '';
    root.appendChild(h('div', { class: 'st-head' }, [h('h1', { text: 'Historique' }), count, search]));
    root.appendChild(list);
    draw();
  }

  global.HistoryPage = { mount: mount, collect: collect, viewOf: viewOf, sortRows: sortRows };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.HistoryPage;
})(typeof window !== 'undefined' ? window : globalThis);
