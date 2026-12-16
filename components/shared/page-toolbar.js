/*
 * Role: the one toolbar layout of every view, like Google Docs. Left: search, page tools, grouping.
 * Right: filters, refresh, undo, redo, history, more. Views pass their own nodes; this only places them.
 * Exposes window.PageToolbar.
 */
(function (global) {
  'use strict';

  /** items: DOM nodes; '|' is a separator, 'history' the shared undo / redo / history group. Falsy entries are skipped. */
  function zone(cls, items) {
    var doc = global.document;
    var z = doc.createElement('div');
    z.className = cls;
    var sep = false;
    (items || []).forEach(function (item) {
      var node = item;
      if (item === '|') { sep = z.childNodes.length > 0; return; }
      if (item === 'history') node = global.NavTools && global.NavTools.historyGroup ? global.NavTools.historyGroup() : null;
      if (!node) return;
      if (sep) {
        var s = doc.createElement('span');
        s.className = 'pt-sep';
        z.appendChild(s);
        sep = false;
      }
      z.appendChild(node);
    });
    return z;
  }

  function arrange(bar, left, right) {
    bar.classList.add('pt-bar');
    bar.textContent = '';
    bar.appendChild(zone('pt-left', left));
    bar.appendChild(zone('pt-right', right));
    return bar;
  }

  global.PageToolbar = { arrange: arrange };
})(typeof window !== 'undefined' ? window : this);
