/*
 * Role: the Automatisations page. The list of workflows with their recent runs, the starting templates and the
 * connections; a workflow opens in the node editor (automations-editor.js). The open one and the connection are in
 * the URL. With a server (automations-api.js) it saves and runs there; without, it saves here and only simulates.
 * Exposes window.AutomationsUI.
 */
(function (global) {
  'use strict';

  var M = global.AutomationsModel;
  var P = global.AutomationsPanels;
  var Api = global.AutomationsApi;

  function el(tag, cls, text) {
    var n = global.document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function icon(name) { return el('i', 'ti ti-' + name); }

  function button(cls, iconName, label, onClick) {
    var b = el('button', cls);
    b.type = 'button';
    if (iconName) b.appendChild(icon(iconName));
    if (label) b.appendChild(el('span', '', label));
    b.addEventListener('click', onClick);
    return b;
  }

  function input(value, placeholder, label, onChange) {
    var i = el('input', 'tp-input au-input');
    i.type = 'text';
    i.value = value || '';
    i.placeholder = placeholder || '';
    i.setAttribute('aria-label', label);
    if (onChange) i.addEventListener('change', function () { onChange(i.value); });
    return i;
  }

  function mount(root) {
    var storage;
    try { storage = global.localStorage; } catch (e) { storage = null; }
    var state = M.load(storage);
    var remote = { runs: [], hooks: {}, queued: 0, ready: !Api.on };
    var params = new URL(global.location.href).searchParams;
    var openId = params.get('id') || '';
    var openProvider = params.get('provider') || '';
    var undo = [];
    var redo = [];
    // What the editor keeps between redraws (view, selection, test message) for the open workflow.
    var memo = null;
    var failed = '';
    var sending = Promise.resolve();

    function url() {
      var u = new URL(global.location.href);
      [['id', openId], ['provider', openProvider]].forEach(function (p) {
        if (p[1]) u.searchParams.set(p[0], p[1]);
        else u.searchParams.delete(p[0]);
      });
      global.history.replaceState(null, '', u.href);
    }

    /* ── server ── */

    function take(data) {
      state.connections = data.connections || {};
      remote.runs = data.runs || [];
      remote.hooks = data.hooks || {};
      remote.queued = data.queued || 0;
    }

    function report(err) {
      failed = err.message;
      draw();
    }

    /** Server calls one after the other, so an older answer never replaces a newer one. */
    function send(make) {
      sending = sending.then(make).then(function (data) { failed = ''; take(data); draw(); }).catch(report);
      return sending;
    }

    function persist() {
      var stored = M.save(storage, state);
      if (!Api.on) failed = stored ? '' : 'Ce navigateur refuse l’enregistrement : les changements seront perdus.';
      else if (remote.ready) send(function () { return Api.save(state.workflows); });
    }

    /** Re-reads the runs (never while a field is being typed in). */
    function refresh() {
      if (!Api.on || !remote.ready) return;
      var active = global.document.activeElement;
      if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) && active.type !== 'checkbox') return;
      send(function () { return Api.load(); });
    }

    function start() {
      if (!Api.on) return;
      Api.load().then(function (data) {
        take(data);
        remote.ready = true;
        // First visit: the workflows made in this browser move to the account.
        if (data.flows.length || !state.workflows.length) state.workflows = M.normalize({ workflows: data.flows }).workflows;
        else persist();
        M.save(storage, state);
        draw();
      }).catch(report);
    }

    /* ── changes ── */

    function commit(change) {
      undo.push(JSON.stringify(state.workflows));
      redo = [];
      change();
      url();
      persist();
      draw();
    }

    function add(template) {
      var a = M.create(template);
      openId = a.id;
      commit(function () { state.workflows.unshift(a); });
    }

    function remove(a) {
      if (openId === a.id) openId = '';
      commit(function () { state.workflows = state.workflows.filter(function (x) { return x.id !== a.id; }); });
    }

    function duplicate(a) {
      var copy = M.cloneNodes(a.nodes, a.edges);
      var w = M.create({ name: a.name + ' (copie)' });
      w.enabled = a.enabled;
      w.nodes = copy.nodes;
      w.edges = copy.edges;
      commit(function () { state.workflows.splice(state.workflows.indexOf(a) + 1, 0, w); });
    }

    function open(id) {
      openId = id;
      url();
      draw();
    }

    function connect(id) {
      openId = '';
      openProvider = id;
      url();
      draw();
      var n = root.querySelector('.au-connect');
      if (n) n.scrollIntoView({ block: 'nearest' });
    }

    /** With a server the workflow really runs; without one, the graph is only walked. */
    function test(w, text) {
      memo.event = text;
      memo.run = '';
      if (Api.on) {
        send(function () { return Api.run(w.id, text); }).then(function () {
          [1500, 4000, 10000].forEach(function (ms) { global.setTimeout(refresh, ms); });
        });
        return;
      }
      var steps = {};
      w.nodes.map(function (n) { return M.nodeType(n.type); }).filter(function (d) { return d.category === 'Déclencheurs'; }).forEach(function (d) {
        var walk = M.simulate(w, { provider: d.source, text: text }).steps;
        Object.keys(walk).forEach(function (id) {
          if (steps[id] && walk[id].status === 'idle') return;
          steps[id] = { status: walk[id].status === 'done' ? 'ok' : 'skipped', value: walk[id].value, at: 0, ms: 0, tries: 1 };
        });
      });
      memo.simulated = { id: 'sim', flow: w.id, at: Date.now(), status: 'ok', ms: 0, steps: steps };
      draw();
    }

    /* ── list ── */

    function runsOf(id) { return remote.runs.filter(function (r) { return r.flow === id; }); }

    function figures() {
      var done = remote.runs.filter(function (r) { return r.status !== 'waiting'; });
      var times = done.map(function (r) { return r.ms; }).sort(function (a, b) { return a - b; });
      var good = done.filter(function (r) { return r.status === 'ok'; }).length;
      var box = el('div', 'au-kpis');
      [['Exécutions récentes', String(remote.runs.length)],
        ['Réussite', done.length ? String(Math.round((good / done.length) * 1000) / 10).replace('.', ',') + ' %' : '·'],
        ['Durée médiane', times.length ? P.duration(times[Math.floor(times.length / 2)]) : '·'],
        ['En file maintenant', String(remote.queued)]].forEach(function (k) {
        var card = el('div', 'au-kpi');
        card.appendChild(el('span', 'au-label', k[0]));
        card.appendChild(el('strong', '', k[1]));
        box.appendChild(card);
      });
      return box;
    }

    function chain(ids, types) {
      var flow = el('span', 'au-flow');
      types.forEach(function (type, i) {
        var def = M.nodeType(type);
        if (i) flow.appendChild(icon('chevron-right'));
        var t = P.tile({ el: el, icon: icon }, def);
        t.title = def.name;
        flow.appendChild(t);
      });
      return flow;
    }

    function toggle(a) { commit(function () { a.enabled = !a.enabled; }); }

    function row(a) {
      var runs = runsOf(a.id);
      var item = el('li', 'au-row' + (a.enabled ? '' : ' is-off'));
      var sw = el('input', 'au-switch');
      sw.type = 'checkbox';
      sw.checked = a.enabled;
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-label', 'Activer ' + a.name);
      sw.addEventListener('change', function () { toggle(a); });
      item.appendChild(sw);
      item.appendChild(button('au-name', '', a.name, function () { open(a.id); }));
      item.appendChild(chain(a.id, M.order(a).map(function (id) { return M.findNode(a, id).type; })));

      var need = Api.on && M.missing(state, a)[0];
      var problem = M.issues(a)[0];
      item.appendChild(need
        ? button('au-need au-col-last', 'plug', 'Connecter ' + M.provider(need).name, function () { connect(need); })
        : el('span', 'au-col-last' + (problem ? ' au-warn' : ''), problem ? problem.text : runs[0] ? P.when(runs[0].at) : ''));

      var spark = el('span', 'au-spark');
      runs.slice(0, 8).reverse().forEach(function (r) {
        var u = el('u', 'is-' + r.status);
        u.title = P.when(r.at);
        spark.appendChild(u);
      });
      item.appendChild(spark);
      item.appendChild(el('span', 'au-col-ms', runs[0] ? P.duration(runs[0].ms) : ''));

      function actions() {
        return [
          { id: 'edit', label: 'Modifier', icon: 'pencil', action: function () { open(a.id); } },
          { id: 'toggle', label: a.enabled ? 'Mettre en pause' : 'Activer', icon: a.enabled ? 'player-pause' : 'player-play', action: function () { toggle(a); } },
          { id: 'duplicate', label: 'Dupliquer', icon: 'copy', action: function () { duplicate(a); } },
          { id: 'delete', label: 'Supprimer', icon: 'trash', danger: true, action: function () { remove(a); } },
        ];
      }
      var more = button('au-icon-btn', 'dots', '', function (e) {
        e.stopPropagation();
        item.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY }));
      });
      more.setAttribute('aria-label', 'Actions de ' + a.name);
      item.appendChild(more);
      if (global.ContextMenu) global.ContextMenu.bind(item, actions);
      return item;
    }

    /* ── connections ── */

    function connectForm(p) {
      var form = el('form', 'au-connect');
      var values = state.connections[p.id];
      var inputs = {};
      form.appendChild(el('h3', '', p.name));
      p.fields.forEach(function (f) {
        var i = input((values || {})[f.key], f.secret && values ? 'Enregistré' : f.placeholder, f.label);
        if (f.secret) { i.type = 'password'; i.autocomplete = 'off'; }
        inputs[f.key] = i;
        var box = el('label', 'au-field');
        box.appendChild(el('span', 'au-label', f.label));
        box.appendChild(i);
        form.appendChild(box);
      });
      var foot = el('div', 'au-foot');
      var ok = el('button', 'tp-btn tp-btn--primary', 'Enregistrer');
      ok.type = 'submit';
      foot.appendChild(ok);
      if (values) {
        foot.appendChild(button('tp-btn tp-btn--ghost au-danger', 'trash', 'Retirer', function () {
          openProvider = '';
          url();
          send(function () { return Api.disconnect(p.id); });
        }));
      }
      form.appendChild(foot);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var next = {};
        Object.keys(inputs).forEach(function (k) { next[k] = inputs[k].value; });
        ok.disabled = true;
        send(function () {
          return Api.connect(p.id, next).then(function (data) { openProvider = ''; url(); return data; });
        });
      });
      return form;
    }

    function channels() {
      var sec = el('section', 'au-section au-connections');
      sec.appendChild(el('h2', '', 'Connexions'));
      var grid = el('div', 'au-cards');
      M.providers.forEach(function (p) {
        var values = state.connections[p.id];
        var card = button('au-card' + (openProvider === p.id ? ' is-on' : ''), p.icon, p.name, function () {
          connect(openProvider === p.id ? '' : p.id);
        });
        card.disabled = !!p.soon || !Api.on;
        card.appendChild(el('span', 'au-card-note', p.soon ? 'Bientôt' : !Api.on ? 'Dans bluelist.io' : values ? 'Connecté' : 'Cliquer pour ajouter…'));
        grid.appendChild(card);
      });
      sec.appendChild(grid);
      var open = M.provider(openProvider);
      if (open && !open.soon && Api.on) sec.appendChild(connectForm(open));
      return sec;
    }

    /* ── page ── */

    function draw() {
      root.textContent = '';
      var current = state.workflows.filter(function (x) { return x.id === openId; })[0];
      if (!current && remote.ready) openId = '';
      root.className = 'au-page' + (current ? ' is-editor' : '');
      if (failed) root.appendChild(el('p', 'au-error', failed));
      if (current) return editor(current);

      var head = el('header', 'au-head');
      head.appendChild(el('h1', '', 'Automatisations'));
      if (!Api.on) head.appendChild(el('span', 'au-badge', 'Simulation : l’exécution se fait dans bluelist.io/app'));
      var add1 = button('tp-btn tp-btn--primary au-add', 'plus', 'Automatisation', function () { add(); });
      head.appendChild(add1);
      root.appendChild(head);

      if (remote.runs.length) root.appendChild(figures());
      if (state.workflows.length) {
        var list = el('ul', 'au-list');
        state.workflows.forEach(function (a) { list.appendChild(row(a)); });
        root.appendChild(list);
      }
      var models = el('section', 'au-section');
      models.appendChild(el('h2', '', 'Modèles'));
      var cards = el('div', 'au-cards');
      M.TEMPLATES.forEach(function (t) {
        var card = button('au-template', '', t.name, function () { add(t); });
        card.insertBefore(chain('', t.nodes.map(function (n) { return n[0]; })), card.firstChild);
        cards.appendChild(card);
      });
      models.appendChild(cards);
      root.appendChild(models);
      root.appendChild(channels());
    }

    function editor(current) {
      if (!memo || memo.id !== current.id) memo = { id: current.id, view: null, selected: [], edge: '', event: '', run: '', search: '', clip: null, simulated: null };
      global.AutomationsEditor.mount(root, {
        el: el, icon: icon, button: button, input: input,
        workflow: current, state: state, memo: memo,
        server: Api.on, hooks: remote.hooks,
        runs: Api.on ? runsOf(current.id) : memo.simulated ? [memo.simulated] : [],
        commit: commit,
        snapshot: function () { return JSON.stringify(state.workflows); },
        changed: function (before) {
          undo.push(before);
          redo = [];
          persist();
        },
        back: function () { open(''); },
        remove: function () { remove(current); },
        toggle: function () { toggle(current); },
        test: function (text) { test(current, text); },
        pickRun: function (id) { memo.run = id; draw(); },
        connect: connect,
      });
    }

    // The page lives as long as its document, so the listeners are never removed.
    global.document.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey)) return;
      var key = e.key.toLowerCase();
      var again = key === 'y' || (key === 'z' && e.shiftKey);
      if (!again && key !== 'z') return;
      if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox') return;
      var from = again ? redo : undo;
      if (!from.length) return;
      e.preventDefault();
      (again ? undo : redo).push(JSON.stringify(state.workflows));
      state.workflows = M.normalize({ workflows: JSON.parse(from.pop()) }).workflows;
      if (memo) { memo.selected = []; memo.edge = ''; }
      persist();
      draw();
    });
    global.document.addEventListener('visibilitychange', function () { if (!global.document.hidden) refresh(); });

    draw();
    start();
  }

  global.AutomationsUI = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
