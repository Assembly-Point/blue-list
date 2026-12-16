/*
 * Role: history, undo and redo for the pages that record none of their own (Dashboard, Parcours, Notes, Entités,
 * Assistant, Réglages), standalone app only. The stand-in SDK reports each write with what was there before
 * (window.__workOnChange) and replays it (window.__workReplay). Loaded by nav-tools.js.
 */
(function (global) {
  'use strict';

  var INPUT_MS = 10000;
  var MERGE_MS = 4000;
  var MAX_BYTES = 40000;
  var SECRET = /secret|token|api_?key|password/i;

  if (!global.HistoryPanel || !global.__WORK__ || global.__workOnChange) return;

  var page = global.location.pathname.split('/').pop().replace(/\.html$/, '');
  var lastInput = 0;
  ['pointerdown', 'keydown', 'drop', 'change'].forEach(function (name) {
    global.addEventListener(name, function () { lastInput = Date.now(); }, true);
  });

  var HP = global.HistoryPanel.create({
    key: 'tp-auto-history:' + page + ':' + (global.__WORK__.board || ''),
    max: 60,
    apply: function (entry, back) { return global.__workReplay(entry.change, back); },
    canToggle: function () { return true; },
    verb: function (entry) { return entry.verb || 'modifié'; },
    // The page does not re-read the board on its own: draw it again.
    after: function () {
      setTimeout(function () {
        if (global.ViewStack && global.ViewStack.reload) global.ViewStack.reload(global);
        else global.location.reload();
      }, 400);
    },
  });

  function describe(change) {
    if (change.type === 'created') return { type: 'create', title: change.name || 'Carte', verb: 'créée' };
    if (change.type === 'data') {
      var scope = change.scope === 'board' ? 'Réglages du tableau' : change.scope === 'member' ? 'Préférences' : change.name || 'Fiche de carte';
      return { type: 'edit', title: scope, verb: 'modifié' };
    }
    var entry = { type: 'edit', title: change.name || 'Carte', verb: 'modifiée' };
    if ('closed' in change.after) {
      entry.type = change.after.closed ? 'archive' : 'edit';
      entry.verb = change.after.closed ? 'archivée' : 'désarchivée';
    } else if ('idList' in change.after) {
      entry.type = 'move';
      entry.verb = 'déplacée';
    } else if ('name' in change.after) {
      entry.beforeVal = change.before.name;
      entry.afterVal = change.after.name;
      entry.verb = 'renommée';
    }
    return entry;
  }

  function target(change) {
    return [change.type, change.id || (change.ctx && change.ctx.card), change.scope, change.visibility, Object.keys(change.after || {}).join()].join('|');
  }

  global.__workOnChange = function (change) {
    if (Date.now() - lastInput > INPUT_MS) return; // the page writing on its own
    var text = JSON.stringify(change);
    if (change.type !== 'created' && JSON.stringify(change.before) === JSON.stringify(change.after)) return;
    if (text.length > MAX_BYTES || SECRET.test(text)) return;
    // Typing saves every few seconds: one entry for the run, undone back to where it started.
    var last = HP.items()[0];
    if (last && last.state === 'done' && change.type !== 'created' && Date.now() - last.ts < MERGE_MS && target(last.change) === target(change)) {
      last.change.after = change.after;
      if (last.afterVal !== undefined) last.afterVal = change.after.name;
      last.ts = Date.now();
      HP.save();
      return;
    }
    var entry = describe(change);
    entry.change = change;
    HP.record(entry);
  };
})(typeof window !== 'undefined' ? window : this);
