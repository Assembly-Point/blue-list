/*
 * Role: the node editor of one workflow, on the shared GraphCanvas (same pan, zoom and wires as the Mindmap).
 * Palette on the left, nodes with input and output pins, a test bar that walks the graph and marks each node.
 * The page (automations-ui.js) owns saving and undo: every change goes through ctx.commit.
 * Exposes window.AutomationsEditor.
 */
(function (global) {
  'use strict';

  var M = global.AutomationsModel;
  var GC = global.GraphCanvas;
  var SVG = 'http://www.w3.org/2000/svg';
  var NODE_W = 216;

  /**
   * ctx: { el, icon, button, input, workflow, state, memo, commit(change), snapshot(), changed(), back(), remove(), connect(providerId) }
   * memo survives redraws: { view, selected: [ids], edge, event, result, clip }.
   */
  function mount(root, ctx) {
    var el = ctx.el;
    var w = ctx.workflow;
    var memo = ctx.memo;
    var cards = {};
    var gc;

    var bar = el('div', 'au-bar');
    var back = ctx.button('au-icon-btn', 'arrow-left', '', ctx.back);
    back.title = 'Toutes les automatisations';
    back.setAttribute('aria-label', back.title);
    bar.appendChild(back);
    var name = ctx.input(w.name, 'Nom', 'Nom', function (v) { ctx.commit(function () { w.name = v.trim() || w.name; }); });
    name.classList.add('au-title');
    bar.appendChild(name);
    var need = M.missing(ctx.state, w);
    var first = M.issues(w)[0];
    if (need.length) {
      bar.appendChild(ctx.button('au-need', 'plug', 'Connecter ' + M.provider(need[0]).name, function () { ctx.connect(need[0]); }));
    } else {
      bar.appendChild(el('span', first ? 'au-warn' : 'au-ready', first ? first.text : w.enabled ? 'Prête' : 'En pause'));
    }
    var del = ctx.button('au-icon-btn au-bar-end', 'trash', '', ctx.remove);
    del.title = 'Supprimer l’automatisation';
    del.setAttribute('aria-label', del.title);
    bar.appendChild(del);
    root.appendChild(bar);

    var body = el('div', 'au-studio');
    var palette = el('nav', 'au-palette');
    palette.setAttribute('aria-label', 'Nœuds');
    var category = '';
    M.nodeTypes.forEach(function (def) {
      if (def.category !== category) {
        category = def.category;
        palette.appendChild(el('span', 'au-cat', category));
      }
      var b = ctx.button('au-pal', def.icon, def.name, function () { add(def.id); });
      b.draggable = true;
      b.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/x-node', def.id); });
      palette.appendChild(b);
    });
    body.appendChild(palette);
    var stage = el('div', 'au-stage');
    stage.tabIndex = 0;
    body.appendChild(stage);
    root.appendChild(body);

    var test = el('form', 'au-test');
    var sources = w.nodes.map(function (n) { return M.nodeType(n.type); })
      .filter(function (d) { return d.category === 'Déclencheurs'; });
    var text = ctx.input(memo.event, 'Message d’essai', 'Message d’essai');
    text.addEventListener('input', function () { memo.event = text.value; });
    test.appendChild(text);
    var go = el('button', 'tp-btn tp-btn--secondary', 'Simuler');
    go.type = 'submit';
    go.disabled = !sources.length;
    test.appendChild(go);
    var said = el('span', 'au-muted');
    said.setAttribute('aria-live', 'polite');
    test.appendChild(said);
    test.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!sources.length) return;
      // every trigger of the workflow gets the same test message
      memo.result = { steps: {} };
      sources.forEach(function (d) {
        var run = M.simulate(w, { provider: d.provider, text: memo.event });
        Object.keys(run.steps).forEach(function (id) {
          if (!memo.result.steps[id] || run.steps[id].status !== 'idle') memo.result.steps[id] = run.steps[id];
        });
      });
      paint();
    });
    root.appendChild(test);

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
      var p = at || { x: (s.w / 2 - gc.view.x) / gc.view.k - NODE_W / 2, y: (s.h / 2 - gc.view.y) / gc.view.k - 60 };
      // not exactly on top of a node already there
      while (w.nodes.some(function (n) { return Math.abs(n.x - p.x) < 36 && Math.abs(n.y - p.y) < 36; })) { p.x += 36; p.y += 36; }
      var node = M.makeNode(type, GC.snap(p.x), GC.snap(p.y));
      memo.selected = [node.id];
      memo.result = null;
      ctx.commit(function () { w.nodes.push(node); });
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
      memo.result = null;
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
      var row = cards[nodeId].querySelector('[data-' + dir + '="' + port + '"]');
      var out = dir === 'out';
      return { x: n.x + (out ? NODE_W : 0), y: n.y + row.offsetTop + row.offsetHeight / 2, nx: out ? 1 : -1, ny: 0 };
    }

    function wires() {
      while (gc.svg.firstChild) gc.svg.removeChild(gc.svg.firstChild);
      w.edges.forEach(function (e) {
        var d = GC.wirePath(anchor(e.from.node, 'out', e.from.port), anchor(e.to.node, 'in', e.to.port));
        var from = M.nodeType(M.findNode(w, e.from.node).type).outputs.filter(function (p) { return p.name === e.from.port; })[0];
        var path = global.document.createElementNS(SVG, 'path');
        path.setAttribute('d', d);
        path.setAttribute('class', 'au-wire' + (memo.edge === e.id ? ' is-on' : ''));
        path.style.stroke = M.DATA_TYPES[from.type].color;
        path.setAttribute('data-edge', e.id);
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

    /** Selection and test results only touch classes and text: nothing is rebuilt. */
    function paint() {
      var steps = (memo.result && memo.result.steps) || {};
      var ran = 0;
      w.nodes.forEach(function (n) {
        var card = cards[n.id];
        var step = steps[n.id];
        card.classList.toggle('is-selected', memo.selected.indexOf(n.id) >= 0);
        card.classList.toggle('is-done', !!step && step.status === 'done');
        card.classList.toggle('is-idle', !!step && step.status !== 'done');
        var out = card.querySelector('.au-value');
        out.textContent = step && step.status === 'done' ? step.value : '';
        out.hidden = !out.textContent;
        if (step && step.status === 'done') ran += 1;
      });
      said.textContent = memo.result ? ran + (ran > 1 ? ' nœuds exécutés' : ' nœud exécuté') : '';
      wires();
    }

    function pinRow(n, p, dir) {
      var row = el('div', 'au-port au-port--' + dir);
      row.setAttribute('data-' + dir, p.name);
      var pin = el('span', 'au-pin gc-nodrag');
      pin.style.background = M.DATA_TYPES[p.type].color;
      pin.title = M.DATA_TYPES[p.type].label;
      pin.setAttribute('data-node', n.id);
      pin.setAttribute('data-port', p.name);
      pin.setAttribute('data-dir', dir);
      if (dir === 'out') pin.addEventListener('pointerdown', function (ev) { drag(ev, n.id, p.name); });
      row.appendChild(pin);
      row.appendChild(el('span', '', p.label));
      return row;
    }

    function drag(ev, nodeId, port) {
      var from = { node: nodeId, port: port };
      gc.wire(ev, {
        from: anchor(nodeId, 'out', port),
        targetAt: function (under) {
          var hit = under && under.closest ? under.closest('.au-port--in') : null;
          if (!hit || !stage.contains(hit)) return null;
          var pin = hit.querySelector('.au-pin');
          var to = pin.getAttribute('data-node') + '/' + pin.getAttribute('data-port');
          return M.wireError(w, from, { node: pin.getAttribute('data-node'), port: pin.getAttribute('data-port') }) ? null : to;
        },
        anchorFor: function (to) { var t = to.split('/'); return anchor(t[0], 'in', t[1]); },
        onDrop: function (to) {
          var t = to.split('/');
          memo.result = null;
          ctx.commit(function () { M.connect(w, from, { node: t[0], port: t[1] }); });
        },
      });
    }

    function drawNode(n) {
      var def = M.nodeType(n.type);
      var card = el('div', 'au-node');
      card.style.left = n.x + 'px';
      card.style.top = n.y + 'px';
      var head = el('div', 'au-node-head');
      head.appendChild(ctx.icon(def.icon));
      head.appendChild(el('span', '', def.name));
      card.appendChild(head);
      def.inputs.forEach(function (p) { card.appendChild(pinRow(n, p, 'in')); });
      def.outputs.forEach(function (p) { card.appendChild(pinRow(n, p, 'out')); });
      def.config.forEach(function (f) {
        var box = ctx.input(n.config[f.key], f.placeholder, f.label, function (v) {
          memo.result = null;
          ctx.commit(function () { n.config[f.key] = v; });
        });
        box.classList.add('gc-nodrag');
        card.appendChild(box);
      });
      var value = el('div', 'au-value');
      value.hidden = true;
      card.appendChild(value);
      card.addEventListener('pointerdown', function (ev) {
        if (ev.button) return;
        if (!/^(INPUT|TEXTAREA)$/.test(ev.target.tagName)) stage.focus({ preventScroll: true });
        var at = memo.selected.indexOf(n.id);
        if (ev.shiftKey) {
          if (at >= 0) memo.selected.splice(at, 1);
          else memo.selected.push(n.id);
          select(memo.selected, '');
        } else if (at < 0 || memo.edge) select([n.id], '');
      }, true);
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
