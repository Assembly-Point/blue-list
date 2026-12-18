/*
 * Role: the settings the global search (quick-find.js) can find, with fuzzy matching (typos, accents,
 * English words). One row per Settings card. Exposes window.SettingsIndex.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SettingsIndex = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  // [card id in settings.html, section key (settings-nav.js), title, icon, extra words]
  var ROWS = [
    ['themeSettingsSection', 'appearance', 'Thème', 'brush', 'theme apparence clair sombre nuit dark light mode skin'],
    ['colorSchemeSection', 'appearance', 'Schéma de couleurs', 'palette', 'color colors couleur priorité'],
    ['completionSchemeSection', 'appearance', 'Schéma de progrès', 'percentage', 'progress avancement complétion barre'],
    ['displaySettingsSection', 'appearance', 'Affichage', 'layout', 'display densité interface'],
    ['languageSettingsSection', 'language', 'Langue de l’assistant', 'language', 'language assistant français anglais english french'],
    ['goalsSettingsSection', 'tasks', 'Objectifs', 'hierarchy-2', 'goals cibles'],
    ['statutSettingsSection', 'tasks', 'Statut', 'layout-list', 'status listes colonnes états'],
    ['memberRolesSettingsSection', 'tasks', 'Rôles des assignés', 'user-star', 'roles members membres'],
    ['autoSortSection', 'tasks', 'Autorisation', 'lock', 'permission tri automatique auto sort trello'],
    ['capacitySettingsSection', 'tasks', 'Journée', 'clock', 'capacité heures horaire capacity hours day'],
    ['ganttSettingsSection', 'tasks', 'Gantt', 'calendar-time', 'calendrier échéancier timeline jours fériés'],
    ['featuresSection', 'tasks', 'Fonctionnalités', 'layout-navbar', 'features vues onglets menu'],
    ['profileSettingsSection', 'people', 'Mon profil', 'user', 'profile compte account nom avatar photo'],
    ['peopleSection', 'people', 'Personnes', 'users', 'people équipe contacts'],
    ['placesSection', 'people', 'Lieux', 'map-pin', 'places adresses locations'],
    ['assistantPrefSection', 'assistant', 'Assistant', 'message-chatbot', 'ia ai clavardage chat modèle'],
    ['notificationsSection', 'notifications', 'Notifications', 'bell', 'notification push courriel email gmail sendgrid telegram signal rappel échéance minuteur résumé ne pas déranger alertes'],
    ['securitySettingsSection', 'security', 'Sécurité', 'shield', 'security supprimer mon compte toutes les données effacer delete account data privacy'],
    ['sauvegardes', 'saves', 'Sauvegardes', 'device-floppy', 'google drive cet appareil local backup backups restaurer export'],
    ['debugSettingsSection', 'developer', 'Débogage', 'bug', 'debug logs journal'],
    ['experimentalSettingsSection', 'developer', 'Expérimental', 'flask', 'experimental beta labs'],
    ['devModeSection', 'developer', 'Mode développeur', 'code', 'developer version build'],
    ['demoSettingsSection', 'developer', 'Démonstration', 'plant', 'demo exemple données'],
  ];
  // Typing this lists every card.
  var ALL = 'parametres reglages settings preferences options';

  function words(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  }

  /** Edits (insert, delete, replace, swap of neighbours) from a to b. */
  function distance(a, b) {
    var d = [];
    for (var i = 0; i <= a.length; i++) {
      d[i] = [i];
      for (var j = 1; j <= b.length; j++) {
        if (!i) { d[0][j] = j; continue; }
        var cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }

  /** 3 whole word, 2 start of a word, 1 typo, 0 none. */
  function wordScore(q, list) {
    var best = 0;
    var slack = q.length >= 7 ? 2 : q.length >= 4 ? 1 : 0;
    list.forEach(function (w) {
      if (w === q) best = 3;
      else if (q.length >= 2 && w.indexOf(q) === 0) best = Math.max(best, 2);
      else if (slack && Math.min(distance(q, w), distance(q, w.slice(0, q.length))) <= slack) best = Math.max(best, 1);
    });
    return best;
  }

  /** Cards matching every word of the query, best first: a title hit ranks above an extra-word hit. */
  function search(query) {
    var q = words(query);
    if (!q.length) return [];
    return ROWS.map(function (r) {
      var title = words(r[2]);
      var extra = words(r[4] + ' ' + ALL);
      var total = 0;
      for (var i = 0; i < q.length; i++) {
        var s = Math.max(wordScore(q[i], title) * 2, wordScore(q[i], extra));
        if (!s) return null;
        total += s;
      }
      return { id: r[0], section: r[1], label: r[2], icon: r[3], score: total };
    }).filter(Boolean).sort(function (a, b) { return b.score - a.score; });
  }

  /** Settings page filter: the fuzzy index (title, keywords, typos) or every word inside the card's text. */
  function matches(query, id, text) {
    var q = words(query);
    if (!q.length) return false;
    var body = words(text).join(' ');
    return q.every(function (w) { return body.indexOf(w) !== -1; }) ||
      search(query).some(function (hit) { return hit.id === id; });
  }

  return { ROWS: ROWS, search: search, matches: matches };
});
