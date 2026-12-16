/*
 * Role: /testing/gym, the components and their visual language under any theme.
 * The theme and mode live in the URL (?theme=&mode=) and are never saved: the gym does not change your settings.
 */
(function (global) {
  'use strict';
  var doc = global.document;
  var root = doc.documentElement;
  var themeSel = doc.getElementById('gymTheme');
  var modeSel = doc.getElementById('gymMode');
  var main = doc.getElementById('gymMain');

  var TOKENS = ['bg', 'surface-subtle', 'surface', 'surface-hover', 'surface-active', 'text', 'text-subtle', 'text-muted', 'border', 'border-strong', 'primary', 'success', 'success-bg', 'danger-text', 'input-bg'];

  function h(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function add(parent, nodes) {
    nodes.forEach(function (n) { parent.appendChild(n); });
    return parent;
  }

  function section(title, nodes) {
    var s = add(h('section', 'gym-section'), [h('h2', '', title)]);
    s.appendChild(add(h('div', 'gym-panel'), nodes));
    main.appendChild(s);
  }

  function icon(name) {
    var i = h('i', 'ti ti-' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  function field(tag, cls, props) {
    var n = h(tag, cls);
    Object.keys(props).forEach(function (k) { n[k] = props[k]; });
    return n;
  }

  function layers() {
    var page = h('div', 'gym-layer', 'Page (--tp-bg)');
    var rail = h('div', 'gym-layer', 'Colonne, rail, puits (--tp-surface-subtle)');
    rail.appendChild(h('div', 'gym-layer', 'Carte, panneau, barre (--tp-surface)'));
    page.appendChild(rail);
    return [page];
  }

  var swatches = TOKENS.map(function (name) {
    var box = h('div', 'gym-swatch');
    var chip = h('i');
    chip.style.background = 'var(--tp-' + name + ')';
    add(box, [chip, doc.createTextNode(name), h('span')]);
    box.dataset.token = name;
    return box;
  });

  function type() {
    var box = h('div', 'gym-rows');
    add(box, [h('h1', '', 'Titre de page'), h('h3', '', 'Titre de section'), h('p', '', 'Texte courant : décider quoi faire en premier.'), h('p', 'gym-muted', 'Texte discret'), h('p', 'gym-empty', 'Cliquer pour ajouter…')]);
    var link = h('a', 'tp-link', 'Un lien');
    link.href = '#';
    box.appendChild(link);
    return [box];
  }

  function buttons() {
    var list = [['tp-btn tp-btn--primary', 'Principal'], ['tp-btn tp-btn--secondary', 'Secondaire'], ['tp-btn tp-btn--ghost', 'Discret']]
      .map(function (b) { return field('button', b[0], { type: 'button', textContent: b[1] }); });
    list.push(field('button', 'tp-btn tp-btn--primary', { type: 'button', textContent: 'Désactivé', disabled: true }));
    return list;
  }

  function fields() {
    var sel = h('select', 'tp-select');
    ['À faire', 'En cours', 'Terminé'].forEach(function (t) { sel.appendChild(h('option', '', t)); });
    var check = h('label');
    add(check, [field('input', '', { type: 'checkbox', checked: true }), doc.createTextNode(' Afficher les terminés')]);
    return [field('input', 'tp-input', { type: 'text', placeholder: 'Titre' }), sel, check];
  }

  function rows() {
    var box = h('div', 'gym-rows');
    [['Préparer la rencontre', 40, 'En cours', 'on', ''], ['Envoyer la soumission', 100, 'Terminé', 'ok', 'is-done'],
      ['Attendre la réponse du fournisseur avec un titre très long qui passe à la ligne', 20, 'Bloqué', 'bad', 'is-blocked'], ['Nouvelle tâche', 0, 'À faire', '', '']]
      .forEach(function (r) {
        var row = h('div', 'gym-row ' + r[4]);
        var ring = global.ProgressRing.create(r[1], r[4] === 'is-blocked');
        add(row, [ring, h('span', 'gym-title', r[0]), h('span', 'gym-muted', r[1] + ' %'), h('span', 'gym-pill' + (r[3] ? ' gym-pill--' + r[3] : ''), r[2]), icon('dots')]);
        box.appendChild(row);
      });
    var bar = h('div', 'gym-bar');
    bar.appendChild(h('i'));
    return [box, bar];
  }

  function tabs() {
    var bar = h('div', 'vt-bar');
    var list = h('nav', 'vt-tabs');
    ['Tableau', 'Gantt', 'Kanban', 'Mindmap', 'Documents'].forEach(function (t, i) {
      list.appendChild(field('a', 'vt-tab' + (i === 0 ? ' is-on' : ''), { href: '#', textContent: t }));
    });
    bar.appendChild(list);
    return [bar];
  }

  function columns() {
    return ['À faire', 'En cours'].map(function (name) {
      var col = h('div', 'gym-col');
      add(col, [h('strong', '', name), h('div', 'gym-card', 'Carte'), h('div', 'gym-card', 'Une autre carte')]);
      return col;
    });
  }

  function menu() {
    var m = h('div', 'tp-context-menu');
    var list = h('div', 'tp-context-menu-list');
    [['pencil', 'Modifier'], ['copy', 'Copier'], null, ['archive', 'Archiver']].forEach(function (item) {
      if (!item) { list.appendChild(h('div', 'tp-context-menu-sep')); return; }
      var b = field('button', 'tp-context-menu-item', { type: 'button' });
      var ic = h('span', 'tp-context-menu-icon');
      ic.appendChild(icon(item[0]));
      add(b, [ic, h('span', 'tp-context-menu-item-label', item[1])]);
      list.appendChild(b);
    });
    m.appendChild(list);
    return [m];
  }

  section('Couches', layers());
  section('Couleurs', swatches);
  section('Typographie', type());
  section('Boutons', buttons());
  section('Champs', fields());
  section('Onglets', tabs());
  section('Liste', rows());
  section('Colonnes et cartes', columns());
  section('Menu contextuel', menu());

  function apply(save) {
    var theme = themeSel.value;
    var mode = modeSel.value;
    if (theme === 'classique') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    root.setAttribute('data-color-mode', mode);
    root.style.colorScheme = mode;
    root.style.backgroundColor = '';
    var css = global.getComputedStyle(root);
    swatches.forEach(function (s) { s.querySelector('span').textContent = css.getPropertyValue('--tp-' + s.dataset.token).trim(); });
    if (save) global.history.replaceState(null, '', '?theme=' + theme + '&mode=' + mode);
  }

  global.Theme.THEMES.forEach(function (t) {
    var o = h('option', '', t.label);
    o.value = t.id;
    themeSel.appendChild(o);
  });
  var q = new global.URLSearchParams(global.location.search);
  themeSel.value = q.get('theme') || global.Theme.style();
  if (!themeSel.value) themeSel.value = 'classique';
  modeSel.value = q.get('mode') === 'dark' || q.get('mode') === 'light' ? q.get('mode') : root.getAttribute('data-color-mode') || 'light';
  themeSel.addEventListener('change', function () { apply(true); });
  modeSel.addEventListener('change', function () { apply(true); });
  apply(false);
})(window);
