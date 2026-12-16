/*
 * Role: the settings popover of the assistant box (components/shared/assistant-dock.js): tools access,
 * power, context size and model. Choices are saved at once in AssistantDockPrefs (this browser).
 *
 *   AssistantDockSettings.attach({ button, host, t }) -> { prefs() }
 *     button  the gear button that opens the popover
 *     host    element the popover is added to (the dock's composer, which is position: relative)
 *     t       Trello client, to read the connected model provider
 */
(function (global) {
  'use strict';

  var P = function () { return global.AssistantDockPrefs; };

  var GROUPS = [
    {
      key: 'tools', icon: 'tools', label: 'Outils',
      options: [
        { id: 'read', label: 'Lecture', hint: 'Répond seulement, ne modifie rien' },
        { id: 'write', label: 'Écriture', hint: 'Peut créer et modifier des tâches' },
        { id: 'all', label: 'Tout', hint: 'Peut aussi archiver des tâches' }
      ]
    },
    {
      key: 'power', icon: 'bolt', label: 'Puissance',
      options: [
        { id: 'fast', label: 'Rapide', hint: 'Réflexion courte, réponse vite' },
        { id: 'balanced', label: 'Normal', hint: 'Réglage habituel' },
        { id: 'deep', label: 'Poussé', hint: 'Réfléchit plus longtemps, plus cher' }
      ]
    },
    {
      key: 'context', icon: 'stack-2', label: 'Contexte',
      options: [
        { id: 'none', label: 'Aucun', hint: 'Aucune tâche envoyée au modèle' },
        { id: 'focus', label: '20', hint: 'Les 20 premières tâches' },
        { id: 'standard', label: '60', hint: 'Les 60 premières tâches' },
        { id: 'wide', label: '150', hint: 'Les 150 premières tâches, plus lent' }
      ]
    }
  ];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function icon(name) {
    var i = el('i', 'ti ti-' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  function attach(opts) {
    var button = opts.button;
    var host = opts.host;
    var t = opts.t;
    var prefs = P().load();
    var pop = el('div', 'ad-cfg-pop');
    pop.hidden = true;
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Réglages de l’assistant');
    var segs = {};
    var select = null;
    var providerLoaded = false;

    function summary() {
      var tools = GROUPS[0].options.filter(function (o) { return o.id === prefs.tools; })[0];
      var power = GROUPS[1].options.filter(function (o) { return o.id === prefs.power; })[0];
      return 'Réglages : ' + tools.label.toLowerCase() + ', ' + power.label.toLowerCase() +
        ', contexte ' + (prefs.context === 'none' ? 'aucun' : P().CONTEXT_CARDS[prefs.context] + ' tâches') +
        ', modèle ' + (prefs.model === 'auto' ? 'auto' : prefs.model);
    }

    function paint() {
      GROUPS.forEach(function (g) {
        Object.keys(segs[g.key]).forEach(function (id) {
          var on = prefs[g.key] === id;
          segs[g.key][id].classList.toggle('is-on', on);
          segs[g.key][id].setAttribute('aria-checked', on ? 'true' : 'false');
        });
      });
      if (select) select.value = prefs.model;
      button.title = summary();
      button.setAttribute('aria-label', summary());
      button.classList.toggle('is-custom', JSON.stringify(prefs) !== JSON.stringify(P().defaults()));
    }

    function set(key, value) {
      prefs[key] = value;
      prefs = P().save(prefs);
      paint();
    }

    GROUPS.forEach(function (g) {
      var row = el('div', 'ad-cfg-row');
      var label = el('span', 'ad-cfg-label');
      label.appendChild(icon(g.icon));
      label.appendChild(el('span', null, g.label));
      var group = el('div', 'ad-cfg-seg');
      group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-label', g.label);
      segs[g.key] = {};
      g.options.forEach(function (o) {
        var b = el('button', 'ad-cfg-opt', o.label);
        b.type = 'button';
        b.title = o.hint;
        b.setAttribute('role', 'radio');
        b.addEventListener('click', function () { set(g.key, o.id); });
        segs[g.key][o.id] = b;
        group.appendChild(b);
      });
      row.appendChild(label);
      row.appendChild(group);
      pop.appendChild(row);
    });

    var modelRow = el('div', 'ad-cfg-row');
    var modelLabel = el('span', 'ad-cfg-label');
    modelLabel.appendChild(icon('cpu'));
    modelLabel.appendChild(el('span', null, 'Modèle'));
    select = el('select', 'ad-cfg-select');
    select.setAttribute('aria-label', 'Modèle');
    select.appendChild(new Option('Auto (réglage de l’assistant)', 'auto'));
    select.addEventListener('change', function () { set('model', select.value); });
    modelRow.appendChild(modelLabel);
    modelRow.appendChild(select);
    pop.appendChild(modelRow);
    host.appendChild(pop);

    /** The model list depends on the connected provider; it is read once, the first time the popover opens. */
    function loadModels() {
      if (providerLoaded) return;
      providerLoaded = true;
      var PA = global.PriorityAgent;
      if (!PA || typeof PA.getProvider !== 'function') return;
      PA.getProvider(t).then(function (provider) {
        P().modelChoices(provider).forEach(function (m) { select.appendChild(new Option(m.label, m.id)); });
        if (prefs.model !== 'auto' && !Array.prototype.some.call(select.options, function (o) { return o.value === prefs.model; })) {
          select.appendChild(new Option(prefs.model, prefs.model));
        }
        paint();
      }, function () { providerLoaded = false; });
    }

    function setOpen(on) {
      pop.hidden = !on;
      button.setAttribute('aria-expanded', on ? 'true' : 'false');
      button.classList.toggle('is-open', on);
      if (on) loadModels();
    }

    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(pop.hidden);
    });
    document.addEventListener('pointerdown', function (e) {
      if (pop.hidden || pop.contains(e.target) || button.contains(e.target)) return;
      setOpen(false);
    });
    pop.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        button.focus();
      }
    });
    paint();
    return { prefs: function () { return prefs; }, close: function () { setOpen(false); } };
  }

  global.AssistantDockSettings = { attach: attach };
})(typeof window !== 'undefined' ? window : this);
