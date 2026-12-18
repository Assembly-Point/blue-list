/* Role: lays out window.DESIGN_LANGUAGE in the language of ?lang= (French by default). */
(function () {
  'use strict';

  var D = window.DESIGN_LANGUAGE;
  var main = document.getElementById('main');
  var nav = document.getElementById('toc');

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
  function add(parent) {
    for (var i = 1; i < arguments.length; i++) parent.appendChild(arguments[i]);
    return parent;
  }

  function render(lang) {
    var at = lang === 'en' ? 1 : 0;
    function t(pair) { return pair[at]; }
    function section(id, data) {
      var s = add(el('section'), el('h2', null, t(data.title)));
      s.id = id;
      if (data.note) s.appendChild(el('p', 'note', t(data.note)));
      var a = el('a', null, t(data.title));
      a.href = '#' + id;
      nav.appendChild(a);
      main.appendChild(s);
      return s;
    }
    function card(title, body) { return add(el('div', 'card'), el('h3', null, title), el('p', null, body)); }

    document.documentElement.lang = lang;
    document.title = t(D.title) + ' · Blue List';
    main.textContent = '';
    nav.textContent = '';
    add(main, el('h1', null, t(D.title)), el('p', 'note', t(D.lede)));

    var grid = el('div', 'grid');
    D.philosophy.cards.forEach(function (c) { grid.appendChild(card(c[at], c[2 + at])); });
    add(section('philosophy', D.philosophy), grid);

    var icons = section('icons', D.icons);
    D.icons.groups.forEach(function (g) {
      var list = el('ul', 'icons');
      g[2].forEach(function (row) { add(list, add(el('li'), icon(row[0]), el('span', null, row[1 + at]), el('code', null, row[0]))); });
      add(icons, el('h3', null, g[at]), list);
    });

    var reused = el('ul', 'rows');
    D.elements.items.forEach(function (x) { add(reused, add(el('li'), el('span', null, x[at]), el('code', null, x[2]))); });
    add(section('elements', D.elements), reused);

    var swatches = el('div', 'grid swatches');
    D.colors.swatches.forEach(function (x) {
      var chip = el('div', 'chip');
      chip.style.background = 'var(' + x[0] + ')';
      add(swatches, add(el('div', 'card'), chip, el('h3', null, x[1 + at]), el('code', null, x[0])));
    });
    add(section('colors', D.colors), swatches);

    var rules = section('rules', D.rules);
    var table = el('div', 'pairs');
    add(table, add(el('div', 'pair head'), add(el('h3', 'do'), icon('circle-check'), el('span', null, t(D.rules.do))), add(el('h3', 'dont'), icon('ban'), el('span', null, t(D.rules.dont)))));
    D.rules.pairs.forEach(function (p) {
      add(table, add(el('div', 'pair'), add(el('p', 'do'), icon('check'), el('span', null, p[at])), add(el('p', 'dont'), icon('x'), el('span', null, p[2 + at]))));
    });
    rules.appendChild(table);

    var inspiration = el('div', 'grid');
    D.inspiration.items.forEach(function (x) { inspiration.appendChild(card(x[0], x[1 + at])); });
    add(section('inspiration', D.inspiration), inspiration);

    var lessons = el('ul', 'rows');
    D.lessons.items.forEach(function (x) { lessons.appendChild(el('li', null, x[at])); });
    add(section('lessons', D.lessons), lessons);

    document.querySelectorAll('[data-set-lang]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.setLang === lang));
    });
    var target = location.hash && document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
  }

  document.querySelectorAll('[data-set-lang]').forEach(function (b) {
    b.addEventListener('click', function () {
      var url = new URL(location.href);
      url.searchParams.set('lang', b.dataset.setLang);
      history.replaceState(null, '', url);
      render(b.dataset.setLang);
    });
  });
  render(new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'fr');
})();
