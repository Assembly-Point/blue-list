/*
 * Role: the Console page (Avancé). Shows what every page of the app printed (logs, warnings, errors, uncaught
 * errors), read from the shared buffer kept by debug-log.js (TpDebug.consoleLines). Updates live.
 */
(function (global) {
  'use strict';

  var LEVELS = [
    { key: 'all', label: 'Tout' },
    { key: 'warn', label: 'Avertissements' },
    { key: 'error', label: 'Erreurs' },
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

  /** Pure: the lines for a level filter ("warn" shows warnings and errors; "error" only errors). */
  function filterLines(lines, level) {
    if (level === 'error') return lines.filter(function (x) { return x.l === 'error'; });
    if (level === 'warn') return lines.filter(function (x) { return x.l === 'error' || x.l === 'warn'; });
    return lines;
  }

  function clock(t) {
    return new Date(t).toTimeString().slice(0, 8);
  }

  function plain(lines) {
    return lines.map(function (x) { return clock(x.t) + ' ' + x.l.toUpperCase() + ' [' + x.p + '] ' + x.m; }).join('\n');
  }

  function mount(root) {
    root.className = 'st-page cs-page';
    var level = new URLSearchParams(global.location.search).get('level') || 'all';
    var Debug = global.TpDebug;
    var list = h('div', { class: 'cs-list', role: 'log' });
    var count = h('span', { class: 'cs-count' });
    var tabs = h('div', { class: 'cs-tabs' });
    var copy = h('button', { type: 'button', class: 'cs-btn', text: 'Copier' });
    var clear = h('button', { type: 'button', class: 'cs-btn', text: 'Effacer' });

    function draw() {
      var all = Debug ? Debug.consoleLines() : [];
      var shown = filterLines(all, level);
      var stick = list.scrollTop + list.clientHeight >= list.scrollHeight - 24;
      list.textContent = '';
      shown.forEach(function (x) {
        list.appendChild(h('div', { class: 'cs-line cs-' + x.l }, [
          h('span', { class: 'cs-time', text: clock(x.t) }),
          h('span', { class: 'cs-page-name', text: x.p }),
          h('span', { class: 'cs-msg', text: x.m }),
        ]));
      });
      if (!shown.length) list.appendChild(h('div', { class: 'st-empty', text: 'Rien à afficher.' }));
      count.textContent = shown.length + (shown.length > 1 ? ' lignes' : ' ligne');
      Array.prototype.forEach.call(tabs.children, function (b) { b.classList.toggle('is-on', b.getAttribute('data-level') === level); });
      copy.disabled = clear.disabled = !all.length;
      if (stick) list.scrollTop = list.scrollHeight;
      return shown;
    }

    LEVELS.forEach(function (l) {
      var b = h('button', { type: 'button', class: 'cs-tab', 'data-level': l.key, text: l.label });
      b.addEventListener('click', function () {
        level = l.key;
        var u = new URL(global.location.href);
        if (level === 'all') u.searchParams.delete('level'); else u.searchParams.set('level', level);
        global.history.replaceState(null, '', u.href);
        draw();
      });
      tabs.appendChild(b);
    });
    copy.addEventListener('click', function () {
      var text = plain(filterLines(Debug.consoleLines(), level));
      if (global.navigator.clipboard) global.navigator.clipboard.writeText(text).catch(function () {});
    });
    clear.addEventListener('click', function () { if (Debug) Debug.clearConsole(); draw(); });

    root.textContent = '';
    root.appendChild(h('div', { class: 'st-head' }, [h('h1', { text: 'Console' }), count, tabs, copy, clear]));
    root.appendChild(list);
    draw();
    // Other pages write to the shared buffer: the storage event fires here, a timer covers this page's own lines.
    global.addEventListener('storage', function (e) { if (!e.key || e.key === (Debug && Debug.CONSOLE_KEY)) draw(); });
    global.setInterval(draw, 1500);
  }

  global.ConsoleUI = { mount: mount, filterLines: filterLines };
})(typeof window !== 'undefined' ? window : this);
