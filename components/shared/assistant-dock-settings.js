/*
 * Role: the controls under the assistant box's text field (components/shared/assistant-dock.js): one chip
 * each for tools access, power, context size and model, each opening a small menu. Choices are saved at once
 * in AssistantDockPrefs (this browser).
 *
 *   AssistantDockSettings.attach({ bar, host, t }) -> { prefs(), close() }
 *     bar   toolbar the chips are added to
 *     host  element the menu is added to (the dock's composer, which is position: relative)
 *     t     Trello client, to read the connected model provider
 */
(function (global) {
  'use strict';

  var P = function () { return global.AssistantDockPrefs; };

  var GROUPS = [
    {
      key: 'tools', icon: 'tools', label: 'Outils',
      options: [
        { id: 'read', icon: 'eye', label: 'Lecture', hint: 'Répond seulement, ne modifie rien' },
        { id: 'write', icon: 'pencil', label: 'Écriture', hint: 'Peut créer et modifier des tâches' },
        { id: 'all', icon: 'archive', label: 'Tout', hint: 'Peut aussi archiver des tâches' }
      ]
    },
    {
      key: 'power', icon: 'bolt', label: 'Puissance',
      options: [
        { id: 'fast', icon: 'bolt', label: 'Rapide', hint: 'Réflexion courte, réponse vite' },
        { id: 'balanced', icon: 'gauge', label: 'Normal', hint: 'Réglage habituel' },
        { id: 'deep', icon: 'brain', label: 'Poussé', hint: 'Réfléchit plus longtemps, plus cher' }
      ]
    },
    {
      key: 'context', icon: 'stack-2', label: 'Contexte',
      options: [
        { id: 'none', icon: 'ban', label: 'Sans contexte', hint: 'Aucune tâche envoyée au modèle' },
        { id: 'focus', icon: 'file', label: '20 tâches', hint: 'Les 20 premières tâches' },
        { id: 'standard', icon: 'copy', label: '60 tâches', hint: 'Les 60 premières tâches' },
        { id: 'wide', icon: 'stack-2', label: '150 tâches', hint: 'Les 150 premières tâches, plus lent' }
      ]
    },
    { key: 'model', icon: 'cpu', label: 'Modèle' }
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
    var host = opts.host;
    var t = opts.t;
    var prefs = P().load();
    var menu = el('div', 'ad-cfg-menu');
    menu.hidden = true;
    menu.setAttribute('role', 'menu');
    var chips = {};
    var openGroup = null;
    var models = [{ id: 'auto', icon: 'sparkles', label: 'Auto', hint: 'Le modèle choisi dans l’assistant' }];
    var providerLoaded = false;

    function options(g) {
      return g.options || models;
    }

    /** A model already listed under a placeholder name (its raw id) takes the provider's label once it loads. */
    function addModel(id, label) {
      var hit = models.filter(function (m) { return m.id === id; })[0];
      if (!hit) models.push({ id: id, label: label });
      else if (label && hit.label !== label && hit.id !== 'auto') hit.label = label;
    }

    function valueText(g) {
      var hit = options(g).filter(function (o) { return o.id === prefs[g.key]; })[0];
      return hit ? hit.label : prefs[g.key];
    }

    function paint() {
      var defaults = P().defaults();
      GROUPS.forEach(function (g) {
        var chip = chips[g.key];
        var title = g.label + ' : ' + valueText(g);
        chip.text.textContent = valueText(g);
        chip.button.title = title;
        chip.button.setAttribute('aria-label', title);
        chip.button.classList.toggle('is-custom', prefs[g.key] !== defaults[g.key]);
      });
    }

    function close() {
      if (openGroup) chips[openGroup.key].button.setAttribute('aria-expanded', 'false');
      openGroup = null;
      menu.hidden = true;
    }

    function set(key, value) {
      prefs[key] = value;
      prefs = P().save(prefs);
      paint();
    }

    function fill(g) {
      menu.textContent = '';
      menu.setAttribute('aria-label', g.label);
      menu.appendChild(el('div', 'ad-cfg-title', g.label));
      options(g).forEach(function (o) {
        var on = prefs[g.key] === o.id;
        var b = el('button', 'ad-cfg-opt' + (on ? ' is-on' : ''));
        b.type = 'button';
        b.setAttribute('role', 'menuitemradio');
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        var lead = icon(o.icon || g.icon);
        lead.classList.add('ad-cfg-lead');
        b.appendChild(lead);
        var body = el('span', 'ad-cfg-body');
        body.appendChild(el('span', null, o.label));
        if (o.hint) body.appendChild(el('span', 'ad-cfg-hint', o.hint));
        b.appendChild(body);
        var check = icon('check');
        check.classList.add('ad-cfg-check');
        b.appendChild(check);
        b.addEventListener('click', function () {
          set(g.key, o.id);
          close();
          chips[g.key].button.focus();
        });
        menu.appendChild(b);
      });
    }

    /** Above the chip that opened it, pushed back inside the box near the right edge. */
    function place(button) {
      var left = button.getBoundingClientRect().left - host.getBoundingClientRect().left;
      menu.style.left = Math.max(0, Math.min(left, host.clientWidth - menu.offsetWidth)) + 'px';
    }

    function show(g) {
      close();
      openGroup = g;
      chips[g.key].button.setAttribute('aria-expanded', 'true');
      fill(g);
      menu.hidden = false;
      place(chips[g.key].button);
      if (g.key === 'model') loadModels();
    }

    /** The model list depends on the connected provider; it is read once, the first time the menu opens. */
    function loadModels() {
      if (providerLoaded) return;
      providerLoaded = true;
      var PA = global.PriorityAgent;
      if (!PA || typeof PA.getProvider !== 'function') return;
      PA.getProvider(t).then(function (provider) {
        P().modelChoices(provider).forEach(function (m) { addModel(m.id, m.label); });
        paint();
        if (openGroup && openGroup.key === 'model') {
          fill(openGroup);
          place(chips.model.button);
        }
      }, function () { providerLoaded = false; });
    }

    addModel(prefs.model, P().modelLabel ? P().modelLabel(prefs.model) : prefs.model);

    GROUPS.forEach(function (g) {
      var button = el('button', 'ad-dock-chip');
      button.type = 'button';
      button.setAttribute('aria-haspopup', 'menu');
      button.setAttribute('aria-expanded', 'false');
      var text = el('span', 'ad-dock-chip-text');
      button.appendChild(icon(g.icon));
      button.appendChild(text);
      button.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (openGroup === g) close();
        else show(g);
      });
      chips[g.key] = { button: button, text: text };
      opts.bar.appendChild(button);
    });
    host.appendChild(menu);

    document.addEventListener('pointerdown', function (e) {
      if (!openGroup || menu.contains(e.target) || chips[openGroup.key].button.contains(e.target)) return;
      close();
    });
    host.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !openGroup) return;
      e.stopPropagation();
      var button = chips[openGroup.key].button;
      close();
      button.focus();
    });
    paint();
    return { prefs: function () { return prefs; }, close: close };
  }

  global.AssistantDockSettings = { attach: attach };
})(typeof window !== 'undefined' ? window : this);
