/*
 * Role: the node editor of one workflow, on the shared GraphCanvas (same pan, zoom and wires as the Mindmap).
 * Verb palette on the left, blocks with input and output pins, settings on the right, runs underneath.
 * The page (automations-ui.js) owns saving and undo: every change goes through ctx.commit.
 * Needs automations-panels.js. Exposes window.AutomationsEditor.
 */
(function (global) {
  'use strict';

  var M = global.AutomationsModel;
  var GC = global.GraphCanvas;
  var P = global.AutomationsPanels;
  var SVG = 'http://www.w3.org/2000/svg';
  var NODE_W = 214;
  var GROUPS = [['Quand…', /^Quand /, 'Déclencheurs'], ['Si…', /^Si /, 'filter'], ['Alors…', null, '']];

  function groupOf(def) {
    if (def.category === 'Déclencheurs') return 0;
    return def.id === 'filter' ? 1 : 2;
  }

  function fold(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }

  /**
   * ctx: { el, icon, button, input, workflow, state, memo, server, hooks, runs, commit(change), snapshot(), changed(),
   *        back(), remove(), toggle(), test(text), connect(providerId), redraw() }
   * memo survives redraws: { view, selected: [ids], edge, event, run, search, clip }.
   */
  function mount(root, ctx) {
    var el = ctx.el;
    var w = ctx.workflow;
    var memo = ctx.memo;
    var cards = {};
    var gc;
    var run = ctx.runs.filter(function (r) { return r.id === memo.run; })[0] || ctx.runs[0] || null;

    var bar = el('div', 'au-bar');
    var back = ctx.button('au-icon-btn', 'arrow-left', '', ctx.back);
    back.title = 'Toutes les automatisations';
    back.setAttribute('aria-label', back.title);
    bar.appendChild(back);
    var name = ctx.input(w.name, 'Nom', 'Nom', function (v) { ctx.commit(function () { w.name = v.trim() || w.name; }); });
    name.classList.add('au-title');
    bar.appendChild(name);
    var sw = el('input', 'au-switch');
    sw.type = 'checkbox';
    sw.checked = w.enabled;
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-label', 'Activer');
    if (!w.enabled && M.blocker(w)) { sw.disabled = true; sw.title = M.blocker(w); }
    sw.addEventListener('change', ctx.toggle);
    bar.appendChild(sw);
    var need = ctx.server ? M.missing(ctx.state, w) : [];
    var first = M.issues(w)[0];
    if (need.length) {
      bar.appendChild(ctx.button('au-need', 'plug', 'Connecter ' + M.provider(need[0]).name, function () { ctx.connect(need[0]); }));
    } else if (first) {
      bar.appendChild(el('span', 'au-warn', first.text));
    }
    var text = ctx.input(memo.event, 'Message d’essai', 'Message d’essai');
    text.classList.add('au-try');
    text.addEventListener('input', function () { memo.event = text.value; });
    text.addEventListener('keydown', function (e) { if (e.key === 'Enter') ctx.test(text.value); });
    bar.appendChild(text);
    var go = ctx.button('tp-btn tp-btn--primary', 'player-play', ctx.server ? 'Tester' : 'Simuler', function () { ctx.test(text.value); });
    go.disabled = !w.nodes.some(function (n) { return M.nodeType(n.type).category === 'Déclencheurs'; });
    bar.appendChild(go);
    var del = ctx.button('au-icon-btn', 'trash', '', ctx.remove);
    del.title = 'Supprimer l’automatisation';
    del.setAttribute('aria-label', del.title);
    bar.appendChild(del);
    root.appendChild(bar);

    var body = el('div', 'au-studio');
    var palette = el('nav', 'au-palette');
    palette.setAttribute('aria-label', 'Blocs');
    var search = ctx.input(memo.search, 'Chercher une action', 'Chercher une action');
    search.classList.add('au-search');
    palette.appendChild(search);
    var groups = GROUPS.map(function (g, i) {
      var box = el('div', 'au-group');
      box.appendChild(el('span', 'au-cat', g[0]));
      M.nodeTypes.filter(function (def) { return def.live && groupOf(def) === i; }).forEach(function (def) {
        var label = g[1] ? def.name.replace(g[1], '') : def.name;
        var b = ctx.button('au-pal', '', label.charAt(0).toLowerCase() + label.slice(1), function () { add(def.id); });
        b.insertBefore(P.tile(ctx, def), b.firstChild);
        b.draggable = true;
        b.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/x-node', def.id); });
        box.appendChild(b);
      });
      palette.appendChild(box);
      return box;
    });
    function filter() {
      memo.search = search.value;
      var q = fold(search.value.trim());
      groups.forEach(function (box) {
        var shown = 0;
        Array.prototype.forEach.call(box.querySelectorAll('.au-pal'), function (b) {
          b.hidden = fold(b.textContent).indexOf(q) < 0;
          if (!b.hidden) shown += 1;
        });
        box.hidden = !shown;
      });
    }
    search.addEventListener('input', filter);
    filter();
    body.appendChild(palette);
    var stage = el('div', 'au-stage');
    stage.tabIndex = 0;
    body.appendChild(stage);
    var side = el('div', 'au-side');
    body.appendChild(side);
    root.appendChild(body);
    root.appendChild(P.runs(ctx, ctx.runs, run));

    gc = GC.create(stage, {
      view: memo.view, minK: 0.3, maxK: 2,
      onView: function (v) { memo.view = v; },
      onBackground: function () { select([], ''); },
    });
    var zoom = GC.zoomTools({
      zoomBy: function (f) { gc.zoomBy(f); },
      reset: function () { gc.zoomBy(1 / gc.view.k); },
      fit: fit,
    });
    stage.appendChild(zoom.el);

    function fit() {
      if (!w.nodes.length) return;
      var box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      w.nodes.forEach(function (n) {
        box.x0 = Math.min(box.x0, n.x);
        box.y0 = Math.min(box.y0, n.y);
        box.x1 = Math.max(box.x1, n.x + NODE_W);
        box.y1 = Math.max(box.y1, n.y + cards[n.id].offsetHeight);
      });
      var s = gc.size();
      gc.setView(GC.fitView(box, s.w, s.h, 24, 1, 0.3));
    }

    function add(type, at) {
      var s = gc.size();
      // Clicked (not dropped): the block goes after the selected one, or the right-most one, and is wired to it.
      var last = at ? null : M.findNode(w, memo.selected[0]) || w.nodes.slice().sort(function (a, b) { return b.x - a.x; })[0];
      var p = at || (last ? { x: last.x + NODE_W + 72, y: last.y }
        : { x: (s.w / 2 - gc.view.x) / gc.view.k - NODE_W / 2, y: (s.h / 2 - gc.view.y) / gc.view.k - 60 });
      // not exactly on top of a block already there
      while (w.nodes.some(function (n) { return Math.abs(n.x - p.x) < 36 && Math.abs(n.y - p.y) < 36; })) { p.x += 36; p.y += 36; }
      var node = M.makeNode(type, GC.snap(p.x), GC.snap(p.y));
      memo.selected = [node.id];
      if (!at) memo.view = null;
      ctx.commit(function () {
        w.nodes.push(node);
        var input = M.nodeType(type).inputs[0];
        if (!last || !input) return;
        M.nodeType(last.type).outputs.some(function (out) {
          var taken = w.edges.some(function (e) { return e.from.node === last.id && e.from.port === out.name; });
          return (!taken || M.nodeType(last.type).outputs.length === 1) && !M.connect(w, { node: last.id, port: out.name }, { node: node.id, port: input.name });
        });
      });
    }

    stage.addEventListener('dragover', function (e) { e.preventDefault(); });
    stage.addEventListener('drop', function (e) {
      var type = e.dataTransfer.getData('text/x-node');
      if (!type) return;
      e.preventDefault();
      add(type, gc.toWorld(e));
    });

    function select(ids, edgeId) {
      memo.selected = ids;
      memo.edge = edgeId;
      paint();
    }

    function remove() {
      var ids = memo.selected.slice();
      var edgeId = memo.edge;
      if (!ids.length && !edgeId) return;
      memo.selected = [];
      memo.edge = '';
      ctx.commit(function () {
        M.removeNodes(w, ids);
        w.edges = w.edges.filter(function (e) { return e.id !== edgeId; });
      });
    }

    function copy() {
      memo.clip = JSON.parse(JSON.stringify({
        nodes: w.nodes.filter(function (n) { return memo.selected.indexOf(n.id) >= 0; }),
        edges: w.edges,
      }));
    }

    function paste() {
      if (!memo.clip || !memo.clip.nodes.length) return;
      var c = M.cloneNodes(memo.clip.nodes, memo.clip.edges, 36, 36);
      memo.selected = c.nodes.map(function (n) { return n.id; });
      memo.clip = JSON.parse(JSON.stringify(c));
      ctx.commit(function () {
        w.nodes = w.nodes.concat(c.nodes);
        w.edges = w.edges.concat(c.edges);
      });
    }

    stage.addEventListener('keydown', function (e) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      var mod = e.ctrlKey || e.metaKey;
      var key = e.key.toLowerCase();
      if (key === 'delete' || key === 'backspace') remove();
      else if (mod && key === 'a') select(w.nodes.map(function (n) { return n.id; }), '');
      else if (mod && key === 'c') copy();
      else if (mod && key === 'v') paste();
      else if (mod && key === 'd') { copy(); paste(); }
      else if (key === 'escape') select([], '');
      else return;
      e.preventDefault();
    });

    /** Pin position in world space, measured from the drawn card. */
    function anchor(nodeId, dir, port) {
      var n = M.findNode(w, nodeId);
      var pin = cards[nodeId].querySelector('.au-pin[data-dir="' + dir + '"][data-port="' + port + '"]');
      var out = dir === 'out';
      return { x: n.x + (out ? NODE_W : 0), y: n.y + pin.offsetTop + pin.offsetHeight / 2, nx: out ? 1 : -1, ny: 0 };
    }

    function wires() {
      while (gc.svg.firstChild) gc.svg.removeChild(gc.svg.firstChild);
      w.edges.forEach(function (e) {
        var d = GC.wirePath(anchor(e.from.node, 'out', e.from.port), anchor(e.to.node, 'in', e.to.port));
        var def = M.nodeType(M.findNode(w, e.from.node).type);
        var step = run && run.steps[e.to.node];
        var path = global.document.createElementNS(SVG, 'path');
        path.setAttribute('d', d);
        path.setAttribute('class', 'au-wire au-tone-' + P.tone(def) + (memo.edge === e.id ? ' is-on' : '')
          + (step && step.status === 'skipped' ? ' is-idle' : '') + (step && step.status === 'waiting' ? ' is-live' : ''));
        var hit = global.document.createElementNS(SVG, 'path');
        hit.setAttribute('d', d);
        hit.setAttribute('class', 'au-wire-hit');
        hit.addEventListener('pointerdown', function (ev) {
          if (ev.button) return;
          ev.stopPropagation();
          stage.focus({ preventScroll: true });
          select([], e.id);
        });
        gc.svg.appendChild(path);
        gc.svg.appendChild(hit);
      });
    }

    /** Selection only touches classes and the side panel: the canvas is not rebuilt. */
    function paint() {
      w.nodes.forEach(function (n) { cards[n.id].classList.toggle('is-selected', memo.selected.indexOf(n.id) >= 0); });
      var one = memo.selected.length === 1 ? M.findNode(w, memo.selected[0]) : null;
      side.textContent = '';
      ctx.removeSelected = remove;
      side.appendChild(P.inspector(ctx, one, run));
      wires();
    }

    function pin(n, p, dir, index, count) {
      var dot = el('span', 'au-pin au-pin--' + dir + ' gc-nodrag');
      dot.style.top = (count > 1 ? 8 + index * 24 : 19) + 'px';
      dot.title = M.DATA_TYPES[p.type].label;
      dot.setAttribute('data-node', n.id);
      dot.setAttribute('data-port', p.name);
      dot.setAttribute('data-dir', dir);
      if (dir === 'out') dot.addEventListener('pointerdown', function (ev) { drag(ev, n.id, p.name); });
      return dot;
    }

    function drag(ev, nodeId, port) {
      var from = { node: nodeId, port: port };
      gc.wire(ev, {
        from: anchor(nodeId, 'out', port),
        targetAt: function (under) {
          var card = under && under.closest ? under.closest('.au-node') : null;
          var dot = card && stage.contains(card) ? card.querySelector('.au-pin--in') : null;
          if (!dot) return null;
          var node = dot.getAttribute('data-node');
          var to = dot.getAttribute('data-port');
          return M.wireError(w, from, { node: node, port: to }) ? null : node + '/' + to;
        },
        anchorFor: function (to) { var t = to.split('/'); return anchor(t[0], 'in', t[1]); },
        onDrop: function (to) {
          var t = to.split('/');
          ctx.commit(function () { M.connect(w, from, { node: t[0], port: t[1] }); });
        },
      });
    }

    function drawNode(n) {
      var def = M.nodeType(n.type);
      var step = run && run.steps[n.id];
      var card = el('div', 'au-node au-tone-' + P.tone(def) + (step ? ' is-' + step.status : ''));
      card.style.left = n.x + 'px';
      card.style.top = n.y + 'px';
      var head = el('div', 'au-node-head');
      head.appendChild(P.tile(ctx, def));
      head.appendChild(el('strong', '', def.name));
      card.appendChild(head);
      var said = def.config.map(function (f) { return n.config[f.key]; }).filter(Boolean)[0];
      if (def.config.length) card.appendChild(el('div', 'au-node-body' + (said ? '' : ' is-empty'), said || 'Cliquer pour ajouter…'));
      var foot = el('div', 'au-node-foot');
      if (step) {
        foot.appendChild(ctx.icon(P.STATUS[step.status][0]));
        foot.appendChild(el('span', '', P.STATUS[step.status][1]));
        foot.appendChild(el('span', 'au-run-ms', run.seq && step.status !== 'skipped' ? P.duration(step.ms) : ''));
      }
      if (step) card.appendChild(foot);
      def.inputs.forEach(function (p, i) { card.appendChild(pin(n, p, 'in', i, def.inputs.length)); });
      def.outputs.forEach(function (p, i) {
        card.appendChild(pin(n, p, 'out', i, def.outputs.length));
        if (def.outputs.length > 1) {
          var label = el('span', 'au-pin-label', p.label);
          label.style.top = (i ? 40 : -4) + 'px';
          card.appendChild(label);
        }
      });
      card.addEventListener('pointerdown', function (ev) {
        if (ev.button) return;
        stage.focus({ preventScroll: true });
        var at = memo.selected.indexOf(n.id);
        if (ev.shiftKey) {
          if (at >= 0) memo.selected.splice(at, 1);
          else memo.selected.push(n.id);
          select(memo.selected, '');
        } else if (at < 0 || memo.edge) select([n.id], '');
      }, true);
      if (global.ContextMenu) {
        global.ContextMenu.bind(card, function () {
          if (memo.selected.indexOf(n.id) < 0) select([n.id], '');
          return [
            { id: 'duplicate', label: 'Dupliquer', icon: 'copy', action: function () { copy(); paste(); } },
            { id: 'delete', label: 'Supprimer', icon: 'trash', danger: true, action: remove },
          ];
        });
      }
      var before = null;
      gc.dragNode(card, {
        node: n,
        onStart: function () { before = ctx.snapshot(); },
        onMove: function (x, y) { card.style.left = x + 'px'; card.style.top = y + 'px'; wires(); },
        onEnd: function (moved) { if (moved) ctx.changed(before); },
      });
      cards[n.id] = card;
      gc.world.appendChild(card);
    }

    w.nodes.forEach(drawNode);
    paint();
    if (!memo.view) fit();
    if (memo.focus) stage.focus({ preventScroll: true });
    stage.addEventListener('focusin', function () { memo.focus = true; });
  }

  global.AutomationsEditor = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
