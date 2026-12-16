/*
 * Role: the "Cet appareil" part of the Sauvegardes section of Settings: the copies work-saves.js keeps in this browser
 * (full board copy, changes waiting to be sent, values replaced on reconnect), each downloadable as JSON.
 * Read only: nothing here changes the board. Browser only, no bundler.
 */
(function () {
  'use strict';

  var panel = document.getElementById('localPanel');
  var saves = window.WorkSaves;
  if (!panel || !saves || !saves.localInfo) return;

  var TEXT = {
    fr: {
      title: 'Cet appareil', full: 'Copie complète', pending: 'Changements à envoyer', lost: 'Valeurs remplacées',
      download: 'Télécharger', empty: 'Aucune copie pour l’instant', error: 'Le navigateur refuse le stockage local.', kb: 'Ko',
    },
    en: {
      title: 'This device', full: 'Full copy', pending: 'Changes to send', lost: 'Replaced values',
      download: 'Download', empty: 'No copy yet', error: 'The browser refuses local storage.', kb: 'KB',
    },
  };
  var language = new URLSearchParams(window.location.search).get('lang') === 'en' ? 'en' : 'fr';
  var T = TEXT[language];
  var shown = '';

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function ago(at) {
    var seconds = Math.round((at - Date.now()) / 1000);
    var format = new Intl.RelativeTimeFormat(language === 'en' ? 'en-CA' : 'fr-CA', { numeric: 'auto' });
    if (seconds > -60) return format.format(0, 'second');
    if (seconds > -3600) return format.format(Math.round(seconds / 60), 'minute');
    if (seconds > -86400) return format.format(Math.round(seconds / 3600), 'hour');
    return format.format(Math.round(seconds / 86400), 'day');
  }

  function download(name, data) {
    var url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    var link = el('a');
    link.href = url;
    link.download = 'bluelist-' + name + '-' + new Date().toISOString().slice(0, 10) + '.json';
    link.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function row(iconName, label, name, data) {
    var box = el('div', 'bk-row bk-row--local');
    var icon = el('i', 'ti ti-' + iconName);
    icon.setAttribute('aria-hidden', 'true');
    box.appendChild(icon);
    box.appendChild(el('span', 'bk-name', label));
    if (name) {
      var button = el('button', 'bk-link', T.download);
      button.type = 'button';
      button.addEventListener('click', function () { download(name, data); });
      box.appendChild(button);
    }
    return box;
  }

  function draw(rows) {
    var list = el('div', 'bk-files');
    rows.forEach(function (r) { list.appendChild(r); });
    panel.replaceChildren(el('h3', 'bk-group', T.title), list);
  }

  function render(info) {
    var rows = [];
    var snap = info.snapshot;
    if (snap) {
      var size = Math.max(1, Math.round(new Blob([JSON.stringify(snap.data)]).size / 1024));
      rows.push(row('database', T.full + ' · ' + ago(snap.at) + ' · ' + size + ' ' + T.kb, 'copie', snap.data));
    } else {
      rows.push(row('database', T.empty));
    }
    if (info.pending.length) rows.push(row('cloud-upload', T.pending + ' : ' + info.pending.length, 'a-envoyer', info.pending));
    if (info.lost.length) rows.push(row('history', T.lost + ' : ' + info.lost.length, 'remplacees', info.lost));

    // Redrawing only on a change keeps the focus on a button.
    var key = rows.map(function (r) { return r.textContent; }).join('|');
    if (key === shown && panel.contains(document.activeElement)) return;
    shown = key;
    draw(rows);
  }

  function refresh() {
    if (document.hidden) return;
    saves.localInfo().then(render, function () {
      shown = '';
      draw([row('database-exclamation', T.error)]);
    });
  }

  refresh();
  setInterval(refresh, 4000);
})();
