/*
 * Role: the Statistics page. Reads the board's cards once (Trello is the source), then draws KPIs and two SVG charts:
 * cards created vs completed per day / week, and cards open over time. The range lives in the URL (?range=30d|12w|26w).
 */
(function (global) {
  'use strict';

  var SVG = 'http://www.w3.org/2000/svg';
  var RANGE_LABELS = { '30d': '30 jours', '12w': '12 semaines', '26w': '6 mois' };

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  function s(tag, attrs, kids) {
    var el = document.createElementNS(SVG, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { el.appendChild(c); });
    return el;
  }

  function fmt(n) {
    return (Math.round(n * 10) / 10).toLocaleString('fr-CA');
  }

  function dateLabel(ts, unit) {
    var d = new Date(ts);
    return d.toLocaleDateString('fr-CA', unit === 'day' ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' });
  }

  /** Cards as the model wants them: { id, done, doneAt }. */
  async function load(t) {
    var lists = {};
    try {
      var st = global.StatutTrello && (await global.StatutTrello.readStatutSettings(t));
      lists = (st && st.listCategories) || {};
    } catch (e) { lists = {}; }
    var cards = (await t.cards('id', 'name', 'idList', 'due', 'dueComplete', 'dateLastActivity', 'labels', 'idMembers')) || [];
    var listNames = {}, memberNames = {};
    try { ((await t.lists('id', 'name')) || []).forEach(function (l) { listNames[l.id] = l.name; }); } catch (e) { /* names fall back to ids */ }
    try { ((await t.board('members')).members || []).forEach(function (m) { memberNames[m.id] = m.fullName || m.username; }); } catch (e) { /* idem */ }
    var mapped = cards.map(function (c) {
      var last = c.dateLastActivity ? Date.parse(c.dateLastActivity) : 0;
      return {
        id: c.id,
        name: c.name,
        done: !!c.dueComplete || lists[String(c.idList)] === 'completed',
        doneAt: last,
        lastActivity: last,
        due: c.due ? Date.parse(c.due) : 0,
        listId: c.idList,
        labels: (c.labels || []).map(function (l) { return l.name || l.color || ''; }).filter(Boolean),
        members: c.idMembers || [],
      };
    });
    mapped.ctx = { listNames: listNames, memberNames: memberNames };
    return mapped;
  }

  var NO_CREATED = 'Certaines cartes n’ont pas de date de création exacte : le nombre ne serait pas fiable';

  function kpi(label, value, unit, title) {
    return h('div', { class: 'st-kpi', title: title || '' }, [
      h('div', { class: 'st-kpi-value' }, [h('span', { text: value }), unit ? h('span', { class: 'st-kpi-unit', text: unit }) : null]),
      h('div', { class: 'st-kpi-label', text: label }),
    ]);
  }

  function chartFrame(title, legend, svg) {
    return h('section', { class: 'st-card' }, [
      h('div', { class: 'st-card-head' }, [h('h2', { text: title }), legend]),
      svg,
    ]);
  }

  function legend(items) {
    return h('div', { class: 'st-legend' }, items.map(function (i) {
      return h('span', {}, [h('i', { class: 'st-dot st-dot--' + i[0] }), document.createTextNode(i[1])]);
    }));
  }

  // W follows the page width (set in render) so the labels are drawn at their real size, never scaled down.
  var W = 720, H = 220, PAD = { l: 32, r: 8, t: 8, b: 24 };

  function frame(max, buckets, unit) {
    var svg = s('svg', { class: 'st-svg', viewBox: '0 0 ' + W + ' ' + H, role: 'img' });
    var ih = H - PAD.t - PAD.b;
    // Whole, evenly spaced ticks (0, 2, 4, 6, 8): the top of the chart is the last tick.
    var nice = global.StatisticsModel.niceTicks(max, 4);
    max = nice.top;
    for (var i = 0; i < nice.ticks.length; i++) {
      var v = nice.ticks[i];
      var y = PAD.t + ih - ih * (v / max); // the line sits at the value it labels
      svg.appendChild(s('line', { x1: PAD.l, x2: W - PAD.r, y1: y, y2: y, class: 'st-grid' }));
      var tx = s('text', { x: PAD.l - 6, y: y + 3, class: 'st-axis', 'text-anchor': 'end' });
      tx.textContent = String(v);
      svg.appendChild(tx);
    }
    var step = Math.max(1, Math.ceil((buckets.length * 64) / (W - PAD.l - PAD.r)));
    var bw = (W - PAD.l - PAD.r) / buckets.length;
    buckets.forEach(function (b, i) {
      if (i % step) return;
      var tx = s('text', { x: PAD.l + bw * i + bw / 2, y: H - 6, class: 'st-axis', 'text-anchor': 'middle' });
      tx.textContent = dateLabel(b.start, unit);
      svg.appendChild(tx);
    });
    return { svg: svg, ih: ih, bw: bw, top: max };
  }

  function flowChart(stats) {
    var max = Math.max(1, Math.max.apply(null, stats.buckets.map(function (b) { return Math.max(b.created, b.completed); })));
    var f = frame(max, stats.buckets, stats.unit);
    max = f.top;
    var gap = Math.min(3, f.bw * 0.12);
    var bar = (f.bw - gap * 3) / 2;
    stats.buckets.forEach(function (b, i) {
      var x = PAD.l + f.bw * i + gap;
      var g = s('g', {});
      var tip = s('title');
      tip.textContent = dateLabel(b.start, stats.unit) + ' : ' + b.created + ' créées, ' + b.completed + ' terminées';
      g.appendChild(tip);
      [['created', b.created, x], ['completed', b.completed, x + bar + gap]].forEach(function (p) {
        var hh = (f.ih * p[1]) / max;
        g.appendChild(s('rect', { x: p[2], y: PAD.t + f.ih - hh, width: Math.max(1, bar), height: hh, rx: 1.5, class: 'st-bar st-bar--' + p[0] }));
      });
      g.appendChild(s('rect', { x: PAD.l + f.bw * i, y: PAD.t, width: f.bw, height: f.ih, class: 'st-hit' }));
      f.svg.appendChild(g);
    });
    return f.svg;
  }

  function openChart(stats) {
    var max = Math.max(1, Math.max.apply(null, stats.buckets.map(function (b) { return b.open; })));
    var f = frame(max, stats.buckets, stats.unit);
    max = f.top;
    var pts = stats.buckets.map(function (b, i) {
      return [PAD.l + f.bw * i + f.bw / 2, PAD.t + f.ih - (f.ih * b.open) / max];
    });
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var base = PAD.t + f.ih;
    f.svg.appendChild(s('path', { d: line + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + base + ' L' + pts[0][0].toFixed(1) + ' ' + base + ' Z', class: 'st-area' }));
    f.svg.appendChild(s('path', { d: line, class: 'st-line' }));
    stats.buckets.forEach(function (b, i) {
      var c = s('circle', { cx: pts[i][0], cy: pts[i][1], r: 3, class: 'st-pt' });
      var tip = s('title');
      tip.textContent = 'Fin du ' + dateLabel(b.end - 1, stats.unit) + ' : ' + b.open + ' ouvertes';
      c.appendChild(tip);
      f.svg.appendChild(c);
    });
    return f.svg;
  }

  function render(root, cards, range, fetchedAt, onRange) {
    var M = global.StatisticsModel;
    var stats = M.build(cards, range, Date.now());
    W = Math.max(260, Math.min(960, Math.round((root.clientWidth || 720) - 60)));
    root.textContent = '';
    var tabs = h('div', { class: 'st-range', role: 'tablist' }, Object.keys(RANGE_LABELS).map(function (k) {
      var b = h('button', { type: 'button', class: 'st-range-btn' + (k === stats.range ? ' is-on' : ''), role: 'tab', 'aria-selected': String(k === stats.range), text: RANGE_LABELS[k] });
      b.addEventListener('click', function () { onRange(k); });
      return b;
    }));
    root.appendChild(h('header', { class: 'st-head' }, [h('h1', { text: 'Statistiques' }), tabs]));

    if (!cards.length) {
      root.appendChild(h('div', { class: 'st-empty', text: 'Aucune carte sur ce tableau.' }));
      return;
    }

    var per = stats.unit === 'day' ? 'jour' : 'semaine';
    var v = stats.velocity;
    root.appendChild(h('div', { class: 'st-kpis' }, [
      kpi('Vélocité', fmt(v.perWeek), 'cartes / semaine', 'Cartes terminées sur la période (' + stats.completed + ') divisées par ' + fmt(v.weeks) + ' semaines, semaine en cours incluse'),
      stats.unknownCreated ? kpi('Créées', '–', '', NO_CREATED) : kpi('Créées', String(stats.created), '', 'Sur la période, par ' + per),
      kpi('Terminées', String(stats.completed), '', 'Sur la période'),
      kpi('Ouvertes', String(stats.open), 'sur ' + stats.total, 'Cartes pas encore terminées, maintenant'),
      kpi('Délai médian', stats.cycleDays == null ? '–' : fmt(stats.cycleDays), stats.cycleDays == null ? '' : 'jours', 'De la création à la dernière activité des cartes terminées'),
    ]));
    root.appendChild(chartFrame('Créées et terminées par ' + per, legend([['created', 'Créées'], ['completed', 'Terminées']]), flowChart(stats)));
    root.appendChild(chartFrame('Cartes ouvertes', legend([['open', 'Ouvertes en fin de ' + per]]), openChart(stats)));
    if (stats.unknownCreated) {
      root.appendChild(h('p', { class: 'st-source', text: stats.unknownCreated + (stats.unknownCreated > 1 ? ' cartes sans date de création exacte, non comptées' : ' carte sans date de création exacte, non comptée') + ' dans les graphiques de création et de cartes ouvertes.' }));
    }
    if (global.StatisticsInsights && global.StatisticsUIExtra) {
      global.StatisticsUIExtra.render(root, global.StatisticsInsights.compute(cards, Date.now(), cards.ctx));
    }
    root.appendChild(h('p', { class: 'st-source', text: 'Source : cartes actuelles du tableau Trello, chargées à ' + new Date(fetchedAt).toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }) + '. Date de création exacte; date de fin = dernière activité de la carte (Trello ne garde pas la date de fin). Les cartes archivées ne sont pas comptées.' }));
  }

  function rangeFromUrl() {
    var r = new URLSearchParams(global.location.search).get('range');
    return global.StatisticsModel.RANGES[r] ? r : '12w';
  }

  function mount(root, opts) {
    var cards = null;
    var fetchedAt = 0;
    root.className = 'st-page';
    var current = '';
    var lastWidth = 0;
    function draw(range) {
      current = range;
      lastWidth = root.clientWidth;
      render(root, cards, range, fetchedAt, function (k) {
        var u = new URL(global.location.href);
        u.searchParams.set('range', k);
        global.history.replaceState(null, '', u.href);
        draw(k);
      });
    }
    root.textContent = 'Chargement…';
    root.classList.add('is-loading');
    load(opts.t).then(function (c) {
      cards = c;
      fetchedAt = Date.now();
      root.classList.remove('is-loading');
      draw(rangeFromUrl());
      if (global.ResizeObserver) new global.ResizeObserver(function () {
        if (cards && Math.abs(root.clientWidth - lastWidth) > 24) draw(current);
      }).observe(root);
    }).catch(function (err) {
      root.classList.remove('is-loading');
      root.textContent = '';
      root.appendChild(global.TpErrors.block('Impossible de charger les cartes', err, function () { global.location.reload(); }));
    });
  }

  global.StatisticsUI = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
