/*
 * Role: the Connecteurs settings of the Automatisations page. One row per channel (name, how many automations use
 * it, its statut); a row opens its settings right under it. Exposes window.AutomationsConnectors.
 */
(function (global) {
  'use strict';

  /** `ui`: { el, icon, button, input, model, state, openId, server, toggle(id), save(id, values), remove(id) } */
  function render(ui) {
    var el = ui.el;

    function usedBy(id) {
      var n = ui.state.workflows.filter(function (w) {
        return w.nodes.some(function (node) { return ui.model.nodeType(node.type).provider === id; });
      }).length;
      return n ? n + (n > 1 ? ' automatisations' : ' automatisation') : '';
    }

    function form(p) {
      var box = el('form', 'au-connect');
      var values = ui.state.connections[p.id];
      var inputs = {};
      p.fields.forEach(function (f) {
        var i = ui.input((values || {})[f.key], f.secret && values ? 'Enregistré' : f.placeholder, f.label);
        if (f.secret) { i.type = 'password'; i.autocomplete = 'off'; }
        inputs[f.key] = i;
        var field = el('label', 'au-field');
        field.appendChild(el('span', 'au-label', f.label));
        field.appendChild(i);
        box.appendChild(field);
      });
      var foot = el('div', 'au-foot');
      var ok = el('button', 'tp-btn tp-btn--primary', 'Enregistrer');
      ok.type = 'submit';
      foot.appendChild(ok);
      if (values) foot.appendChild(ui.button('tp-btn tp-btn--ghost au-danger', 'trash', 'Retirer', function () { ui.remove(p.id); }));
      box.appendChild(foot);
      box.addEventListener('submit', function (e) {
        e.preventDefault();
        var next = {};
        Object.keys(inputs).forEach(function (k) { next[k] = inputs[k].value; });
        ok.disabled = true;
        ui.save(p.id, next);
      });
      return box;
    }

    function row(p) {
      var values = ui.state.connections[p.id];
      var can = !p.soon && ui.server;
      var open = can && ui.openId === p.id;
      var item = el('li', 'au-conn' + (open ? ' is-open' : '') + (can ? '' : ' is-off'));
      var head = ui.button('au-conn-row', '', '', function () { ui.toggle(open ? '' : p.id); });
      head.disabled = !can;
      if (can) head.setAttribute('aria-expanded', String(open));
      head.appendChild(ui.icon(p.icon));
      head.appendChild(el('span', 'au-conn-name', p.name));
      head.appendChild(el('span', 'au-conn-used', usedBy(p.id)));
      head.appendChild(el('span', 'au-conn-state' + (values ? ' is-ok' : can ? ' is-empty' : ''),
        p.soon ? 'Bientôt' : !ui.server ? 'Dans bluelist.io' : values ? 'Connecté' : 'Cliquer pour ajouter…'));
      head.appendChild(can ? ui.icon(open ? 'chevron-down' : 'chevron-right') : el('span'));
      item.appendChild(head);
      if (open) item.appendChild(form(p));
      if (can && global.ContextMenu) {
        global.ContextMenu.bind(item, function () {
          var items = [{ id: 'edit', label: 'Configurer', icon: 'pencil', action: function () { ui.toggle(p.id); } }];
          if (values) items.push({ id: 'delete', label: 'Retirer', icon: 'trash', danger: true, action: function () { ui.remove(p.id); } });
          return items;
        });
      }
      return item;
    }

    var list = el('ul', 'au-list au-conns');
    ui.model.providers.forEach(function (p) { list.appendChild(row(p)); });
    return list;
  }

  global.AutomationsConnectors = { render: render };
})(typeof window !== 'undefined' ? window : this);
