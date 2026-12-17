/*
 * Role: the Console page (Avancé). Shows what every page of the app printed (logs, warnings, errors, uncaught
 * errors), read from the shared buffer kept by debug-log.js (TpDebug.consoleLines). Updates live.
 */
(function (global) {
  'use strict';

  var LEVELS = [
    { key: 'all', label: 'Tout', icon: 'ti-list' },
    { key: 'warn', label: 'Avertissements', icon: 'ti-alert-triangle' },
    { key: 'error', label: 'Erreurs', icon: 'ti-circle-x' },
  ];
  var KINDS = {
    error: { label: 'Erreur', icon: 'ti-circle-x' },
    warn: { label: 'Alerte', icon: 'ti-alert-triangle' },
    log: { label: 'Info', icon: 'ti-info-circle' },
  };
  var COLUMNS = [
    { key: 'level', label: 'Niveau', first: 'desc' },
    { key: 'message', label: 'Message', first: 'asc' },
    { key: 'page', label: 'Page', first: 'asc' },
    { key: 'count', label: 'Fois', first: 'desc' },
    { key: 'time', label: 'Quand', first: 'desc' },
  ];

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  function icon(name) {
    return h('i', { class: 'ti ' + name, 'aria-hidden': 'true' });
  }

  /** Pure: the lines for a level filter ("warn" shows warnings and errors; "error" only errors). */
  function filterLines(lines, level, query) {
    var out = lines;
    if (level === 'error') out = out.filter(function (x) { return x.l === 'error'; });
    else if (level === 'warn') out = out.filter(function (x) { return x.l === 'error' || x.l === 'warn'; });
    var q = String(query || '').trim().toLowerCase();
    if (!q) return out;
    return out.filter(function (x) { return (x.m + ' ' + x.p).toLowerCase().indexOf(q) !== -1; });
  }

  /** Pure: folds identical lines (same level, page, message) into one, with a repeat count and the latest time. */
  function groupLines(lines) {
    var seen = Object.create(null);
    var out = [];
    lines.forEach(function (x) {
      var key = x.l + '|' + x.p + '|' + x.m;
      var g = seen[key];
      if (g) { g.n++; if (x.t > g.t) g.t = x.t; return; }
      out.push(seen[key] = { t: x.t, l: x.l, p: x.p, m: x.m, n: 1, key: key });
    });
    return out;
  }

  /** Pure: a sorted copy of the grouped lines. Ties fall back to newest first. */
  function sortLines(rows, col, dir) {
    var rank = { error: 3, warn: 2 };
    var value = {
      level: function (x) { return rank[x.l] || 1; },
      message: function (x) { return String(x.m).toLowerCase(); },
      page: function (x) { return x.p; },
      count: function (x) { return x.n; },
      time: function (x) { return x.t; },
    }[col];
    var sign = dir === 'asc' ? 1 : -1;
    return rows.slice().sort(function (a, b) {
      var va = value(a), vb = value(b);
      if (va === vb) return b.t - a.t;
      return (va < vb ? -1 : 1) * sign;
    });
  }

  /** Pure: "il y a 5 min". */
  function ago(t, now) {
    var s = Math.max(0, Math.floor((now - t) / 1000));
    if (s < 5) return 'à l’instant';
    if (s < 60) return 'il y a ' + s + ' s';
    if (s < 3600) return 'il y a ' + Math.floor(s / 60) + ' min';
    if (s < 86400) return 'il y a ' + Math.floor(s / 3600) + ' h';
    return 'il y a ' + Math.floor(s / 86400) + ' j';
  }

  function syncUrl(key, value) {
    var u = new URL(global.location.href);
    if (value) u.searchParams.set(key, value); else u.searchParams.delete(key);
    global.history.replaceState(null, '', u.href);
  }

  function clock(t) {
    return new Date(t).toTimeString().slice(0, 8);
  }

  function plain(lines) {
    return lines.map(function (x) { return clock(x.t) + ' ' + x.l.toUpperCase() + ' [' + x.p + '] ' + x.m; }).join('\n');
  }

  /** One table row; the message expands when there is a stack below. */
  function row(x, open, redraw) {
    var parts = String(x.m).split('\n');
    var more = parts.length > 1;
    var isOpen = more && !!open[x.key];
    var level = KINDS[x.l] ? x.l : 'log';
    var kind = KINDS[level];
    var el = h('div', { class: 'cs-line cs-' + level + (more ? ' cs-more' : ''), role: 'row' }, [
      h('span', { class: 'cs-level', role: 'cell' }, [h('span', { class: 'cs-pill' }, [icon(kind.icon), h('span', { text: kind.label })])]),
      h('span', { class: 'cs-msg', role: 'cell' }, [
        h('span', { text: isOpen ? x.m : parts[0] }),
        more ? icon(isOpen ? 'ti-chevron-up' : 'ti-chevron-down') : null,
      ]),
      h('span', { class: 'cs-page-name', role: 'cell' }, [h('span', { class: 'cs-tag', text: x.p })]),
      h('span', { class: 'cs-num', role: 'cell' }, [h('span', { class: 'cs-repeat', text: '×' + x.n })]),
      h('time', { class: 'cs-time', role: 'cell', 'data-t': x.t, title: new Date(x.t).toLocaleString('fr-CA'), text: ago(x.t, Date.now()) }),
    ]);
    if (more) {
      var toggle = function () { if (isOpen) delete open[x.key]; else open[x.key] = true; redraw(); };
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-expanded', String(isOpen));
      // A drag to select text is not a click to expand.
      el.addEventListener('click', function () { if (!String(global.getSelection())) toggle(); });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      });
    }
    return el;
  }

  function mount(root) {
    root.className = 'st-page cs-page';
    var params = new URLSearchParams(global.location.search);
    var level = params.get('level') || 'all';
    var query = params.get('q') || '';
    var Debug = global.TpDebug;
    var sort = params.get('sort');
    if (!COLUMNS.some(function (c) { return c.key === sort; })) sort = 'time';
    var dir = params.get('dir') === 'asc' ? 'asc' : 'desc';
    var open = {};
    var drawn = null;
    var list = h('div', { class: 'cs-list', role: 'table', 'aria-label': 'Lignes de la console' });
    var head = h('div', { class: 'cs-head', role: 'row' }, COLUMNS.map(function (c) {
      var b = h('button', { type: 'button', class: 'cs-col' }, [h('span', { text: c.label }), icon('ti-arrow-down')]);
      b.addEventListener('click', function () {
        dir = sort === c.key ? (dir === 'asc' ? 'desc' : 'asc') : c.first;
        sort = c.key;
        syncUrl('sort', sort === 'time' ? '' : sort);
        syncUrl('dir', dir === 'desc' ? '' : dir);
        list.scrollTop = 0;
        draw();
      });
      return h('span', { role: 'columnheader', 'data-col': c.key }, [b]);
    }));
    var count = h('span', { class: 'cs-count' });
    var tabs = h('div', { class: 'cs-tabs' });
    var search = h('input', { type: 'search', class: 'cs-search', placeholder: 'Chercher…', 'aria-label': 'Chercher dans la console' });
    search.value = query;
    var copy = h('button', { type: 'button', class: 'cs-btn' }, [icon('ti-copy'), h('span', { text: 'Copier' })]);
    var clear = h('button', { type: 'button', class: 'cs-btn' }, [icon('ti-trash'), h('span', { text: 'Effacer' })]);

    function redraw() { drawn = null; draw(); }

    function draw() {
      var all = Debug ? Debug.consoleLines() : [];
      var last = all[all.length - 1];
      // Nothing new: keep the DOM, so a text selection and the focus survive the refresh timer.
      var signature = [all.length, last && last.t, last && last.m, level, query, sort, dir].join('|');
      if (signature === drawn) {
        // Only the clock moved: refresh the relative times in place.
        Array.prototype.forEach.call(list.querySelectorAll('time'), function (t) {
          var text = ago(Number(t.getAttribute('data-t')), Date.now());
          if (t.textContent !== text) t.textContent = text;
        });
        return;
      }
      drawn = signature;
      var shown = filterLines(all, level, query);
      var top = list.scrollTop;
      list.textContent = '';
      if (shown.length) list.appendChild(head);
      Array.prototype.forEach.call(head.children, function (th) {
        var on = th.getAttribute('data-col') === sort;
        th.setAttribute('aria-sort', on ? (dir === 'asc' ? 'ascending' : 'descending') : 'none');
        th.firstChild.lastChild.className = 'ti ' + (on && dir === 'asc' ? 'ti-arrow-up' : 'ti-arrow-down');
      });
      sortLines(groupLines(shown), sort, dir).forEach(function (x) { list.appendChild(row(x, open, redraw)); });
      if (!shown.length) {
        list.appendChild(h('div', { class: 'st-empty' }, [icon('ti-terminal-2'), h('div', { text: query.trim() ? 'Aucun résultat.' : 'Rien à afficher.' })]));
      }
      count.textContent = shown.length + (shown.length > 1 ? ' lignes' : ' ligne');
      Array.prototype.forEach.call(tabs.children, function (b) {
        var key = b.getAttribute('data-level');
        b.classList.toggle('is-on', key === level);
        b.setAttribute('aria-pressed', String(key === level));
        b.querySelector('.cs-badge').textContent = filterLines(all, key, '').length;
      });
      copy.disabled = clear.disabled = !all.length;
      list.scrollTop = top;
    }

    LEVELS.forEach(function (l) {
      var b = h('button', { type: 'button', class: 'cs-tab cs-tab-' + l.key, 'data-level': l.key }, [
        icon(l.icon), h('span', { text: l.label }), h('span', { class: 'cs-badge' }),
      ]);
      b.addEventListener('click', function () {
        level = l.key;
        syncUrl('level', level === 'all' ? '' : level);
        draw();
      });
      tabs.appendChild(b);
    });
    copy.addEventListener('click', function () {
      var text = plain(filterLines(Debug.consoleLines(), level, query));
      if (global.navigator.clipboard) global.navigator.clipboard.writeText(text).catch(function () {});
    });
    search.addEventListener('input', function () { query = search.value; syncUrl('q', query.trim()); draw(); });
    clear.addEventListener('click', function () { if (Debug) Debug.clearConsole(); open = {}; redraw(); });

    root.textContent = '';
    root.appendChild(h('div', { class: 'st-head' }, [h('h1', { text: 'Console' }), count, copy, clear]));
    root.appendChild(h('div', { class: 'cs-bar' }, [h('label', { class: 'cs-search-box' }, [icon('ti-search'), search]), tabs]));
    root.appendChild(list);
    draw();
    // Other pages write to the shared buffer: the storage event fires here, a timer covers this page's own lines.
    global.addEventListener('storage', function (e) { if (!e.key || e.key === (Debug && Debug.CONSOLE_KEY)) draw(); });
    global.setInterval(draw, 1500);
  }

  global.ConsoleUI = { mount: mount, filterLines: filterLines, groupLines: groupLines, sortLines: sortLines, ago: ago };
})(typeof window !== 'undefined' ? window : this);
