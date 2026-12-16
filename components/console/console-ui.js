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
  var ICONS = { error: 'ti-circle-x', warn: 'ti-alert-triangle' };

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

  /** Pure: folds back-to-back identical lines into one, with a repeat count and the latest time. */
  function groupLines(lines) {
    var out = [];
    lines.forEach(function (x) {
      var last = out[out.length - 1];
      if (last && last.l === x.l && last.p === x.p && last.m === x.m) { last.n++; last.t = x.t; return; }
      out.push({ t: x.t, l: x.l, p: x.p, m: x.m, n: 1, key: x.t + '|' + x.m });
    });
    return out;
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

  /** One entry: first line of the message, expandable when there is a stack below. */
  function row(x, open, redraw) {
    var parts = String(x.m).split('\n');
    var more = parts.length > 1;
    var isOpen = more && !!open[x.key];
    var el = h('div', { class: 'cs-line' + (ICONS[x.l] ? ' cs-' + x.l : '') + (more ? ' cs-more' : '') }, [
      h('span', { class: 'cs-icon' }, [icon(ICONS[x.l] || 'ti-point')]),
      h('span', { class: 'cs-msg', text: isOpen ? x.m : parts[0] }),
      h('span', { class: 'cs-meta' }, [
        x.n > 1 ? h('span', { class: 'cs-repeat', text: '×' + x.n }) : null,
        h('span', { class: 'cs-page-name', text: x.p }),
        h('span', { class: 'cs-time', text: clock(x.t) }),
        h('span', { class: 'cs-chevron' }, [more ? icon(isOpen ? 'ti-chevron-up' : 'ti-chevron-down') : null]),
      ]),
    ]);
    if (more) {
      var toggle = function () { if (isOpen) delete open[x.key]; else open[x.key] = true; redraw(); };
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'button');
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
    var open = {};
    var drawn = null;
    var list = h('div', { class: 'cs-list', role: 'log' });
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
      var signature = [all.length, last && last.t, last && last.m, level, query].join('|');
      if (signature === drawn) return;
      drawn = signature;
      var shown = filterLines(all, level, query);
      var stick = list.scrollTop + list.clientHeight >= list.scrollHeight - 24;
      var top = list.scrollTop;
      list.textContent = '';
      groupLines(shown).forEach(function (x) { list.appendChild(row(x, open, redraw)); });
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
      list.scrollTop = stick ? list.scrollHeight : top;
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
    list.scrollTop = list.scrollHeight;
    // Other pages write to the shared buffer: the storage event fires here, a timer covers this page's own lines.
    global.addEventListener('storage', function (e) { if (!e.key || e.key === (Debug && Debug.CONSOLE_KEY)) draw(); });
    global.setInterval(draw, 1500);
  }

  global.ConsoleUI = { mount: mount, filterLines: filterLines, groupLines: groupLines };
})(typeof window !== 'undefined' ? window : this);
