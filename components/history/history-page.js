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

  function mount(root) {
    root.className = 'st-page cs-page hs-page';
    var HP = global.HistoryPanel || {};
    var types = HP.TYPES || {};
    var query = '';
    var list = h('div', { class: 'hs-list' });
    var count = h('span', { class: 'cs-count' });
    var search = h('input', { type: 'search', class: 'cs-search', placeholder: 'Chercher…', 'aria-label': 'Chercher dans l’historique' });

    function line(x) {
      var e = x.e;
      var meta = types[e.type] || { icon: 'pencil' };
      var verb = e.verb || e.label || '';
      var detail = e.detail || (e.before || e.after ? String(e.before || '(vide)') + ' → ' + String(e.after || '(vide)') : '');
      return h('div', { class: 'hs-row' + (e.state === 'undone' ? ' is-undone' : '') }, [
        h('i', { class: 'ti ti-' + meta.icon, 'aria-hidden': 'true' }),
        h('span', { class: 'hs-title', text: (e.title || 'Sans titre') + (verb ? ' · ' + verb : '') }),
        h('span', { class: 'hs-detail', text: detail }),
        h('span', { class: 'hs-view', text: x.view }),
        h('span', { class: 'hs-time', title: new Date(e.ts).toLocaleString('fr-CA'), text: new Date(e.ts).toTimeString().slice(0, 5) }),
      ]);
    }

    function draw() {
      var q = query.trim().toLowerCase();
      var all = collect(global.localStorage);
      var shown = q ? all.filter(function (x) { return [x.e.title, x.e.verb, x.e.label, x.e.detail, x.e.before, x.e.after, x.view].join(' ').toLowerCase().indexOf(q) !== -1; }) : all;
      list.textContent = '';
      var day = '';
      shown.forEach(function (x) {
        var label = HP._dayLabel ? HP._dayLabel(x.e.ts) : new Date(x.e.ts).toLocaleDateString('fr-CA');
        if (label !== day) { day = label; list.appendChild(h('div', { class: 'hs-day', text: label })); }
        list.appendChild(line(x));
      });
      if (!shown.length) list.appendChild(h('div', { class: 'st-empty', text: q ? 'Aucun résultat.' : 'Rien à afficher.' }));
      count.textContent = shown.length + (shown.length > 1 ? ' changements' : ' changement');
    }

    search.addEventListener('input', function () { query = search.value; draw(); });
    global.addEventListener('storage', draw);
    root.textContent = '';
    root.appendChild(h('div', { class: 'st-head' }, [h('h1', { text: 'Historique' }), count, search]));
    root.appendChild(list);
    draw();
  }

  global.HistoryPage = { mount: mount, collect: collect, viewOf: viewOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.HistoryPage;
})(typeof window !== 'undefined' ? window : globalThis);
