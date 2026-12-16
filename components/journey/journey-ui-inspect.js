/**
 * journey-ui: mount() part, the right-hand inspector.
 * Clicking an item shows it here, in place of the "Maintenant" queue: its links and actions, then
 * (for a task) the editor every page shares (TaskPanel).
 * Order and shared names: see journey-ui.parts.json and docs/architecture.md.
 */
(function (global) {
  'use strict';

  var S = (global.JourneyUiParts = global.JourneyUiParts || {});
  var P = (global.JourneyUiPartsMountMount = global.JourneyUiPartsMountMount || { list: [] });

  P.list.push({
    define: function (M) {
    /** Selects without re-filtering or moving the map. */
    M.inspect = function inspect(id) {
      M.state.selected = id;
      if (M.state.zoom === 'overview') M.state.focus = id;
      M.paint();
    };
    M.closeInspector = function closeInspector() {
      M.state.selected = null;
      if (M.state.zoom === 'overview') M.state.focus = null;
      M.paint();
    };
    function drop() {
      if (M.insp && M.insp.panel) M.insp.panel.destroy();
      M.insp = null;
    }
    /** The shared editor, kept across repaints so that typing and scrolling survive them. */
    function editor(id) {
      if (!global.TaskPanel || !global.TriageUI || !global.DashboardTrello) return null;
      var cur = M.insp;
      var busy = cur && cur.host.contains(document.activeElement);
      if (cur && cur.id === id && (busy || cur.board === M.state.board)) return cur.host;
      if (cur && cur.id === id && cur.own) { cur.own = false; cur.board = M.state.board; return cur.host; }
      drop();
      global.TaskPanel.invalidate();
      var next = { id: id, board: M.state.board, host: S.el('div', 'jy-insp-editor'), own: false, timer: 0 };
      next.panel = global.TaskPanel.fill(next.host, {
        t: M.t,
        cardId: id,
        onChange: function () {
          clearTimeout(next.timer);
          next.timer = setTimeout(function tick() {
            if (M.insp !== next) { M.reload(); return; }
            if (next.host.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
              next.timer = setTimeout(tick, 1500);
              return;
            }
            next.own = true; // the editor already shows what it saved
            M.reload();
          }, 1500);
        },
      });
      M.insp = next;
      return next.host;
    }
    /** null when nothing is selected: the queue shows instead. */
    M.inspector = function inspector(graph, full) {
      var id = M.state.selected;
      var node = id && graph.byId[id];
      if (!node) { drop(); return null; }
      var aside = S.el('aside', 'jy-inspector');
      aside.setAttribute('aria-label', 'Inspecteur');
      var close = S.el('button', 'jy-iconbtn jy-insp-close');
      close.type = 'button';
      close.title = 'Fermer';
      close.setAttribute('aria-label', 'Fermer');
      close.appendChild(S.icon('x'));
      close.addEventListener('click', M.closeInspector);
      aside.appendChild(close);
      var scroll = S.el('div', 'jy-insp-scroll');
      scroll.appendChild(M.detail(graph, full));
      var host = node.kind === 'task' ? editor(id) : null;
      if (host) scroll.appendChild(host);
      else drop();
      aside.appendChild(scroll);
      return aside;
    };
    }
    ,
    run: function () {}
  });
})(typeof window !== 'undefined' ? window : this);
