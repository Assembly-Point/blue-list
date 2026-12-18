/*
 * Role: the « Créer un environnement de démonstration » button of Settings, with its progress panel:
 * overall bar, one row per step (icon, spinner while running, check when done) and counts.
 * Exposes window.DemoPanel.
 */
(function (global) {
  'use strict';

  // The `id` is the step name DemoBlueberry.create reports.
  var STEPS = [
    { id: 'Listes', label: 'Listes et étiquettes', icon: 'layout-list' },
    { id: 'Lieux et personnes', label: 'Lieux et personnes', icon: 'users' },
    { id: 'Objectifs', label: 'Objectifs et projets', icon: 'hierarchy-2' },
    { id: 'Cartes', label: 'Cartes', icon: 'cards' },
    { id: 'Entités', label: 'Entités', icon: 'box' },
    { id: 'Documents', label: 'Documents', icon: 'file-text' },
  ];
  var LABEL = 'Créer un environnement de démonstration';

  /** Overall percent: finished steps plus the fraction of the current one. */
  function percent(index, n, total) {
    var part = total ? Math.max(0, n - 1) / total : 0;
    return Math.round(((index + part) / STEPS.length) * 100);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function icon(name) {
    var i = el('i', 'ti ti-' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  /** Builds the panel inside `box` and returns its updaters. */
  function panel(box) {
    box.textContent = '';
    box.hidden = false;
    box.className = 'demo-progress';

    var head = el('div', 'demo-progress-head');
    var title = el('span', 'demo-progress-title', 'Création en cours');
    var pct = el('span', 'demo-progress-pct', '0 %');
    head.append(title, pct);

    var bar = el('div', 'demo-progress-bar');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', 'Progression de la démonstration');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    var fill = el('span', 'demo-progress-fill');
    bar.append(fill);

    var list = el('ol', 'demo-progress-steps');
    var rows = STEPS.map(function (s) {
      var row = el('li', 'demo-step');
      var badge = el('span', 'demo-step-icon');
      badge.append(icon(s.icon));
      var count = el('span', 'demo-step-count');
      var state = el('span', 'demo-step-state');
      row.append(badge, el('span', 'demo-step-label', s.label), count, state);
      list.append(row);
      return { row: row, count: count, state: state };
    });
    var note = el('p', 'demo-progress-note');
    note.setAttribute('aria-live', 'polite');
    box.append(head, bar, list, note);

    var current = 0;

    function setPercent(value) {
      pct.textContent = value + ' %';
      fill.style.width = value + '%';
      bar.setAttribute('aria-valuenow', String(value));
    }

    function mark(index, state) {
      var r = rows[index];
      r.row.className = 'demo-step' + (state ? ' is-' + state : '');
      r.state.textContent = '';
      if (state === 'active') r.state.append(el('span', 'demo-spinner'));
      if (state === 'done') r.state.append(icon('circle-check'));
      if (state === 'error') r.state.append(icon('alert-circle'));
    }

    mark(0, 'active');
    setPercent(0);

    return {
      step: function (id, n, total) {
        var index = STEPS.findIndex(function (s) { return s.id === id; });
        if (index < 0) return;
        for (var i = 0; i < index; i++) mark(i, 'done');
        if (index !== current || !rows[index].row.classList.contains('is-active')) mark(index, 'active');
        current = index;
        rows[index].count.textContent = total ? n + ' / ' + total : '';
        setPercent(percent(index, n, total));
      },
      done: function (message) {
        rows.forEach(function (r, i) {
          mark(i, 'done');
          r.count.textContent = '';
        });
        setPercent(100);
        box.classList.add('is-done');
        title.textContent = 'Démonstration prête';
        note.textContent = message;
      },
      fail: function (message) {
        mark(current, 'error');
        box.classList.add('is-error');
        title.textContent = 'Création interrompue';
        note.textContent = message;
      },
    };
  }

  function init(opts) {
    var button = opts.button;
    var armed = false;

    function setButton(iconName, text, busy) {
      button.textContent = '';
      button.append(busy ? el('span', 'demo-spinner') : icon(iconName), el('span', '', text));
    }

    setButton('player-play', LABEL);
    button.addEventListener('click', function () {
      if (!armed) {
        armed = true;
        setButton('check', 'Confirmer l’ajout à ce tableau');
        return;
      }
      armed = false;
      button.disabled = true;
      setButton('', 'Création…', true);
      var ui = panel(opts.box);
      opts.onResize();
      opts.run(function (step, n, total) { ui.step(step, n, total); })
        .then(function (made) {
          ui.done(made.cards + made.entities + made.docs
            ? 'Ajouté : ' + made.cards + ' cartes, ' + made.entities + ' entités, ' + made.docs + ' documents.'
            : 'La démonstration était déjà en place.');
          setButton('player-play', LABEL);
        })
        .catch(function (err) {
          console.error('Demo environment failed', err);
          ui.fail('Cause : ' + ((err && (err.reason || err.message)) || 'erreur') + '. Cliquez de nouveau pour continuer.');
          setButton('refresh', 'Reprendre la création');
        })
        .then(function () {
          button.disabled = false;
          opts.onResize();
        });
    });
  }

  var REMOVE_LABEL = 'Retirer les données de test';

  /** First click counts what would go and what stays; the second removes it. */
  function initRemove(opts) {
    var button = opts.button;
    var found = null;

    function setButton(iconName, label, busy) {
      button.textContent = '';
      button.append(busy ? el('span', 'demo-spinner') : icon(iconName), el('span', '', label));
    }

    function say(message, kept) {
      opts.box.textContent = '';
      opts.box.hidden = false;
      var note = el('p', 'demo-progress-note', message);
      note.setAttribute('aria-live', 'polite');
      opts.box.append(note);
      if (kept && kept.length) opts.box.append(el('p', 'demo-progress-note', 'Conservés (modifiés) : ' + kept.join(', ') + '.'));
      opts.onResize();
    }

    function run() {
      button.disabled = true;
      var job = found;
      setButton('', job ? 'Retrait…' : 'Vérification…', true);
      var done = job
        ? opts.apply(job).then(function (made) {
          found = null;
          say('Retiré : ' + made.cards + ' cartes, ' + made.entities + ' entités, ' + made.docs + ' documents, '
            + made.people + ' personnes, ' + made.places + ' lieux, ' + made.lists + (made.lists > 1 ? ' listes.' : ' liste.'), made.kept);
          setButton('trash', REMOVE_LABEL);
        })
        : opts.plan().then(function (next) {
          if (!next.removed && !next.leftovers) {
            say('Aucune donnée de test à retirer.', next.kept);
            setButton('trash', REMOVE_LABEL);
            return;
          }
          found = next;
          say(next.cards.remove.length + ' cartes seront archivées ; ' + next.entities.remove.length + ' entités et ' +
            next.docs.remove.length + ' documents seront supprimés, avec les personnes et les lieux de test inutilisés.', next.kept);
          setButton('check', 'Confirmer le retrait');
        });
      done
        .catch(function (err) {
          console.error('Demo removal failed', err);
          found = null;
          say('Retrait interrompu : ' + ((err && (err.reason || err.message)) || 'erreur') + '. Cliquez de nouveau.');
          setButton('trash', REMOVE_LABEL);
        })
        .then(function () { button.disabled = false; });
    }

    setButton('trash', REMOVE_LABEL);
    button.addEventListener('click', run);
  }

  global.DemoPanel = { init: init, initRemove: initRemove, percent: percent };
})(typeof window !== 'undefined' ? window : this);
