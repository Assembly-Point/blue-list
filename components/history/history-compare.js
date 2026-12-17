/*
 * Role: the comparer of the Historique page. A click on a row opens what was there before (left) and after (right).
 */
(function (global) {
  'use strict';

  var ID = /^[0-9a-f]{24}$/i;

  /** Pure: a recorded value as readable lines. Trello ids mean nothing to a person, so they are left out. */
  function text(v) {
    if (v == null) return '';
    if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
    if (typeof v === 'string') return ID.test(v) ? '' : v;
    if (typeof v !== 'object') return String(v);
    if (Array.isArray(v)) return v.map(text).filter(Boolean).join('\n');
    if (v.name || v.title) return String(v.name || v.title);
    return Object.keys(v).map(function (k) {
      var t = text(v[k]);
      if (!t || /^id([A-Z]|$)/.test(k)) return '';
      return t.indexOf('\n') === -1 ? k + ' : ' + t : k + ' :\n  ' + t.split('\n').join('\n  ');
    }).filter(Boolean).join('\n');
  }

  /** Pure: [before, after] of one history entry. */
  function sides(e) {
    var c = e.change || {};
    var pairs = [
      e.key === 'body' ? [e.beforeVal, e.afterVal] : [],
      [e.before, e.after],
      e.kind === 'status' ? [] : [e.beforeVal, e.afterVal],
      [e.beforeBody, ''],
      [c.before, c.after],
    ];
    for (var i = 0; i < pairs.length; i++) {
      var a = text(pairs[i][0]);
      var b = text(pairs[i][1]);
      if (a || b) return [a, b];
    }
    var name = e.title || 'Sans titre';
    if (e.type === 'create') return ['', name];
    if (e.type === 'delete' || e.type === 'archive') return [name, ''];
    return ['', ''];
  }

  function el(tag, className, content) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (content != null) node.textContent = content;
    return node;
  }

  function column(label, value, lines, mark) {
    var body = el('div', 'hs-cmp-body');
    if (!value) body.appendChild(el('div', 'hs-cmp-empty', '(vide)'));
    else lines.forEach(function (d) {
      body.appendChild(el('div', d.op === mark ? 'hs-cmp-line is-' + (mark === '-' ? 'old' : 'new') : 'hs-cmp-line', d.text || ' '));
    });
    var side = el('section', 'hs-cmp-side');
    side.appendChild(el('h3', '', label));
    side.appendChild(body);
    return side;
  }

  /** Opens the comparer for one entry. `head` is { title, sub }. */
  function open(entry, head) {
    var pair = sides(entry);
    var diff = global.DocsHistory.diffLines(pair[0], pair[1]);
    var dialog = el('dialog', 'hs-cmp');
    var close = el('button', 'hs-cmp-close');
    close.type = 'button';
    close.setAttribute('aria-label', 'Fermer');
    close.appendChild(el('i', 'ti ti-x'));
    close.addEventListener('click', function () { dialog.close(); });
    var top = el('header', 'hs-cmp-head');
    top.appendChild(el('h2', '', head.title));
    top.appendChild(el('span', 'hs-cmp-sub', head.sub));
    top.appendChild(close);
    var grid = el('div', 'hs-cmp-grid');
    grid.appendChild(column('Avant', pair[0], diff.filter(function (d) { return d.op !== '+'; }), '-'));
    grid.appendChild(column('Après', pair[1], diff.filter(function (d) { return d.op !== '-'; }), '+'));
    dialog.appendChild(top);
    dialog.appendChild(grid);
    // A click on the backdrop lands on the dialog itself.
    dialog.addEventListener('click', function (ev) { if (ev.target === dialog) dialog.close(); });
    dialog.addEventListener('close', function () { dialog.remove(); });
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  global.HistoryCompare = { sides: sides, open: open };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.HistoryCompare;
})(typeof window !== 'undefined' ? window : globalThis);
