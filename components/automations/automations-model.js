/*
 * Role: the automations framework, concept stage (pure logic, no DOM, no network).
 * An automation is a workflow, like the Studio of vvd-photo-metadata: plain JSON nodes with typed input and
 * output ports, joined by edges:
 *   { id, name, enabled, nodes: [{ id, type, x, y, config }], edges: [{ id, from: { node, port }, to: { node, port } }] }
 * Node types are declared in automations-nodes.js with registerNode. Nothing runs yet: simulate() only says
 * what a server would do. Exposes window.AutomationsModel.
 */
(function (global) {
  'use strict';

  var STORAGE_NAME = 'blue-list/automations';

  var providers = [];
  var nodeTypes = [];

  /** Data that flows along a wire, and what each input also accepts besides its own type. */
  var DATA_TYPES = {
    Message: { label: 'Message', color: '#4da3ff' },
    Text: { label: 'Texte', color: '#c792ea' },
    Task: { label: 'Carte', color: '#3ddc97' },
  };
  var ALSO_ACCEPTED = { Text: ['Message', 'Task'] };

  function byId(list, id) {
    return list.filter(function (x) { return x.id === id; })[0] || null;
  }

  function register(list, def) {
    var i = list.indexOf(byId(list, def.id));
    if (i >= 0) list[i] = def;
    else list.push(def);
    return def;
  }

  /** { id, name, icon, fields: [{ key, label, placeholder, secret }] } */
  function registerProvider(def) { return register(providers, def); }

  /**
   * { id, name, icon, category, provider, inputs: [{ name, label, type, required }], outputs: [{ name, label, type }],
   *   config: [{ key, label, placeholder, default }], run(inputs, config, event) -> outputs by port, or null to stop }
   */
  function registerNode(def) {
    def.inputs = def.inputs || [];
    def.outputs = def.outputs || [];
    def.config = def.config || [];
    def.source = def.source || def.provider || '';
    return register(nodeTypes, def);
  }

  function nodeType(id) { return byId(nodeTypes, id); }

  function newId(prefix) {
    return (prefix || 'n') + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 7);
  }

  function makeNode(type, x, y, config) {
    var def = nodeType(type);
    var values = {};
    def.config.forEach(function (f) { values[f.key] = f.default || ''; });
    Object.keys(config || {}).forEach(function (k) { values[k] = config[k]; });
    return { id: newId('n'), type: type, x: x || 0, y: y || 0, config: values };
  }

  function makeEdge(from, fromPort, to, toPort) {
    return { id: newId('e'), from: { node: from, port: fromPort }, to: { node: to, port: toPort } };
  }

  /** `spec`: { name, nodes: [[type, x, y, config]], edges: [[fromIndex, port, toIndex, port]] } */
  function create(spec) {
    var w = { id: newId('w'), name: (spec && spec.name) || 'Nouvelle automatisation', enabled: !!(spec && spec.nodes && spec.nodes.length), nodes: [], edges: [] };
    ((spec && spec.nodes) || []).forEach(function (n) { w.nodes.push(makeNode(n[0], n[1], n[2], n[3])); });
    ((spec && spec.edges) || []).forEach(function (e) { w.edges.push(makeEdge(w.nodes[e[0]].id, e[1], w.nodes[e[2]].id, e[3])); });
    return w;
  }

  /** A copy with its own ids (nodes and the edges between them). Also used to paste a selection. */
  function cloneNodes(nodes, edges, dx, dy) {
    var ids = {};
    var out = nodes.map(function (n) {
      var c = JSON.parse(JSON.stringify(n));
      c.id = ids[n.id] = newId('n');
      c.x += dx || 0;
      c.y += dy || 0;
      return c;
    });
    var links = edges.filter(function (e) { return ids[e.from.node] && ids[e.to.node]; }).map(function (e) {
      return makeEdge(ids[e.from.node], e.from.port, ids[e.to.node], e.to.port);
    });
    return { nodes: out, edges: links };
  }

  function port(node, dir, name) {
    var def = node && nodeType(node.type);
    return def ? def[dir].filter(function (p) { return p.name === name; })[0] || null : null;
  }

  function findNode(w, id) { return byId(w.nodes, id); }

  /** True when `to` depends on `from` (directly or not). */
  function reaches(w, from, to) {
    var seen = {};
    var stack = [from];
    while (stack.length) {
      var id = stack.pop();
      if (id === to) return true;
      if (seen[id]) continue;
      seen[id] = true;
      w.edges.forEach(function (e) { if (e.from.node === id) stack.push(e.to.node); });
    }
    return false;
  }

  /** '' when the output { node, port } may feed the input { node, port }, else why not. */
  function wireError(w, from, to) {
    var out = port(findNode(w, from.node), 'outputs', from.port);
    var inp = port(findNode(w, to.node), 'inputs', to.port);
    if (!out || !inp) return 'Port inconnu.';
    if (out.type !== inp.type && (ALSO_ACCEPTED[inp.type] || []).indexOf(out.type) < 0) {
      return 'Une sortie ' + DATA_TYPES[out.type].label + ' ne peut pas alimenter une entrée ' + DATA_TYPES[inp.type].label + '.';
    }
    if (reaches(w, to.node, from.node)) return 'Ce lien créerait une boucle.';
    return '';
  }

  /** Adds the wire and returns ''. An input takes one wire: a new one replaces it. */
  function connect(w, from, to) {
    var why = wireError(w, from, to);
    if (why) return why;
    w.edges = w.edges.filter(function (e) { return !(e.to.node === to.node && e.to.port === to.port); });
    w.edges.push(makeEdge(from.node, from.port, to.node, to.port));
    return '';
  }

  function removeNodes(w, ids) {
    w.nodes = w.nodes.filter(function (n) { return ids.indexOf(n.id) < 0; });
    w.edges = w.edges.filter(function (e) { return ids.indexOf(e.from.node) < 0 && ids.indexOf(e.to.node) < 0; });
  }

  /** Node ids, dependencies first. */
  function order(w) {
    var done = {};
    var out = [];
    function visit(id) {
      if (done[id]) return;
      done[id] = true;
      w.edges.forEach(function (e) { if (e.to.node === id) visit(e.from.node); });
      out.push(id);
    }
    w.nodes.forEach(function (n) { visit(n.id); });
    return out;
  }

  /** Providers the workflow uses that are not connected yet. */
  function missing(state, w) {
    var out = [];
    w.nodes.forEach(function (n) {
      var id = nodeType(n.type).provider;
      if (id && !state.connections[id] && out.indexOf(id) < 0) out.push(id);
    });
    return out;
  }

  /** What stops the workflow from being ready, as [{ node, text }]. */
  function issues(w) {
    var list = [];
    w.nodes.forEach(function (n) {
      if (!nodeType(n.type).live) list.push({ node: n.id, text: 'Bientôt disponible : ' + nodeType(n.type).name });
    });
    if (!w.nodes.some(function (n) { return nodeType(n.type).category === 'Déclencheurs'; })) {
      list.push({ node: '', text: 'Aucun déclencheur' });
    }
    w.nodes.forEach(function (n) {
      nodeType(n.type).inputs.forEach(function (p) {
        var wired = w.edges.some(function (e) { return e.to.node === n.id && e.to.port === p.name; });
        if (p.required && !wired) list.push({ node: n.id, text: 'Entrée « ' + p.label + ' » non branchée' });
      });
    });
    return list;
  }

  /** Why an automation cannot be switched on yet ('' when it can): a trigger and an action are both needed. */
  function blocker(w) {
    var cats = w.nodes.map(function (n) { return nodeType(n.type).category; });
    if (cats.indexOf('Déclencheurs') < 0) return 'Ajoutez un déclencheur pour pouvoir l’activer';
    if (!cats.some(function (c) { return c === 'Actions' || c === 'Envois'; })) return 'Ajoutez une action pour pouvoir l’activer';
    return '';
  }

  /**
   * Walks the workflow for an incoming event { provider, text }. Returns { steps: { nodeId: { status, value } } }
   * where status is 'done' or 'idle' (never reached: another trigger, or a branch the filter did not take).
   */
  function simulate(w, event) {
    var steps = {};
    var values = {};
    order(w).forEach(function (id) {
      var node = findNode(w, id);
      var def = nodeType(node.type);
      var inputs = {};
      w.edges.forEach(function (e) {
        if (e.to.node !== id) return;
        var v = values[e.from.node + '/' + e.from.port];
        if (v !== undefined) inputs[e.to.port] = v;
      });
      var ready = def.category === 'Déclencheurs' ? def.source === event.provider
        : def.inputs.every(function (p) { return !p.required || inputs[p.name] !== undefined; });
      if (!ready) { steps[id] = { status: 'idle', value: '' }; return; }
      var out = def.run(inputs, node.config, event);
      var first = '';
      Object.keys(out).forEach(function (k) {
        values[id + '/' + k] = out[k];
        if (!first) first = String(out[k]);
      });
      steps[id] = { status: 'done', value: first || String(inputs[Object.keys(inputs)[0]] || '') };
    });
    return { steps: steps };
  }

  /** Only the declared, non-secret fields are kept: a token never goes to the browser's storage. */
  function publicValues(providerId, values) {
    var p = byId(providers, providerId);
    var out = {};
    (p ? p.fields : []).forEach(function (f) {
      var v = String((values && values[f.key]) || '').trim();
      if (!f.secret && v) out[f.key] = v;
    });
    return out;
  }

  /** A rule saved by the first version (trigger + steps) becomes a chain of nodes, so nothing is lost. */
  function fromRule(a) {
    var source = a.trigger.provider;
    var w = { id: String(a.id), name: String(a.name || 'Sans nom'), enabled: a.enabled !== false, nodes: [], edges: [] };
    if (!nodeType(source + '.in')) return w;
    var last = makeNode(source + '.in', 36, 72);
    var out = 'message';
    w.nodes.push(last);
    function chain(node, inPort, outPort) {
      node.x = 36 + w.nodes.length * 270;
      node.y = 72;
      w.nodes.push(node);
      w.edges.push(makeEdge(last.id, out, node.id, inPort));
      if (outPort) { last = node; out = outPort; }
    }
    if (a.trigger.contains) chain(makeNode('filter', 0, 0, { contains: a.trigger.contains }), 'message', 'yes');
    (a.actions || []).forEach(function (s) {
      var type = s.type === 'send' ? s.provider + '.send' : s.type;
      var def = nodeType(type);
      if (!def) return;
      chain(makeNode(type, 0, 0, s.value && def.config.length ? { text: s.value } : {}), def.inputs[0].name,
        s.type === 'assistant.ask' ? def.outputs[0].name : '');
    });
    return w;
  }

  function normalize(raw) {
    var state = { connections: {}, workflows: [] };
    if (!raw || typeof raw !== 'object') return state;
    Object.keys(raw.connections || {}).forEach(function (id) {
      var values = publicValues(id, raw.connections[id]);
      if (Object.keys(values).length) state.connections[id] = values;
    });
    (raw.automations || []).forEach(function (a) {
      if (a && a.id && a.trigger) state.workflows.push(fromRule(a));
    });
    (raw.workflows || []).forEach(function (w) {
      if (!w || !w.id) return;
      var nodes = (w.nodes || []).filter(function (n) { return n && n.id && nodeType(n.type); }).map(function (n) {
        return { id: String(n.id), type: n.type, x: Number(n.x) || 0, y: Number(n.y) || 0, config: n.config || {} };
      });
      var clean = { id: String(w.id), name: String(w.name || 'Sans nom'), enabled: w.enabled !== false, nodes: nodes, edges: [] };
      (w.edges || []).forEach(function (e) { if (e && e.from && e.to) connect(clean, e.from, e.to); });
      state.workflows.push(clean);
    });
    return state;
  }

  function load(storage) {
    try { return normalize(JSON.parse(storage.getItem(STORAGE_NAME))); } catch (e) { return normalize(null); }
  }

  /** False when the browser refused the write (storage blocked or full). */
  function save(storage, state) {
    try { storage.setItem(STORAGE_NAME, JSON.stringify(normalize(state))); return true; } catch (e) { return false; }
  }

  global.AutomationsModel = {
    STORAGE_NAME: STORAGE_NAME,
    DATA_TYPES: DATA_TYPES,
    providers: providers,
    nodeTypes: nodeTypes,
    registerProvider: registerProvider,
    registerNode: registerNode,
    provider: function (id) { return byId(providers, id); },
    nodeType: nodeType,
    findNode: findNode,
    makeNode: makeNode,
    create: create,
    cloneNodes: cloneNodes,
    wireError: wireError,
    connect: connect,
    removeNodes: removeNodes,
    order: order,
    missing: missing,
    issues: issues,
    blocker: blocker,
    simulate: simulate,
    publicValues: publicValues,
    normalize: normalize,
    load: load,
    save: save,
  };
})(typeof window !== 'undefined' ? window : globalThis);
