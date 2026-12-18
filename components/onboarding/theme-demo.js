/*
 * Role: a sample of common interface pieces under the style picker, drawn with the shared classes and tokens so it
 * follows the chosen style and mode at once. Nothing in it saves anything.
 *
 *   ThemeDemo.create() -> Element
 */
(function (global) {
  'use strict';

  function el(tag, cls, text) {
    var n = global.document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function task(title, percent, status, kind) {
    var row = el('div', 'ob-demo-row ' + kind);
    row.append(global.ProgressRing.create(percent, kind === 'is-blocked'), el('span', 'ob-demo-title', title), el('span', 'ob-demo-pill', status));
    return row;
  }

  function create() {
    var box = el('section', 'ob-demo');
    box.setAttribute('aria-label', 'Aperçu');
    var input = el('input', 'tp-input');
    input.placeholder = 'Nouvelle tâche…';
    input.setAttribute('aria-label', 'Nouvelle tâche');
    var actions = el('div', 'ob-demo-actions');
    [['tp-btn tp-btn--primary', 'Ajouter'], ['tp-btn tp-btn--secondary', 'Annuler']].forEach(function (b) {
      var btn = el('button', b[0], b[1]);
      btn.type = 'button';
      actions.appendChild(btn);
    });
    box.append(
      el('span', 'ob-demo-label', 'Aperçu'),
      task('Préparer la rencontre', 40, 'En cours', ''),
      task('Envoyer la soumission', 100, 'Terminé', 'is-done'),
      task('Attendre le fournisseur', 20, 'Bloqué', 'is-blocked'),
      input,
      actions
    );
    return box;
  }

  global.ThemeDemo = { create: create };
})(typeof window !== 'undefined' ? window : this);
