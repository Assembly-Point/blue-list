/*
 * Role: the extra sections of the Statistics page (health, age, cycle time, weekdays, streaks, by list / label / person).
 * Pure drawing from StatisticsInsights.compute(); the page (statistics-ui.js) calls render() after its own charts.
 */
(function (global) {
  'use strict';

  var DAYS = { 1: 'Lun', 2: 'Mar', 3: 'Mer', 4: 'Jeu', 5: 'Ven', 6: 'Sam', 0: 'Dim' };

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  function fmt(n) { return (Math.round(n * 10) / 10).toLocaleString('fr-CA'); }
  function pct(n) { return Math.round(n * 100) + ' %'; }

  function kpi(label, value, unit, title, tone) {
    return h('div', { class: 'st-kpi' + (tone ? ' st-kpi--' + tone : ''), title: title || '' }, [
      h('div', { class: 'st-kpi-value' }, [h('span', { text: value }), unit ? h('span', { class: 'st-kpi-unit', text: unit }) : null]),
      h('div', { class: 'st-kpi-label', text: label }),
    ]);
  }

  function card(title, kids) {
    return h('section', { class: 'st-card' }, [h('div', { class: 'st-card-head' }, [h('h2', { text: title })])].concat(kids));
  }

  /** Horizontal bars: rows = [{ label, value, value2?, title }], two-tone when value2 is given. */
  function bars(rows, empty) {
    if (!rows.length) return h('div', { class: 'st-none', text: empty || 'Rien à afficher.' });
    var max = Math.max(1, Math.max.apply(null, rows.map(function (r) { return r.value + (r.value2 || 0); })));
    return h('div', { class: 'st-bars' }, rows.map(function (r) {
      var fill = h('div', { class: 'st-hbar-fill', style: 'width:' + (r.value / max) * 100 + '%' });
      var fill2 = r.value2 ? h('div', { class: 'st-hbar-fill st-hbar-fill--done', style: 'width:' + (r.value2 / max) * 100 + '%' }) : null;
      return h('div', { class: 'st-hrow', title: r.title || '' }, [
        h('span', { class: 'st-hlabel', text: r.label }),
        h('div', { class: 'st-hbar' }, [fill, fill2]),
        h('span', { class: 'st-hnum', text: String(r.value + (r.value2 || 0)) }),
      ]);
    }));
  }

  function columns(rows) {
    var max = Math.max(1, Math.max.apply(null, rows.map(function (r) { return Math.max(r.a, r.b || 0); })));
    return h('div', { class: 'st-cols' }, rows.map(function (r) {
      return h('div', { class: 'st-col', title: r.title }, [
        h('div', { class: 'st-col-bars' }, [
          h('i', { class: 'st-colbar st-colbar--a', style: 'height:' + (r.a / max) * 100 + '%' }),
          r.b == null ? null : h('i', { class: 'st-colbar st-colbar--b', style: 'height:' + (r.b / max) * 100 + '%' }),
        ]),
        h('span', { class: 'st-col-label', text: r.label }),
      ]);
    }));
  }

  function topList(map, rows, limit, fallback) {
    return rows.slice(0, limit).map(function (g) {
      return { label: g.key ? (map[g.key] || g.key) : fallback, value: g.open, value2: g.done, title: g.open + ' ouvertes, ' + g.done + ' terminées' };
    });
  }

  function render(root, ins) {
    var out = [];
    var trend = ins.trend == null ? '–' : (ins.trend > 0 ? '+' : '') + Math.round(ins.trend * 100) + ' %';
    out.push(h('div', { class: 'st-kpis' }, [
      kpi('Taux de complétion', pct(ins.completionRate), '', 'Cartes terminées sur toutes les cartes'),
      kpi('En retard', String(ins.overdue), '', 'Cartes ouvertes dont l’échéance est passée', ins.overdue ? 'bad' : ''),
      kpi('Échéance sous 7 jours', String(ins.dueSoon), ''),
      kpi('Sans échéance', String(ins.noDue), 'ouvertes'),
      kpi('Inactives', String(ins.stale), '> 30 jours', 'Cartes ouvertes sans activité depuis plus de 30 jours', ins.stale ? 'warn' : ''),
      kpi('Âge médian', ins.medianAge == null ? '–' : fmt(ins.medianAge), ins.medianAge == null ? '' : 'jours', 'Âge des cartes ouvertes'),
      kpi('Aujourd’hui', String(ins.doneToday), 'terminées'),
      ins.unknownCreated ? kpi('7 derniers jours', '– / ' + ins.done7, 'créées / terminées', 'Créées : certaines cartes n’ont pas de date de création exacte') : kpi('7 derniers jours', ins.made7 + ' / ' + ins.done7, 'créées / terminées'),
      kpi('30 derniers jours', String(ins.last30), 'terminées', 'Avant : ' + ins.prev30 + ' (' + trend + ')'),
      kpi('Tendance', trend, 'vs 30 j avant', 'Terminées sur 30 jours comparé aux 30 jours précédents'),
      ins.unknownCreated ? kpi('Flux net 30 j', '–', '', 'Certaines cartes n’ont pas de date de création exacte : le flux ne serait pas fiable') : kpi('Flux net 30 j', (ins.netFlow30 > 0 ? '+' : '') + ins.netFlow30, ins.netFlow30 > 0 ? 'la pile grandit' : 'la pile diminue', 'Créées moins terminées sur 30 jours'),
      kpi('Série en cours', String(ins.streak.current), 'jours', 'Jours de suite avec au moins une carte terminée'),
      kpi('Meilleure série', String(ins.streak.best), 'jours'),
      kpi('Jours actifs', String(ins.streak.activeDays), '', 'Jours avec au moins une carte terminée'),
      kpi('Meilleure semaine', ins.bestWeek ? String(ins.bestWeek.count) : '–', ins.bestWeek ? 'semaine du ' + new Date(ins.bestWeek.start).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' }) : ''),
      kpi('Plus rapide', ins.fastest == null ? '–' : fmt(ins.fastest), ins.fastest == null ? '' : 'jours', 'Délai création à dernière activité'),
      kpi('Plus lente', ins.slowest == null ? '–' : fmt(ins.slowest), ins.slowest == null ? '' : 'jours'),
    ]));

    out.push(h('div', { class: 'st-grid2' }, [
      card('Âge des cartes ouvertes', [bars(ins.ageBuckets.map(function (b) { return { label: b.label, value: b.count }; }), 'Aucune carte ouverte.')]),
      card('Délai de réalisation', [bars(ins.cycleBuckets.map(function (b) { return { label: b.label, value: b.count }; }), 'Aucune carte terminée.')]),
    ]));

    out.push(card('Jours de la semaine', [
      columns(ins.weekdays.map(function (w) { return { label: DAYS[w.day], a: w.created, b: w.completed, title: DAYS[w.day] + ' : ' + w.created + ' créées, ' + w.completed + ' terminées' }; })),
      h('div', { class: 'st-legend st-legend--foot' }, [
        h('span', {}, [h('i', { class: 'st-dot' }), document.createTextNode('Créées')]),
        h('span', {}, [h('i', { class: 'st-dot st-dot--completed' }), document.createTextNode('Terminées')]),
      ]),
    ]));

    if (ins.oldest.length) {
      out.push(card('Les plus anciennes cartes ouvertes', [bars(ins.oldest.map(function (c) {
        return { label: c.name || 'Sans titre', value: Math.round(c.age), title: Math.round(c.age) + ' jours' };
      }))]));
    }

    var split = [
      card('Par liste (ouvertes + terminées)', [bars(topList(ins.listNames, ins.byList, 10, 'Sans liste'))]),
      card('Par étiquette', [bars(topList({}, ins.byLabel, 10, 'Sans étiquette'), 'Aucune étiquette.')]),
      card('Par personne', [bars(topList(ins.memberNames, ins.byMember, 10, 'Non assignée'), 'Aucune personne assignée.')]),
    ];
    out.push.apply(out, split);
    out.forEach(function (el) { root.appendChild(el); });
  }

  global.StatisticsUIExtra = { render: render };
})(typeof window !== 'undefined' ? window : this);
