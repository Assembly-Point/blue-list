/*
 * Role: the Automatisations page (concept, browser only). Rows of automations edited in place, the channels
 * they use, and a test line showing what a message would start. The open item and channel are in the URL.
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

  function select(options, value, label, onChange) {
    var s = el('select', 'tp-input au-input');
    s.setAttribute('aria-label', label);
    options.forEach(function (o) {
      var opt = el('option', '', o.name || o.label);
      opt.value = o.id;
      s.appendChild(opt);
    });
    s.value = value;
    s.addEventListener('change', function () { onChange(s.value); });
    return s;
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
    var test = { provider: 'telegram', event: 'message', text: '' };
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
      change();
      failed = !M.save(storage, state);
      url();
      draw();
    }

    function add(template) {
      var a = M.create(template);
      openId = a.id;
      commit(function () { state.automations.unshift(a); });
    }

    function remove(a) {
      if (openId === a.id) openId = '';
      commit(function () { state.automations.splice(state.automations.indexOf(a), 1); });
    }

    function duplicate(a) {
      var c = M.create(a);
      c.name = a.name + ' (copie)';
      c.enabled = a.enabled;
      commit(function () { state.automations.splice(state.automations.indexOf(a) + 1, 0, c); });
    }

    function toggle(id) {
      openId = openId === id ? '' : id;
      url();
      draw();
    }

    function connect(id) {
      openProvider = id;
      url();
      draw();
      var n = root.querySelector('.au-connect');
      if (n) n.scrollIntoView({ block: 'nearest' });
    }

    function editor(a) {
      var box = el('div', 'au-editor');
      var p = M.provider(a.trigger.provider) || M.providers[0];
      box.appendChild(field('Nom', input(a.name, '', 'Nom', function (v) {
        commit(function () { a.name = v.trim() || a.name; });
      })));

      var when = el('div', 'au-line');
      when.appendChild(field('Quand', select(M.providers, p.id, 'Source', function (v) {
        commit(function () { a.trigger.provider = v; a.trigger.event = M.provider(v).events[0].id; });
      })));
      when.appendChild(field('Événement', select(p.events, a.trigger.event, 'Événement', function (v) {
        commit(function () { a.trigger.event = v; });
      })));
      when.appendChild(field('Contient', input(a.trigger.contains, 'Tout', 'Contient', function (v) {
        commit(function () { a.trigger.contains = v; });
      })));
      box.appendChild(when);

      a.actions.forEach(function (s, i) {
        var def = M.action(s.type);
        var line = el('div', 'au-line au-step');
        line.appendChild(field(i ? 'Puis' : 'Faire', select(M.actions, s.type, 'Action', function (v) {
          commit(function () {
            s.type = v;
            if (M.action(v).needsProvider && !s.provider) s.provider = a.trigger.provider;
          });
        })));
        var senders = M.providers.filter(function (x) { return x.canSend; });
        line.appendChild(def.needsProvider
          ? field('Vers', select(senders, s.provider, 'Destination', function (v) { commit(function () { s.provider = v; }); }))
          : el('span', 'au-field'));
        line.appendChild(field('Contenu', input(s.value, def.placeholder, 'Contenu', function (v) {
          commit(function () { s.value = v; });
        })));
        var del = button('au-icon-btn', 'x', '', function () { commit(function () { a.actions.splice(i, 1); }); });
        del.title = 'Retirer l’étape';
        del.setAttribute('aria-label', del.title);
        line.appendChild(del);
        box.appendChild(line);
      });

      var foot = el('div', 'au-foot');
      foot.appendChild(button('tp-btn tp-btn--ghost', 'plus', 'Étape', function () {
        commit(function () { a.actions.push({ type: 'send', provider: a.trigger.provider, value: '{{message}}' }); });
      }));
      foot.appendChild(button('tp-btn tp-btn--ghost au-danger', 'trash', 'Supprimer', function () { remove(a); }));
      box.appendChild(foot);
      return box;
    }

    function row(a) {
      var item = el('li', 'au-item' + (a.enabled ? '' : ' is-off') + (openId === a.id ? ' is-open' : ''));
      var head = el('div', 'au-row');
      var sw = el('input', 'au-switch');
      sw.type = 'checkbox';
      sw.checked = a.enabled;
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-label', 'Activer ' + a.name);
      sw.addEventListener('change', function () { commit(function () { a.enabled = sw.checked; }); });
      head.appendChild(sw);

      var name = button('au-name', '', a.name, function () { toggle(a.id); });
      name.setAttribute('aria-expanded', String(openId === a.id));
      head.appendChild(name);

      var p = M.provider(a.trigger.provider);
      var flow = el('span', 'au-flow');
      if (p) { flow.appendChild(icon(p.icon)); flow.appendChild(el('span', '', p.name)); }
      flow.appendChild(icon('arrow-right'));
      M.plan(a).forEach(function (s) {
        var i = icon(s.icon);
        i.title = s.label;
        flow.appendChild(i);
      });
      head.appendChild(flow);

      var need = M.missing(state, a)[0];
      head.appendChild(need
        ? button('au-need', 'plug', 'Connecter ' + M.provider(need).name, function () { connect(need); })
        : el('span', 'au-ready', a.enabled ? 'Prête' : 'En pause'));
      item.appendChild(head);
      if (openId === a.id) item.appendChild(editor(a));

      if (global.ContextMenu) {
        global.ContextMenu.bind(head, function () {
          return [
            { id: 'edit', label: 'Modifier', icon: 'pencil', action: function () { toggle(a.id); } },
            { id: 'toggle', label: a.enabled ? 'Mettre en pause' : 'Activer', icon: a.enabled ? 'player-pause' : 'player-play',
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

    function tester() {
      var sec = el('section', 'au-section');
      sec.appendChild(el('h2', '', 'Essai'));
      var line = el('form', 'au-test');
      var p = M.provider(test.provider);
      line.appendChild(select(M.providers, p.id, 'Source', function (v) {
        test.provider = v;
        test.event = M.provider(v).events[0].id;
        draw();
      }));
      line.appendChild(select(p.events, test.event, 'Événement', function (v) { test.event = v; draw(); }));
      var text = input(test.text, 'Message', 'Message');
      text.addEventListener('input', function () { test.text = text.value; });
      line.appendChild(text);
      var go = el('button', 'tp-btn tp-btn--secondary', 'Simuler');
      go.type = 'submit';
      line.appendChild(go);
      var out = el('div', 'au-result');
      out.setAttribute('aria-live', 'polite');
      line.addEventListener('submit', function (e) {
        e.preventDefault();
        out.textContent = '';
        var hits = M.match(state, test);
        if (!hits.length) out.appendChild(el('p', 'au-muted', 'Aucune automatisation ne réagit.'));
        hits.forEach(function (a) {
          out.appendChild(el('strong', '', a.name));
          var ol = el('ol');
          M.plan(a, test).forEach(function (s) {
            var li = el('li');
            li.appendChild(icon(s.icon));
            li.appendChild(el('span', '', s.label + (s.value ? ' : ' + s.value : '')));
            ol.appendChild(li);
          });
          out.appendChild(ol);
        });
      });
      sec.appendChild(line);
      sec.appendChild(out);
      return sec;
    }

    function draw() {
      root.textContent = '';
      var head = el('header', 'au-head');
      head.appendChild(el('h1', '', 'Automatisations'));
      head.appendChild(el('span', 'au-badge', 'Concept : rien ne s’exécute encore'.replace(' :', ' :')));
      head.appendChild(button('tp-btn tp-btn--primary au-add', 'plus', 'Automatisation', function () { add(); }));
      root.appendChild(head);
      if (failed) root.appendChild(el('p', 'au-error', 'Ce navigateur refuse l’enregistrement : les changements seront perdus.'.replace(' :', ' :')));

      if (state.automations.length) {
        var list = el('ul', 'au-list');
        state.automations.forEach(function (a) { list.appendChild(row(a)); });
        root.appendChild(list);
      } else {
        var empty = el('div', 'au-templates');
        M.TEMPLATES.forEach(function (t) {
          empty.appendChild(button('au-template', M.provider(t.trigger.provider).icon, t.name, function () { add(t); }));
        });
        root.appendChild(empty);
      }
      root.appendChild(channels());
      root.appendChild(tester());
    }

    // The page lives as long as its document, so the listener is never removed.
    global.document.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z' || !undo.length) return;
      if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox') return;
      e.preventDefault();
      state = M.normalize(JSON.parse(undo.pop()));
      failed = !M.save(storage, state);
      draw();
    });

    root.className = 'au-page';
    draw();
  }

  global.AutomationsUI = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
