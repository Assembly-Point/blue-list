/*
 * Role: the public progress page (share.html?v=<id>). Reads /share/api/views/<id> and draws it like a note:
 * the overall bar with the time left pinned at the top centre, then the title, the note, and one section per
 * project with its cards and sub tasks, each with a ProgressRing. Reloads every minute while the tab is visible.
 * States: loading (lines), missing id, removed link, network error (Réessayer). Exposes window.SharePublic.
 */
(function (global) {
  'use strict';

  var REFRESH_MS = 60 * 1000;
  var M = global.ShareModel;

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') el.className = attrs[k];
      else if (k === 'text') el.textContent = attrs[k];
      else if (k === 'style') el.setAttribute('style', attrs[k]);
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  function pct(p) {
    return Math.round(p) + '\u00a0%';
  }

  function bar(progress, thick) {
    return h('div', { class: 'sh-bar' + (thick ? ' is-thick' : '') }, [h('span', { style: 'width:' + Math.round(progress * 10) / 10 + '%' })]);
  }

  function ring(progress, label) {
    var svg = global.ProgressRing.create(progress);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
    return svg;
  }

  function row(node, depth) {
    var r = M.rollup(node);
    var kids = node.children || [];
    var done = r.progress >= 100;
    var side = kids.length ? r.doneCount + '/' + r.count : r.progress > 0 && !done ? pct(r.progress) : r.estimate ? M.formatMinutes(r.estimate) : '';
    var line = h('div', { class: 'sh-row' + (depth ? ' is-sub' : '') + (done ? ' is-done' : ''), style: 'padding-inline-start:' + depth * 30 + 'px' }, [
      ring(r.progress, node.title + ', ' + pct(r.progress)),
      h('span', { class: 'sh-row-title', text: node.title }),
      h('span', { class: 'sh-row-side', text: side }),
    ]);
    var li = h('li', {}, [line]);
    if (kids.length) li.appendChild(h('ul', { class: 'sh-list', style: 'margin:0' }, kids.map(function (k) { return row(k, depth + 1); })));
    return li;
  }

  function section(node) {
    var r = M.rollup(node);
    return h('section', { class: 'sh-section' }, [
      h('div', { class: 'sh-head' }, [h('h2', { text: node.title }), h('span', { text: pct(r.progress) })]),
      bar(r.progress),
      h('ul', { class: 'sh-list' }, (node.children || []).map(function (k) { return row(k, 0); })),
    ]);
  }

  function overall(items) {
    var all = M.rollupAll(items);
    var meta;
    if (all.count && all.progress >= 100) meta = 'Tout est fait';
    else {
      var parts = [];
      if (all.estimate) parts.push(M.formatMinutes(all.remaining) + ' restantes sur ' + M.formatMinutes(all.estimate));
      parts.push(all.doneCount + ' sur ' + all.count + ' tâches');
      meta = parts.join(' · ');
    }
    var box = h('div', {
      class: 'sh-overall',
      role: 'progressbar',
      'aria-label': 'Avancement global',
      'aria-valuemin': '0',
      'aria-valuemax': '100',
      'aria-valuenow': String(Math.round(all.progress)),
      'aria-valuetext': pct(all.progress) + ', ' + meta,
    }, [h('span', { class: 'sh-percent', text: pct(all.progress) }), bar(all.progress, true), h('span', { class: 'sh-meta', text: meta })]);
    return h('header', { class: 'sh-top' }, [box]);
  }

  function draw(root, view) {
    var date = new Intl.DateTimeFormat('fr-CA', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(view.updatedAt || Date.now()));
    var items = view.items || [];
    var loose = items.filter(function (i) { return !(i.children && i.children.length); });
    var groups = items.filter(function (i) { return i.children && i.children.length; });
    var note = h('main', { class: 'sh-note' }, [
      h('p', { class: 'sh-date', text: 'Mis à jour le ' + date }),
      h('h1', { class: 'sh-title', text: view.title }),
      view.note ? h('p', { class: 'sh-text', text: view.note }) : null,
      !items.length ? h('p', { class: 'sh-date', style: 'margin-top:40px', text: 'Rien à afficher pour l’instant' }) : null,
      loose.length ? h('ul', { class: 'sh-list', style: 'margin-top:24px' }, loose.map(function (k) { return row(k, 0); })) : null,
    ].concat(groups.map(section)));
    root.textContent = '';
    root.appendChild(overall(items));
    root.appendChild(note);
    root.removeAttribute('aria-busy');
    document.title = view.title;
  }

  function message(root, text, retry) {
    root.textContent = '';
    root.removeAttribute('aria-busy');
    var actions = [];
    if (retry) {
      var b = h('button', { type: 'button', text: 'Réessayer' });
      b.addEventListener('click', retry);
      actions.push(b);
    }
    actions.push(h('a', { href: './', text: 'Découvrir Blue List' }));
    root.appendChild(h('div', { class: 'sh-message' }, [h('p', { text: text }), h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center' }, actions)]));
  }

  function loading(root) {
    root.textContent = '';
    var box = h('div', { class: 'sh-note', style: 'padding-top:24px' });
    [60, 80, 100, 100, 70].forEach(function (w) { box.appendChild(h('div', { class: 'sh-skel', style: 'width:' + w + '%' })); });
    root.appendChild(box);
  }

  function mount(root) {
    var id = new URLSearchParams(global.location.search).get('v') || '';
    if (!/^[A-Za-z0-9]{8,32}$/.test(id)) return message(root, 'Il manque l’identifiant du lien.');
    var shown = false;
    function load() {
      return fetch('./share/api/views/' + id, { cache: 'no-store' })
        .then(function (r) {
          if (r.status === 404) return { missing: true };
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (body) {
          if (body.missing) return message(root, 'Ce lien n’existe pas ou a été retiré.');
          if (!body.view || !Array.isArray(body.view.items)) throw new Error('bad view');
          draw(root, body.view);
          shown = true;
        })
        .catch(function () {
          // A failed background refresh keeps the list already on screen.
          if (!shown) message(root, 'Impossible de charger cette page pour l’instant.', function () { loading(root); load(); });
        });
    }
    loading(root);
    load();
    setInterval(function () { if (document.visibilityState === 'visible') load(); }, REFRESH_MS);
  }

  global.SharePublic = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
