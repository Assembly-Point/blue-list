/*
 * Role: the Automatisations page (concept, browser only). The list of workflows and the channels they use; a
 * workflow opens in the node editor (automations-editor.js). The open one and the channel are in the URL.
 * Exposes window.AutomationsUI.
 */
(function (global) {
  'use strict';

  var M = global.AutomationsModel;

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

  function field(label, control) {
    var f = el('label', 'au-field');
    f.appendChild(el('span', 'au-label', label));
    f.appendChild(control);
    return f;
  }

  function mount(root) {
    var storage;
    try { storage = global.localStorage; } catch (e) { storage = null; }
    var state = M.load(storage);
    var params = new URL(global.location.href).searchParams;
    var openId = params.get('id') || '';
    var openProvider = params.get('provider') || '';
    var undo = [];
    // What the editor keeps between redraws (view, selection, test message) for the open workflow.
    var memo = null;
    var redo = [];
    var failed = false;

    function url() {
      var u = new URL(global.location.href);
      [['id', openId], ['provider', openProvider]].forEach(function (p) {
        if (p[1]) u.searchParams.set(p[0], p[1]);
        else u.searchParams.delete(p[0]);
      });
      global.history.replaceState(null, '', u.href);
    }

    function commit(change) {
      undo.push(JSON.stringify(state));
      redo = [];
      change();
      failed = !M.save(storage, state);
      url();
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

    function row(a) {
      var item = el('li', 'au-item' + (a.enabled ? '' : ' is-off'));
      var head = el('div', 'au-row');
      var sw = el('input', 'au-switch');
      sw.type = 'checkbox';
      sw.checked = a.enabled;
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-label', 'Activer ' + a.name);
      // Concept: nothing runs yet, so the switch shows the state but cannot change it (the layout stays).
      sw.disabled = true;
      sw.title = 'Bientôt disponible';
      sw.addEventListener('change', function () { commit(function () { a.enabled = sw.checked; }); });
      head.appendChild(sw);
      head.appendChild(button('au-name', '', a.name, function () { open(a.id); }));

      var flow = el('span', 'au-flow');
      M.order(a).forEach(function (id, i) {
        var def = M.nodeType(M.findNode(a, id).type);
        if (i) flow.appendChild(icon('arrow-right'));
        var n = icon(def.icon);
        n.title = def.name;
        flow.appendChild(n);
      });
      head.appendChild(flow);

      var need = M.missing(state, a)[0];
      var problem = M.issues(a)[0];
      head.appendChild(need
        ? button('au-need', 'plug', 'Connecter ' + M.provider(need).name, function () { connect(need); })
        : el('span', problem ? 'au-warn' : 'au-ready', problem ? problem.text : a.enabled ? 'Prête' : 'En pause'));
      item.appendChild(head);

      if (global.ContextMenu) {
        global.ContextMenu.bind(head, function () {
          return [
            { id: 'edit', label: 'Modifier', icon: 'pencil', action: function () { open(a.id); } },
            // Same concept rule as the switch: pausing or enabling changes nothing that runs yet.
            { id: 'toggle', label: a.enabled ? 'Mettre en pause' : 'Activer', icon: a.enabled ? 'player-pause' : 'player-play', disabled: true,
              action: function () { commit(function () { a.enabled = !a.enabled; }); } },
            { id: 'duplicate', label: 'Dupliquer', icon: 'copy', action: function () { duplicate(a); } },
            { id: 'delete', label: 'Supprimer', icon: 'trash', danger: true, action: function () { remove(a); } },
          ];
        });
      }
      return item;
    }

    function connectForm(p) {
      var form = el('form', 'au-connect');
      var values = state.connections[p.id] || {};
      var inputs = {};
      form.appendChild(el('h3', '', p.name));
      p.fields.forEach(function (f) {
        var i = input(values[f.key], f.secret ? 'Avec le serveur' : f.placeholder, f.label);
        // Secrets are never stored in the browser: the field opens when the server side exists.
        i.disabled = !!f.secret;
        inputs[f.key] = i;
        form.appendChild(field(f.label, i));
      });
      var foot = el('div', 'au-foot');
      var ok = el('button', 'tp-btn tp-btn--primary', 'Enregistrer');
      ok.type = 'submit';
      foot.appendChild(ok);
      if (state.connections[p.id]) {
        foot.appendChild(button('tp-btn tp-btn--ghost au-danger', 'trash', 'Retirer', function () {
          openProvider = '';
          commit(function () { delete state.connections[p.id]; });
        }));
      }
      form.appendChild(foot);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var next = {};
        Object.keys(inputs).forEach(function (k) { next[k] = inputs[k].value; });
        next = M.publicValues(p.id, next);
        if (!Object.keys(next).length) {
          var first = form.querySelector('input:not(:disabled)');
          if (first) first.focus();
          return;
        }
        openProvider = '';
        commit(function () { state.connections[p.id] = next; });
      });
      return form;
    }

    function channels() {
      var sec = el('section', 'au-section');
      sec.appendChild(el('h2', '', 'Connexions'));
      var grid = el('div', 'au-channels');
      M.providers.forEach(function (p) {
        var values = state.connections[p.id];
        var card = button('au-channel' + (openProvider === p.id ? ' is-on' : ''), p.icon, '', function () {
          connect(openProvider === p.id ? '' : p.id);
        });
        card.setAttribute('aria-expanded', String(openProvider === p.id));
        card.appendChild(el('span', 'au-channel-name', p.name));
        card.appendChild(el('span', 'au-channel-value' + (values ? '' : ' is-empty'),
          values ? values[Object.keys(values)[0]] : 'Cliquer pour ajouter…'));
        grid.appendChild(card);
      });
      sec.appendChild(grid);
      var open = M.provider(openProvider);
      if (open) sec.appendChild(connectForm(open));
      return sec;
    }

    function draw() {
      root.textContent = '';
      var current = state.workflows.filter(function (x) { return x.id === openId; })[0];
      if (!current) openId = '';
      root.className = 'au-page' + (current ? ' is-editor' : '');
      if (failed) root.appendChild(el('p', 'au-error', 'Ce navigateur refuse l’enregistrement : les changements seront perdus.'));
      if (current) return editor(current);

      var head = el('header', 'au-head');
      head.appendChild(el('h1', '', 'Automatisations'));
      head.appendChild(el('span', 'au-badge', 'Concept : rien ne s’exécute encore'));
      head.appendChild(button('tp-btn tp-btn--primary au-add', 'plus', 'Automatisation', function () { add(); }));
      root.appendChild(head);

      if (state.workflows.length) {
        var list = el('ul', 'au-list');
        state.workflows.forEach(function (a) { list.appendChild(row(a)); });
        root.appendChild(list);
      }
      var templates = el('div', 'au-templates');
      M.TEMPLATES.forEach(function (t) {
        templates.appendChild(button('au-template', t.icon, t.name, function () { add(t); }));
      });
      if (!state.workflows.length) root.appendChild(templates);
      root.appendChild(channels());
    }

    function editor(current) {
      if (!memo || memo.id !== current.id) memo = { id: current.id, view: null, selected: [], edge: '', event: '', result: null, clip: null };
      global.AutomationsEditor.mount(root, {
        el: el, icon: icon, button: button, input: input,
        workflow: current, state: state, memo: memo,
        commit: commit,
        snapshot: function () { return JSON.stringify(state); },
        changed: function (before) {
          undo.push(before);
          redo = [];
          failed = !M.save(storage, state);
        },
        back: function () { open(''); },
        remove: function () { remove(current); },
        connect: connect,
      });
    }

    // The page lives as long as its document, so the listener is never removed.
    global.document.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey)) return;
      var key = e.key.toLowerCase();
      var again = key === 'y' || (key === 'z' && e.shiftKey);
      if (!again && key !== 'z') return;
      if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox') return;
      var from = again ? redo : undo;
      if (!from.length) return;
      e.preventDefault();
      (again ? undo : redo).push(JSON.stringify(state));
      state = M.normalize(JSON.parse(from.pop()));
      if (memo) { memo.result = null; memo.selected = []; memo.edge = ''; }
      failed = !M.save(storage, state);
      draw();
    });

    draw();
  }

  global.AutomationsUI = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
