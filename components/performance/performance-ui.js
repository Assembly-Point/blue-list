/*
 * Role: the Performance page (Avancé). Shows how fast this page loaded, read from the browser's own
 * timing data (Navigation Timing, Paint Timing, Resource Timing): a verdict, rated tiles, a load
 * timeline, weight by file type and a sortable file table. Nothing is fetched.
 */
(function (global) {
  'use strict';

  // [good up to, slow from], in milliseconds.
  var LIMITS = { load: [2000, 4000], ready: [1500, 3000], fcp: [1800, 3000] };
  var LEVELS = {
    good: { icon: 'circle-check', tag: 'Rapide', title: 'La page est rapide' },
    mid: { icon: 'alert-circle', tag: 'Moyen', title: 'La page est correcte' },
    slow: { icon: 'alert-triangle', tag: 'Lent', title: 'La page est lente' },
  };
  var TYPES = {
    script: { label: 'Scripts', icon: 'file-code' },
    style: { label: 'Styles', icon: 'palette' },
    image: { label: 'Images', icon: 'photo' },
    font: { label: 'Polices', icon: 'text-size' },
    data: { label: 'Données', icon: 'database' },
    other: { label: 'Autres', icon: 'file' },
  };
  var SHORT = 12;

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  function icon(name) { return h('i', { class: 'ti ti-' + name, 'aria-hidden': 'true' }); }

  /** Milliseconds as "420 ms" or "1,8 s". */
  function ms(n) {
    if (n == null || !isFinite(n)) return { value: '–', unit: '' };
    return n >= 1000 ? { value: (Math.round(n / 100) / 10).toLocaleString('fr-CA'), unit: 's' } : { value: String(Math.round(n)), unit: 'ms' };
  }

  function msText(n) { var d = ms(n); return d.value + (d.unit ? ' ' + d.unit : ''); }

  function bytes(n) {
    if (!n) return '–';
    return n >= 1048576 ? (n / 1048576).toLocaleString('fr-CA', { maximumFractionDigits: 1 }) + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko';
  }

  function fileName(url) {
    try { var u = new URL(url); return u.pathname.split('/').pop() || u.host; } catch (e) { return url; }
  }

  function typeOf(r) {
    var path = String(r.name).split(/[?#]/)[0];
    if (r.initiatorType === 'fetch' || r.initiatorType === 'xmlhttprequest') return 'data';
    if (/\.(woff2?|ttf|otf)$/i.test(path)) return 'font';
    if (r.initiatorType === 'img' || /\.(png|jpe?g|gif|svg|webp|ico)$/i.test(path)) return 'image';
    if (/\.css$/i.test(path)) return 'style';
    if (r.initiatorType === 'script' || /\.m?js$/i.test(path)) return 'script';
    return 'other';
  }

  function rate(key, value) {
    var l = LIMITS[key];
    if (value == null || !l) return '';
    return value <= l[0] ? 'good' : value >= l[1] ? 'slow' : 'mid';
  }

  /** Consecutive parts of the load; empty when the browser gives no navigation entry. */
  function phases(nav) {
    if (!nav) return [];
    var marks = [nav.startTime || 0, nav.responseStart, nav.responseEnd, nav.domContentLoadedEventEnd, nav.loadEventEnd];
    var labels = ['Attente du serveur', 'Téléchargement de la page', 'Scripts et affichage', 'Images et finition'];
    var from = marks[0];
    var out = [];
    labels.forEach(function (label, i) {
      var to = marks[i + 1];
      if (!(to >= from)) return;
      out.push({ label: label, start: from, duration: to - from });
      from = to;
    });
    return out;
  }

  /** Pure: the numbers shown, from the browser's timing entries. */
  function measure(perf) {
    var nav = (perf.getEntriesByType('navigation') || [])[0] || null;
    var paints = perf.getEntriesByType('paint') || [];
    var fcp = paints.filter(function (p) { return p.name === 'first-contentful-paint'; })[0];
    var files = (perf.getEntriesByType('resource') || []).map(function (r) {
      return { url: r.name, name: fileName(r.name), type: typeOf(r), size: r.transferSize || 0, start: r.startTime || 0, duration: r.duration || 0 };
    });
    var types = {};
    files.forEach(function (f) {
      var t = types[f.type] || (types[f.type] = { type: f.type, count: 0, size: 0 });
      t.count += 1;
      t.size += f.size;
    });
    return {
      load: nav ? nav.loadEventEnd || nav.duration : null,
      ready: nav ? nav.domContentLoadedEventEnd : null,
      fcp: fcp ? fcp.startTime : null,
      requests: files.length,
      transferred: files.reduce(function (sum, f) { return sum + f.size; }, 0),
      cached: files.filter(function (f) { return !f.size; }).length,
      heap: (perf.memory && perf.memory.usedJSHeapSize) || 0,
      phases: phases(nav),
      types: Object.keys(types).map(function (k) { return types[k]; }).sort(function (a, b) { return b.count - a.count; }),
      files: files,
    };
  }

  /** Pure: the files in table order. */
  function sortFiles(files, key, dir) {
    var sign = dir === 'asc' ? 1 : -1;
    return files.slice().sort(function (a, b) {
      var x = key === 'type' ? TYPES[a.type].label : a[key];
      var y = key === 'type' ? TYPES[b.type].label : b[key];
      var c = typeof x === 'string' ? x.localeCompare(y, 'fr') : x - y;
      return c * sign || b.duration - a.duration;
    });
  }

  function verdict(m) {
    var level = rate('load', m.load);
    if (!level) return null;
    var v = LEVELS[level];
    return h('div', { class: 'pf-verdict pf-' + level }, [
      icon(v.icon),
      h('div', {}, [
        h('strong', { text: v.title }),
        h('span', { text: 'Chargée en ' + msText(m.load) + ', ' + m.requests + ' fichiers' + (m.cached ? ', dont ' + m.cached + ' en cache' : '') + '.' }),
      ]),
    ]);
  }

  function tile(iconName, label, v, title, level) {
    return h('div', { class: 'st-kpi' + (level ? ' pf-' + level : ''), title: title }, [
      h('div', { class: 'pf-kpi-top' }, [icon(iconName), h('span', { text: label })]),
      h('div', { class: 'st-kpi-value' }, [h('span', { text: v.value }), v.unit ? h('span', { class: 'st-kpi-unit', text: v.unit }) : null]),
      level ? h('div', { class: 'pf-tag' }, [icon(LEVELS[level].icon), h('span', { text: LEVELS[level].tag })]) : null,
    ]);
  }

  function split(text) { var p = text.split(' '); return { value: p[0], unit: p[1] || '' }; }

  function tiles(m) {
    // A timing the browser does not give (paint or memory) is left out, not shown as a dash.
    var out = [];
    if (m.load != null) out.push(tile('clock', 'Chargement complet', ms(m.load), 'De la navigation à la fin du chargement. Rapide : 2 s ou moins.', rate('load', m.load)));
    if (m.ready != null) out.push(tile('bolt', 'Page prête', ms(m.ready), 'Document analysé et scripts exécutés. Rapide : 1,5 s ou moins.', rate('ready', m.ready)));
    if (m.fcp != null) out.push(tile('eye', 'Premier affichage', ms(m.fcp), 'Premier texte ou image visible. Rapide : 1,8 s ou moins.', rate('fcp', m.fcp)));
    out.push(tile('package', 'Poids transféré', split(bytes(m.transferred)), 'Données reçues du réseau (– si tout vient du cache)'));
    if (m.heap) out.push(tile('cpu', 'Mémoire', split(bytes(m.heap)), 'Mémoire JavaScript utilisée (Chrome seulement)'));
    return h('div', { class: 'st-kpis' }, out);
  }

  function card(iconName, title, side, body) {
    return h('section', { class: 'st-card' }, [
      h('div', { class: 'st-card-head' }, [h('h2', {}, [icon(iconName), h('span', { text: title })]), side]),
      body,
    ]);
  }

  function timeline(m) {
    var total = m.phases.reduce(function (s, p) { return s + p.duration; }, 0);
    if (!total) return null;
    var bar = h('div', { class: 'pf-stack' }, m.phases.map(function (p, i) {
      return p.duration ? h('span', { class: 'pf-seg pf-c' + i, style: 'flex-grow:' + p.duration, title: p.label + ' : ' + msText(p.duration) }) : null;
    }));
    var keys = h('ul', { class: 'pf-keys' }, m.phases.map(function (p, i) {
      return h('li', {}, [h('i', { class: 'pf-dot pf-c' + i }), h('span', { text: p.label }), h('strong', { text: msText(p.duration) })]);
    }));
    return card('timeline', 'Déroulement du chargement', null, h('div', {}, [bar, keys]));
  }

  function byType(m) {
    var max = Math.max.apply(null, m.types.map(function (t) { return t.count; }));
    return card('chart-bar', 'Fichiers par type', null, h('div', { class: 'pf-types' }, m.types.map(function (t) {
      return h('div', { class: 'pf-type' }, [
        h('span', { class: 'pf-type-name' }, [icon(TYPES[t.type].icon), h('span', { text: TYPES[t.type].label })]),
        h('span', { class: 'pf-track' }, [h('span', { class: 'pf-fill', style: 'width:' + (t.count / max) * 100 + '%' })]),
        h('span', { class: 'pf-num', text: String(t.count) }),
        h('span', { class: 'pf-num', text: bytes(t.size) }),
      ]);
    })));
  }

  var COLUMNS = [
    { key: 'name', label: 'Fichier', dir: 'asc' },
    { key: 'type', label: 'Type', dir: 'asc' },
    { key: 'size', label: 'Poids', dir: 'desc' },
    { key: 'start', label: 'Début', dir: 'asc' },
    { key: 'duration', label: 'Durée', dir: 'desc' },
  ];

  /** The sort and search live in the address, so a link restores the table. */
  function readState() {
    var q = new URL(global.location.href).searchParams;
    var col = COLUMNS.filter(function (c) { return c.key === q.get('tri'); })[0] || COLUMNS[4];
    var dir = q.get('ordre');
    return { key: col.key, dir: dir === 'asc' || dir === 'desc' ? dir : col.dir, query: q.get('q') || '', all: q.get('tout') === '1' };
  }

  function writeState(state) {
    var u = new URL(global.location.href);
    var col = COLUMNS.filter(function (c) { return c.key === state.key; })[0];
    var plain = state.key === 'duration' && state.dir === col.dir;
    [['tri', plain ? '' : state.key], ['ordre', plain ? '' : state.dir], ['q', state.query], ['tout', state.all ? '1' : '']].forEach(function (p) {
      if (p[1]) u.searchParams.set(p[0], p[1]);
      else u.searchParams.delete(p[0]);
    });
    try {
      global.history.replaceState(global.history.state, '', u.href);
      if (global.parent !== global && global.parent.ViewStack) global.parent.ViewStack.mirror(global);
    } catch (e) { /* the address just stays */ }
  }

  function filesCard(m) {
    var state = readState();
    var search = h('input', { class: 'pf-search', type: 'search', placeholder: 'Chercher…', 'aria-label': 'Chercher un fichier' });
    search.value = state.query;
    var host = h('div', {});
    var longest = Math.max.apply(null, [1].concat(m.files.map(function (f) { return f.duration; })));

    function change(patch, focusKey) {
      Object.keys(patch).forEach(function (k) { state[k] = patch[k]; });
      writeState(state);
      draw();
      if (focusKey) host.querySelector('[data-key="' + focusKey + '"]').focus();
    }

    function header(c) {
      var on = state.key === c.key;
      var btn = h('button', { type: 'button', class: 'pf-sort' + (on ? ' is-on' : ''), 'data-key': c.key }, [
        h('span', { text: c.label }),
        icon(on ? (state.dir === 'asc' ? 'sort-ascending' : 'sort-descending') : 'arrows-sort'),
      ]);
      btn.addEventListener('click', function () {
        change({ key: c.key, dir: on ? (state.dir === 'asc' ? 'desc' : 'asc') : c.dir }, c.key);
      });
      return h('th', { class: 'pf-th-' + c.key, scope: 'col', 'aria-sort': on ? (state.dir === 'asc' ? 'ascending' : 'descending') : 'none' }, [btn]);
    }

    function draw() {
      host.textContent = '';
      var wanted = state.query.trim().toLowerCase();
      var list = sortFiles(m.files.filter(function (f) { return !wanted || f.name.toLowerCase().indexOf(wanted) >= 0; }), state.key, state.dir);
      var shown = state.all ? list : list.slice(0, SHORT);
      if (!shown.length) {
        host.appendChild(h('div', { class: 'st-empty', text: m.files.length ? 'Aucun fichier trouvé.' : 'Aucune mesure disponible.' }));
        return;
      }
      var rows = shown.map(function (f) {
        return h('tr', {}, [
          h('td', { class: 'pf-name', title: f.url, text: f.name }),
          h('td', { class: 'pf-kind', title: TYPES[f.type].label }, [icon(TYPES[f.type].icon), h('span', { text: TYPES[f.type].label })]),
          h('td', { class: 'pf-num' + (f.size ? '' : ' pf-muted'), text: f.size ? bytes(f.size) : 'En cache' }),
          h('td', { class: 'pf-num pf-start', text: msText(f.start) }),
          h('td', { class: 'pf-dur' }, [
            h('span', { class: 'pf-track' }, [h('span', { class: 'pf-fill', style: 'width:' + (f.duration / longest) * 100 + '%' })]),
            h('span', { class: 'pf-num', text: msText(f.duration) }),
          ]),
        ]);
      });
      host.appendChild(h('table', { class: 'pf-table' }, [h('thead', {}, [h('tr', {}, COLUMNS.map(header))]), h('tbody', {}, rows)]));
      if (list.length > SHORT) {
        var more = h('button', { type: 'button', class: 'pf-btn pf-more' }, [
          icon(state.all ? 'chevron-up' : 'chevron-down'),
          h('span', { text: state.all ? 'Réduire' : 'Tout afficher (' + list.length + ')' }),
        ]);
        more.addEventListener('click', function () { change({ all: !state.all }); });
        host.appendChild(more);
      }
    }

    search.addEventListener('input', function () { change({ query: search.value }); });
    draw();
    return card('table', 'Fichiers', search, host);
  }

  function render(root, m, at) {
    root.textContent = '';
    var reload = h('button', { type: 'button', class: 'pf-btn' }, [icon('refresh'), h('span', { text: 'Mesurer à nouveau' })]);
    reload.addEventListener('click', function () { global.location.reload(); });
    var charts = [timeline(m), m.types.length ? byType(m) : null];
    [
      h('div', { class: 'st-head' }, [h('h1', { class: 'pf-title' }, [icon('gauge'), h('span', { text: 'Performance' })]), reload]),
      verdict(m),
      tiles(m),
      h('div', { class: 'st-grid2' }, charts),
      filesCard(m),
      h('p', { class: 'st-source', text: 'Source : mesures du navigateur pour cette page, lues à ' + new Date(at).toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }) + '.' }),
    ].forEach(function (el) { if (el) root.appendChild(el); });
  }

  function mount(root) {
    root.className = 'st-page pf-page';
    function draw() { render(root, measure(global.performance), Date.now()); }
    // The load event must be over for the full timings.
    function later() { global.setTimeout(draw, 0); }
    if (document.readyState === 'complete') later();
    else global.addEventListener('load', later, { once: true });
  }

  global.PerformanceUI = { mount: mount, measure: measure, sortFiles: sortFiles, rate: rate };
})(typeof window !== 'undefined' ? window : this);
