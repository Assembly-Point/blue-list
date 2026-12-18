/**
 * ClipCards: the keyboard clipboard shared by Tableau and Kanban.
 * Ctrl/Cmd+C copies the picked rows (or the focused one) as a table a spreadsheet pastes cleanly,
 * Ctrl/Cmd+V creates one card per pasted line (one Annuler for all, a confirmation over 20 lines).
 * Native copy and paste stay untouched inside fields, dialogs and over selected text.
 * Text building and parsing: TableModel.clipTable / parsePaste.
 *
 * ClipCards.install({
 *   t, root,                  // Trello t, and the view's root element (must be on screen)
 *   editing(), picked(), focused(), columns(), pasteList(),
 *   createRow(name, listId), record(entry), reload(), toast(entries, label), status(msg, kind), after()
 * })
 */
(function (global) {
  'use strict';

  var BIG_PASTE = 20; // more lines than this asks first

  function isNative(target, editing) {
    if (editing) return true;
    if (target && target.closest && target.closest('input:not(.sel-box), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"], .tp-context-menu')) return true;
    var sel = global.getSelection && global.getSelection();
    return !!(sel && !sel.isCollapsed && String(sel).trim());
  }

  function confirmPaste(t, n) {
    var message = 'Créer ' + n + ' cartes\u00a0?';
    var api = global.TpConfirm;
    if (api && typeof api.ask === 'function') return api.ask(t, { title: 'Coller', message: message, confirmText: 'Créer', cancelText: 'Annuler' });
    return Promise.resolve(global.confirm ? !!global.confirm(message) : true);
  }

  function install(o) {
    var TM = function () { return global.TableModel; };
    var pasting = false;

    function here(e) {
      if (e.defaultPrevented || !o.root.getClientRects().length) return false;
      var t = e.target;
      return t === document.body || t === document.documentElement || o.root.contains(t);
    }

    function pasteCards(titles, list) {
      pasting = true;
      o.status('Création de ' + titles.length + (titles.length > 1 ? ' cartes…' : ' carte…'), 'busy');
      var entries = [];
      var chain = Promise.resolve();
      titles.forEach(function (name) {
        chain = chain.then(function () {
          return o.createRow(name, list.id).then(function (res) {
            if (res && res.cardId) entries.push(o.record({ type: 'create', targetId: res.cardId, title: name, after: list.name, quiet: true }));
          });
        });
      });
      return chain.then(null, function (err) { if (o.fail) o.fail(err); }).then(function () {
        pasting = false;
        return o.reload();
      }).then(function () {
        o.status('', ''); // the undo toast below is the only message left
        if (!entries.length) return;
        o.toast(entries, entries.length + (entries.length > 1 ? ' cartes créées' : ' carte créée') + ' dans « ' + list.name + ' »');
        if (o.after) o.after();
      });
    }

    document.addEventListener('copy', function (e) {
      if (!here(e) || isNative(e.target, o.editing()) || !e.clipboardData) return;
      var rows = o.picked();
      var one = rows.length ? null : o.focused();
      var data = rows.length ? TM().clipTable(rows, o.columns()) : one ? TM().clipTable([one.row], one.keys || o.columns()) : null;
      if (!data || !data.text) return;
      e.clipboardData.setData('text/plain', data.text);
      e.clipboardData.setData('text/html', data.html);
      e.preventDefault();
      var n = rows.length || 1;
      o.status(rows.length ? n + (n > 1 ? ' lignes copiées' : ' ligne copiée') : 'Copié', 'ok');
    });

    document.addEventListener('paste', function (e) {
      if (!here(e) || isNative(e.target, o.editing()) || !e.clipboardData) return;
      var text = e.clipboardData.getData('text/plain');
      if (!text || !text.trim()) return;
      e.preventDefault();
      var titles = TM().parsePaste(text, o.columns());
      var list = o.pasteList();
      if (!titles.length || !list || pasting) return;
      (titles.length > BIG_PASTE ? confirmPaste(o.t, titles.length) : Promise.resolve(true)).then(function (ok) {
        if (ok) pasteCards(titles, list);
      });
    });
  }

  global.ClipCards = { install: install, isNative: isNative };
})(typeof window !== 'undefined' ? window : this);
