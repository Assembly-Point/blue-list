/**
 * Developer mode helpers: gathers technical facts (IDs, build, environment) so a member can
 * copy them into a bug report, like Discord's "Copy ID". Pure formatting lives in formatReport
 * so it can be unit tested; collect() reads the live Trello context.
 */
(function (global) {
  'use strict';

  /** One row: { key, label, value }. Empty values are kept so the list shape never changes. */
  function formatReport(rows) {
    return (Array.isArray(rows) ? rows : [])
      .map(function (row) {
        return row.label + ': ' + (row.value === '' || row.value == null ? '-' : row.value);
      })
      .join('\n');
  }

  function row(key, label, value) {
    return { key: key, label: label, value: value == null ? '' : String(value) };
  }

  function safe(fn) {
    try {
      return Promise.resolve(fn()).catch(function () { return null; });
    } catch (err) {
      return Promise.resolve(null);
    }
  }

  function collect(t, profile) {
    var BV = global.BuildVersion || {};
    var ctx = {};
    try {
      ctx = (t && typeof t.getContext === 'function' && t.getContext()) || {};
    } catch (err) {
      ctx = {};
    }
    var nav = global.navigator || {};
    var features = profile && profile.features ? profile.features : {};
    var experimental = profile && profile.experimental ? profile.experimental : {};
    var on = function (map) {
      return Object.keys(map)
        .filter(function (k) { return map[k] === true; })
        .join(', ');
    };
    return Promise.all([
      safe(function () { return t.member('id', 'username', 'fullName'); }),
      safe(function () { return t.board('id', 'name', 'shortLink'); }),
    ]).then(function (res) {
      var member = res[0] || {};
      var board = res[1] || {};
      var perf = global.performance && global.performance.timing;
      return [
        row('memberId', 'ID du membre', member.id || ctx.member),
        row('username', 'Nom d’utilisateur', member.username),
        row('boardId', 'ID du tableau', board.id || ctx.board),
        row('boardLink', 'Lien court du tableau', board.shortLink),
        row('orgId', 'ID de l’organisation', ctx.organization),
        row('cardId', 'ID de la carte', ctx.card),
        row('version', 'Version', BV.version),
        row('commit', 'Commit', BV.commit),
        row('build', 'Build', BV.current),
        row('experimental', 'Expérimental activé', on(experimental)),
        row('features', 'Sections affichées', on(features)),
        row('locale', 'Langue du navigateur', nav.language),
        row('ua', 'Navigateur', nav.userAgent),
        row('viewport', 'Fenêtre', global.innerWidth + 'x' + global.innerHeight + ' @' + (global.devicePixelRatio || 1)),
        row('url', 'Page', global.location && global.location.pathname),
        row('time', 'Heure', new Date().toISOString()),
        row('load', 'Chargement (ms)', perf && perf.loadEventEnd ? perf.loadEventEnd - perf.navigationStart : ''),
      ];
    });
  }

  function copyText(text) {
    if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
      return global.navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = global.document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      global.document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = global.document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      if (ok) resolve(); else reject(new Error('copy failed'));
    });
  }

  var api = { formatReport: formatReport, collect: collect, copyText: copyText };
  global.DevMode = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
