/*
 * Role: the État section of À propos. An overall verdict, the server's own parts, every outside service the app relies
 * on (GET /app/api/status), and the deployed version. Exposes window.AboutStatus.
 */
(function (global) {
  'use strict';

  var ENDPOINT = '/app/api/status';
  var STATES = { ok: 'En service', warn: 'Perturbé', down: 'En panne', unknown: 'Inconnu' };

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function link(text, href) {
    var a = el('a', '', text);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  }

  /** Pure: the one sentence at the top. `report` is null when the server could not be asked. */
  function summarize(report) {
    if (!report) return { state: 'unknown', text: 'État détaillé indisponible' };
    if (report.server.some(function (s) { return s.state === 'down'; })) return { state: 'down', text: 'Le serveur a un problème' };
    var bad = report.services.filter(function (s) { return s.state === 'down' || s.state === 'warn'; });
    if (!bad.length && report.services.length && report.services.every(function (s) { return s.state === 'unknown'; })) {
      return { state: 'unknown', text: 'Services externes non vérifiables' };
    }
    if (!bad.length) return { state: 'ok', text: 'Tout fonctionne' };
    return { state: 'warn', text: bad.length === 1 ? '1 service perturbé' : bad.length + ' services perturbés' };
  }

  function latency(ms) { return typeof ms === 'number' ? Math.round(ms) + ' ms' : ''; }

  function formatTime(iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  /** One row: dot, name, role, state, latency. Every property has its own column. */
  function item(entry) {
    var li = el('li', 'ab-svc ab-svc--' + entry.state);
    var name = el('span', 'ab-svc-name');
    if (entry.url) name.appendChild(link(entry.name, entry.url));
    else name.textContent = entry.name;
    var state = el('span', 'ab-svc-state', STATES[entry.state] || STATES.unknown);
    if (entry.source) state.title = entry.source === 'provider' ? 'Selon le fournisseur et notre test' : 'Selon notre test seulement';
    li.append(el('span', 'ab-dot'), name, el('span', 'ab-svc-role', entry.role || ''), state, el('span', 'ab-svc-ms', latency(entry.latencyMs)));
    (entry.incidents || []).forEach(function (text) { li.appendChild(el('span', 'ab-svc-incident', text)); });
    return li;
  }

  function section(box, title, entries) {
    box.appendChild(el('h2', 'ab-h2', title));
    var list = el('ul', 'ab-svcs');
    entries.forEach(function (e) { list.appendChild(item(e)); });
    box.appendChild(list);
  }

  function facts(box, title, rows) {
    box.appendChild(el('h2', 'ab-h2', title));
    var grid = el('dl', 'ab-status');
    rows.forEach(function (r) {
      if (!r[1]) return;
      var dd = el('dd', '');
      if (r[2]) dd.appendChild(link(r[1], r[2]));
      else dd.textContent = r[1];
      grid.append(el('dt', '', r[0]), dd);
    });
    box.appendChild(grid);
  }

  function draw(box, info, report, roundTrip, refresh) {
    box.textContent = '';
    var verdict = summarize(report);
    var head = el('div', 'ab-verdict ab-svc--' + verdict.state);
    var again = el('button', 'ab-refresh', 'Actualiser');
    again.type = 'button';
    again.addEventListener('click', refresh);
    head.append(el('span', 'ab-dot'), el('strong', '', verdict.text), el('span', 'ab-checked', report ? 'Vérifié à ' + formatTime(report.checkedAt) : ''), again);
    box.appendChild(head);

    if (report) {
      var app = { name: 'Application', role: 'Réponse vue par votre navigateur', state: roundTrip === null ? 'unknown' : 'ok', latencyMs: roundTrip };
      var roles = { storage: 'Vos tâches et réglages', site: 'Pages, scripts et styles' };
      section(box, 'Serveur', [app].concat(report.server.map(function (s) { return Object.assign({ role: roles[s.id] }, s); })));
      section(box, 'Services externes', report.services);
      facts(box, 'Connexion', [
        ['Centre de données', report.region],
        ['Protocole', [report.protocol, report.tls].filter(Boolean).join(', ')],
        ['Connexion Google', report.signInConfigured ? 'Configurée' : 'Non configurée'],
        ['Votre navigateur', global.navigator.onLine ? 'En ligne' : 'Hors ligne'],
      ]);
    }

    facts(box, 'Version', info ? [
      ['Version', info.version],
      ['Construite', global.SitePage ? global.SitePage.formatBuilt(info.builtAt) : ''],
      ['Commit', info.commit, 'https://github.com/Assembly-Point/blue-list/commit/' + info.commit],
      ['Déploiement', info.runUrl ? 'Journal CI' : '', info.runUrl],
      ['Interface', 'OpenAPI', '/openapi.json'],
    ] : [['Version', 'Informations de version indisponibles']]);
  }

  /** Asks the server and draws into `box`. */
  function render(box, info) {
    var root = el('div', 'ab-state');
    box.appendChild(root);

    function timeHealth() {
      var start = Date.now();
      return global.fetch('/app/api/health', { cache: 'no-store' })
        .then(function (r) { return r.ok ? Date.now() - start : null; })
        .catch(function () { return null; });
    }

    function load() {
      root.textContent = '';
      root.appendChild(el('p', 'ab-note', 'Vérification des services…'));
      return global.fetch(ENDPOINT, { cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; })
        .then(function (report) {
          if (!report) return draw(root, info, null, null, load);
          // The report waits for the outside checks, so the round trip is timed on the light health route.
          return timeHealth().then(function (ms) { draw(root, info, report, ms, load); });
        });
    }

    return load();
  }

  global.AboutStatus = { render: render, summarize: summarize };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.AboutStatus;
})(typeof window !== 'undefined' ? window : globalThis);
