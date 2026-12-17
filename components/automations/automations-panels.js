/*
 * Role: the editor's side panel (settings of the selected block) and bottom drawer (what the last runs did, with a
 * timeline). Also the shared look of a block and the date and duration wording. Exposes window.AutomationsPanels.
 */
(function (global) {
  'use strict';

  var M = global.AutomationsModel;

  var STATUS = {
    ok: ['circle-check', 'Fait'], error: ['alert-triangle', 'Échec'], waiting: ['player-pause', 'En attente'],
    skipped: ['dots', 'Ignoré'],
  };

  function tone(def) {
    if (def.id === 'assistant.ask') return 'ai';
    return { 'Déclencheurs': 'when', 'Logique': 'if', 'Actions': 'do', 'Envois': 'send' }[def.category];
  }

  function duration(ms) {
    if (ms < 1000) return ms + ' ms';
    if (ms < 60000) return String(Math.round(ms / 100) / 10).replace('.', ',') + ' s';
    return Math.round(ms / 60000) + ' min';
  }

  function when(at) {
    var date = new Date(at);
    var time = date.toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' });
    if (date.toDateString() === new Date().toDateString()) return 'Aujourd’hui, ' + time;
    return date.toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' }) + ', ' + time;
  }

  function tile(ctx, def) {
    var t = ctx.el('span', 'au-tile au-tone-' + tone(def));
    t.appendChild(ctx.icon(def.icon));
    return t;
  }

  function choice(ctx, f, value, onChange) {
    var s = ctx.el('select', 'tp-input au-input');
    s.setAttribute('aria-label', f.label);
    f.options.forEach(function (o) {
      var option = ctx.el('option', '', o || f.placeholder);
      option.value = o;
      s.appendChild(option);
    });
    s.value = value || '';
    s.addEventListener('change', function () { onChange(s.value); });
    return s;
  }

  /** `node` may be null: nothing selected. */
  function inspector(ctx, node, run) {
    var panel = ctx.el('aside', 'au-insp');
    if (!node) {
      panel.classList.add('is-empty');
      panel.appendChild(ctx.el('p', 'au-muted', 'Choisir un bloc'));
      return panel;
    }
    var def = M.nodeType(node.type);
    var head = ctx.el('div', 'au-insp-head');
    head.appendChild(tile(ctx, def));
    head.appendChild(ctx.el('strong', '', def.name));
    panel.appendChild(head);

    def.config.forEach(function (f) {
      function save(v) { ctx.commit(function () { node.config[f.key] = v; }); }
      var control = f.options ? choice(ctx, f, node.config[f.key], save) : ctx.input(node.config[f.key], f.placeholder, f.label, save);
      var box = ctx.el('label', 'au-field');
      box.appendChild(ctx.el('span', 'au-label', f.label));
      box.appendChild(control);
      panel.appendChild(box);
    });

    var provider = def.provider && M.provider(def.provider);
    if (provider && !provider.soon && ctx.server) {
      var linked = !!ctx.state.connections[def.provider];
      panel.appendChild(ctx.button('au-need', linked ? 'circle-check' : 'plug', linked ? provider.name + ' connecté' : 'Connecter ' + provider.name,
        function () { ctx.connect(def.provider); }));
    }

    var hook = def.id === 'webhook.in' && ctx.hooks[ctx.workflow.id];
    if (hook) {
      var url = ctx.el('div', 'au-field');
      url.appendChild(ctx.el('span', 'au-label', 'Adresse à appeler'));
      url.appendChild(ctx.el('code', 'au-code', hook));
      url.appendChild(ctx.button('tp-btn tp-btn--secondary', 'copy', 'Copier', function () {
        global.navigator.clipboard.writeText(hook);
      }));
      panel.appendChild(url);
    }

    var step = run && run.steps[node.id];
    if (step && (step.value || step.error)) {
      var out = ctx.el('div', 'au-field');
      out.appendChild(ctx.el('span', 'au-label', step.error ? 'Dernière erreur' : 'Dernière sortie'));
      out.appendChild(ctx.el('code', 'au-code' + (step.error ? ' is-bad' : ''), step.error || step.value));
      panel.appendChild(out);
    }
    panel.appendChild(ctx.button('tp-btn tp-btn--ghost au-danger', 'trash', 'Retirer le bloc', ctx.removeSelected));
    return panel;
  }

  /** The drawer: the chosen run of this workflow, one aligned line per step. */
  function runs(ctx, list, chosen) {
    var box = ctx.el('section', 'au-runs');
    var head = ctx.el('div', 'au-runs-head');
    if (!chosen) {
      head.appendChild(ctx.el('span', 'au-muted', 'Aucune exécution'));
      box.appendChild(head);
      return box;
    }
    var pick = ctx.el('select', 'tp-input au-input au-run-pick');
    pick.setAttribute('aria-label', 'Exécution');
    list.forEach(function (r) {
      var o = ctx.el('option', '', (r.seq ? 'Exécution ' + r.seq + ' · ' : 'Simulation · ') + when(r.at));
      o.value = r.id;
      pick.appendChild(o);
    });
    pick.value = chosen.id;
    pick.addEventListener('change', function () { ctx.pickRun(pick.value); });
    head.appendChild(pick);
    var state = STATUS[chosen.status];
    var badge = ctx.el('span', 'au-state is-' + chosen.status);
    badge.appendChild(ctx.icon(state[0]));
    badge.appendChild(ctx.el('span', '', chosen.status === 'ok' ? 'Réussie' : state[1]));
    head.appendChild(badge);
    if (chosen.seq) head.appendChild(ctx.el('span', 'au-muted au-run-time', duration(chosen.ms)));
    box.appendChild(head);

    var steps = ctx.workflow.nodes.filter(function (n) { return chosen.steps[n.id]; })
      .sort(function (a, b) { return chosen.steps[a.id].at - chosen.steps[b.id].at; });
    var total = Math.max(1, steps.reduce(function (m, n) { var s = chosen.steps[n.id]; return Math.max(m, s.at + s.ms); }, 0));
    var lines = ctx.el('div', 'au-run-lines');
    steps.forEach(function (n) {
      var s = chosen.steps[n.id];
      var def = M.nodeType(n.type);
      var line = ctx.el('div', 'au-run-line');
      var mark = ctx.el('span', 'au-state is-' + s.status);
      mark.appendChild(ctx.icon(STATUS[s.status][0]));
      line.appendChild(mark);
      line.appendChild(ctx.el('span', 'au-run-name', def.name));
      var track = ctx.el('span', 'au-track');
      if (s.status !== 'skipped') {
        var bar = ctx.el('u', 'au-tone-' + tone(def));
        bar.style.left = Math.min(98, (s.at / total) * 100) + '%';
        bar.style.width = Math.max(2, (s.ms / total) * 100) + '%';
        track.appendChild(bar);
      }
      line.appendChild(track);
      line.appendChild(ctx.el('span', 'au-run-ms', chosen.seq && s.status !== 'skipped' ? duration(s.ms) : ''));
      line.appendChild(ctx.el('span', 'au-run-said', s.error || (s.tries > 1 ? s.tries + ' essais' : STATUS[s.status][1])));
      lines.appendChild(line);
    });
    box.appendChild(lines);
    return box;
  }

  global.AutomationsPanels = { STATUS: STATUS, tone: tone, tile: tile, duration: duration, when: when, inspector: inspector, runs: runs };
})(typeof window !== 'undefined' ? window : globalThis);
