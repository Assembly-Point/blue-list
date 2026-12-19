/*
 * Role: the Settings sections listed under Paramètres in the side panel (view-tabs.js). Shows one group of
 * cards at a time, keeps it in ?section=, and leaves search and phones (no side panel) with every card.
 * Exposes window.SettingsNav.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SettingsNav = api;
})(typeof window !== 'undefined' ? window : globalThis, function (global) {
  'use strict';

  var GROUPS = {
    appearance: ['themeSettingsSection', 'colorSchemeSection', 'completionSchemeSection', 'displaySettingsSection'],
    language: ['languageSettingsSection'],
    tasks: ['goalsSettingsSection', 'statutSettingsSection', 'memberRolesSettingsSection', 'autoSortSection',
      'capacitySettingsSection', 'ganttSettingsSection', 'featuresSection'],
    people: ['profileSettingsSection', 'peopleSection', 'placesSection'],
    assistant: ['assistantPrefSection'],
    notifications: ['notificationsSection'],
    saves: ['sauvegardes'],
    trello: ['trello-sync'],
    developer: ['debugSettingsSection', 'experimentalSettingsSection', 'devModeSection', 'demoSettingsSection'],
    security: ['securitySettingsSection'], // last: it holds the account deletion
  };
  var DEFAULT = 'appearance';

  // Groups listed in the side panel only in the open app (view-tabs.js). In the demo their cards stay hidden,
  // so a link to them must fall back to a group that has something to show, not to an empty page.
  var APP_ONLY = { notifications: true, security: true, saves: true, trello: true };

  function keyFrom(search) {
    var key = new URLSearchParams(search || '').get('section');
    if (!Object.prototype.hasOwnProperty.call(GROUPS, key)) return DEFAULT;
    if (APP_ONLY[key] && !(global.__WORK__ && global.__WORK__.app === 'app')) return DEFAULT;
    return key;
  }

  function groupOf(id) {
    return Object.keys(GROUPS).filter(function (k) { return GROUPS[k].indexOf(id) >= 0; })[0] || null;
  }

  var current = null;
  var changed = function () {};

  function wide() {
    return !!(global.matchMedia && global.matchMedia('(min-width: 761px)').matches);
  }

  /** True when the card belongs to a group that is not the one on screen. */
  function hides(id) {
    return !!current && wide() && groupOf(id) !== null && groupOf(id) !== current;
  }

  function show(key, push) {
    current = key;
    if (push) {
      var u = new URL(global.location.href);
      u.searchParams.set('section', key);
      global.history.pushState(null, '', u.href);
    }
    if (global.ViewTabs && global.ViewTabs.showSection) global.ViewTabs.showSection(key);
    // A group of one card has nothing to choose from: open it.
    if (wide() && GROUPS[key].length === 1) {
      var only = global.document.getElementById(GROUPS[key][0]);
      if (only) only.open = true;
    }
    changed();
  }

  /** Call after ViewTabs.mount; onChange re-runs the page's filter. */
  function init(onChange) {
    changed = onChange;
    if (global.ViewTabs && global.ViewTabs.onSection) {
      global.ViewTabs.onSection(function (key) {
        var input = global.document.getElementById('settingsSearch');
        if (input) input.value = '';
        show(key, true);
        global.scrollTo(0, 0);
      });
    }
    global.addEventListener('popstate', function () { show(keyFrom(global.location.search), false); });
    if (global.matchMedia) global.matchMedia('(min-width: 761px)').addEventListener('change', function () { changed(); });
    // A link to one card opens the group that holds it, whatever ?section= says.
    var wanted = new URLSearchParams(global.location.search).get('open');
    var home = wanted && groupOf(wanted);
    show(home && !(APP_ONLY[home] && keyFrom('?section=' + home) !== home) ? home : keyFrom(global.location.search), false);
    reveal(wanted);
  }

  /** ?open=<card id> (global search): that card opened and on screen. */
  function reveal(id) {
    var card = id && groupOf(id) && global.document.getElementById(id);
    if (!card) return;
    card.hidden = false;
    card.open = true;
    // After the cards above it have filled in.
    global.setTimeout(function () { card.scrollIntoView({ block: 'start' }); }, 300);
  }

  /**
   * Current choice of a card, shown as a small data readout on the right of its accordion header
   * (`.tp-settings-summary-value`). Empty text clears it. Pages call it when the choice changes.
   */
  function readout(cardId, text) {
    var card = global.document && global.document.getElementById(cardId);
    var box = card && card.querySelector('.tp-settings-summary-value');
    if (box) box.textContent = text || '';
  }

  return { GROUPS: GROUPS, keyFrom: keyFrom, groupOf: groupOf, hides: hides, show: show, init: init, readout: readout };
});
