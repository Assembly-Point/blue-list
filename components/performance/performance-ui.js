/*
 * Role: the Performance page (Avancé). Shows how fast this page loaded, read from the browser's own
 * timing data (Navigation Timing, Paint Timing, Resource Timing), plus the slowest files. Nothing is fetched.
 */
(function (global) {
  'use strict';

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  /** Milliseconds as "420 ms" or "1,8 s". */
  function ms(n) {
    if (n == null || !isFinite(n)) return { value: '–', unit: '' };
    return n >= 1000 ? { value: (Math.round(n / 100) / 10).toLocaleString('fr-CA'), unit: 's' } : { value: String(Math.round(n)), unit: 'ms' };
  }

  function bytes(n) {
    if (!n) return '–';
    return n >= 1048576 ? (n / 1048576).toLocaleString('fr-CA', { maximumFractionDigits: 1 }) + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko';
  }

  /** Pure: the numbers shown, from the browser's timing entries. */
  function measure(perf) {
    var nav = (perf.getEntriesByType('navigation') || [])[0] || null;
    var paints = perf.getEntriesByType('paint') || [];
    var fcp = paints.filter(function (p) { return p.name === 'first-contentful-paint'; })[0];
    var res = (perf.getEntriesByType('resource') || []).slice();
    var transferred = res.reduce(function (sum, r) { return sum + (r.transferSize || 0); }, 0);
    var slowest = res.sort(function (a, b) { return b.duration - a.duration; }).slice(0, 8);
    var heap = perf.memory && perf.memory.usedJSHeapSize;
    return {
      load: nav ? nav.loadEventEnd || nav.duration : null,
      ready: nav ? nav.domContentLoadedEventEnd : null,
      fcp: fcp ? fcp.startTime : null,
      requests: res.length,
      transferred: transferred,
      heap: heap || 0,
      slowest: slowest,
    };
  }

  function kpi(label, v, title) {
    return h('div', { class: 'st-kpi', title: title || '' }, [
      h('div', { class: 'st-kpi-value' }, [h('span', { text: v.value }), v.unit ? h('span', { class: 'st-kpi-unit', text: v.unit }) : null]),
      h('div', { class: 'st-kpi-label', text: label }),
    ]);
  }

  function fileName(url) {
    try { var u = new URL(url); return u.pathname.split('/').pop() || u.host; } catch (e) { return url; }
  }

  function render(root, m, at) {
    var heap = m.heap ? bytes(m.heap).split(' ') : ['–', ''];
    root.textContent = '';
    root.appendChild(h('div', { class: 'st-head' }, [h('h1', { text: 'Performance' })]));
    // A tile whose browser timing is not there yet (paint or memory entries missing) is left out, not shown as a dash.
    var tiles = [
      { ok: m.load != null, el: kpi('Chargement complet', ms(m.load), 'De la navigation à la fin du chargement de la page') },
      { ok: m.ready != null, el: kpi('Page prête', ms(m.ready), 'Document analysé et scripts exécutés') },
      { ok: m.fcp != null, el: kpi('Premier affichage', ms(m.fcp), 'Premier texte ou image visible') },
      { ok: true, el: kpi('Fichiers', { value: String(m.requests), unit: bytes(m.transferred) }, 'Fichiers chargés et poids transféré (– si en cache)') },
      { ok: !!m.heap, el: kpi('Mémoire', { value: heap[0], unit: heap[1] }, 'Mémoire JavaScript utilisée (Chrome seulement)') },
    ];
    root.appendChild(h('div', { class: 'st-kpis' }, tiles.filter(function (t) { return t.ok; }).map(function (t) { return t.el; })));
    var rows = m.slowest.map(function (r) {
      var d = ms(r.duration);
      return h('div', { class: 'pf-row' }, [
        h('span', { class: 'pf-name', title: r.name, text: fileName(r.name) }),
        h('span', { class: 'pf-size', text: bytes(r.transferSize) }),
        h('span', { class: 'pf-ms', text: d.value + ' ' + d.unit }),
      ]);
    });
    root.appendChild(h('div', { class: 'st-card' }, [
      h('div', { class: 'st-card-head' }, [h('h2', { text: 'Fichiers les plus lents' })]),
      rows.length ? h('div', { class: 'pf-list' }, rows) : h('div', { class: 'st-empty', text: 'Aucune mesure disponible.' }),
    ]));
    root.appendChild(h('p', { class: 'st-source', text: 'Source : mesures du navigateur pour cette page, lues à ' + new Date(at).toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }) + '.' }));
  }

  function mount(root) {
    root.className = 'st-page';
    function draw() { render(root, measure(global.performance), Date.now()); }
    // The load event must be over for the full timings.
    if (document.readyState === 'complete') draw();
    else global.addEventListener('load', function () { setTimeout(draw, 0); }, { once: true });
  }

  global.PerformanceUI = { mount: mount, measure: measure };
})(typeof window !== 'undefined' ? window : this);
