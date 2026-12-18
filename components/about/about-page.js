/*
 * Role: the À propos page (Avancé). Three sections, one per ?section=: Nouveautés (the changelog from build-info.json),
 * Feuille de route (RoadmapUI: ideas to vote on and projects) and État (the deployed version). They used to be
 * standalone public pages; their old addresses now redirect here. Exposes window.AboutPage.
 */
(function (global) {
  'use strict';

  var SECTIONS = ['changelog', 'roadmap', 'status'];
  var LABELS = { changelog: 'Nouveautés', roadmap: 'Feuille de route', status: 'État' };
  var ICONS = { changelog: 'sparkles', roadmap: 'map', status: 'activity' };
  var ROADMAP_KEYS = ['tab', 'status', 'sort'];

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }

  function icon(name) { return h('i', { class: 'ti ti-' + name, 'aria-hidden': 'true' }); }

  /** Pure: the section named by ?section=, else the changelog. */
  function readSection(search) {
    var key = new URLSearchParams(search || '').get('section');
    return SECTIONS.indexOf(key) >= 0 ? key : 'changelog';
  }

  /** Pure: the address with the section set. The roadmap's own keys go when another section opens; Trello's keys stay. */
  function writeSearch(search, section) {
    var q = new URLSearchParams(search || '');
    q.set('section', section);
    if (section !== 'roadmap') ROADMAP_KEYS.forEach(function (k) { q.delete(k); });
    return '?' + q.toString();
  }

  function note(text) { return h('p', { class: 'ab-note', text: text }); }

  function changelog(box, info) {
    if (!info) { box.appendChild(note('Journal indisponible.')); return; }
    if (info.version) box.appendChild(h('p', { class: 'ab-meta', text: 'Version ' + info.version }));
    if (!info.releases || !info.releases.length) { box.appendChild(note('Aucune nouveauté enregistrée.')); return; }
    info.releases.forEach(function (r) {
      box.appendChild(h('div', { class: 'ab-release' }, [
        h('div', { class: 'ab-date', text: r.date }),
        h('ul', { class: 'ab-items' }, (r.items || []).map(function (i, n) {
          var time = r.times && r.times[n];
          return h('li', {}, time ? [h('span', { class: 'ab-time', text: time }), i] : [i]);
        })),
      ]));
    });
  }

  function mount(root) {
    // The loading skeleton the page put in place is replaced, not kept above the content.
    root.textContent = '';
    root.className = 'st-page cs-page ab-page';
    var section = readSection(global.location.search);
    var title = h('h1', { class: 'ab-title' });
    var body = h('div', { class: 'ab-body' });
    root.append(title, body);

    /** The open section is highlighted in the side panel and named in the address. */
    function mark() {
      var loc = global.location;
      global.history.replaceState(global.history.state, '', loc.pathname + writeSearch(loc.search, section) + loc.hash);
      if (global.ViewTabs && global.ViewTabs.showSection) global.ViewTabs.showSection(section);
    }

    function draw() {
      mark();
      title.textContent = '';
      title.append(icon(ICONS[section]), h('span', { text: LABELS[section] }));
      body.textContent = '';
      if (section === 'roadmap') {
        var box = h('div', { class: 'rm-root' });
        body.appendChild(box);
        if (global.RoadmapUI) global.RoadmapUI.mount(box);
        return;
      }
      var loading = note('Chargement…');
      body.appendChild(loading);
      global.SitePage.loadBuild().then(function (info) {
        if (loading.parentNode !== body) return;
        loading.remove();
        if (section === 'status') global.AboutStatus.render(body, info);
        else changelog(body, info);
      });
    }

    function show(key) {
      if (SECTIONS.indexOf(key) < 0) return;
      section = key;
      draw();
    }

    if (global.ViewTabs && global.ViewTabs.onSection) global.ViewTabs.onSection(show);
    draw();
    return { show: show };
  }

  global.AboutPage = { mount: mount, readSection: readSection, writeSearch: writeSearch };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.AboutPage;
})(typeof window !== 'undefined' ? window : globalThis);
