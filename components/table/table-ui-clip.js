/**
 * table-ui: mount() keyboard clipboard of the grid (after the multi-selection part).
 * Ctrl/Cmd+A picks every visible row, Ctrl/Cmd+C copies the picked rows (or the selected cell) as a table
 * a spreadsheet pastes cleanly (tab text + html), Ctrl/Cmd+V creates one card per pasted line.
 * Native copy, paste and select-all stay untouched inside fields and over selected text.
 * Pure text building and parsing: TableModel.clipTable / parsePaste. Order and shared names: table-ui.parts.json.
 */
(function (global) {
  'use strict';

  var S = (global.TableUiParts = global.TableUiParts || {});
  var P = (global.TableUiPartsMountMount = global.TableUiPartsMountMount || { list: [] });
  var BIG_PASTE = 20; // more lines than this asks first

  P.list.push({
    define: function (M) {
      /** A field the user types in, or text they selected: the browser keeps those keys. */
      M.clipNative = function clipNative(target) {
        if (M.state.editing) return true;
        if (target && target.closest && target.closest('input:not(.sel-box), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"]')) return true;
        var sel = global.getSelection && global.getSelection();
        return !!(sel && !sel.isCollapsed && String(sel).trim());
      };
      /** The event is meant for this view (it is on screen and the focus is on it or on the page itself). */
      M.clipHere = function clipHere(e) {
        if (e.defaultPrevented || !M.shell.getClientRects().length) return false;
        var t = e.target;
        return t === document.body || t === document.documentElement || M.shell.contains(t);
      };
      // The columns that travel: what is shown, minus the card link (an internal address nobody wants in a sheet).
      M.clipColumns = function clipColumns() {
        return M.shownColumns().filter(function (k) { return k !== 'link'; });
      };
      M.copyRows = function copyRows(e) {
        var picked = M.pickedRows();
        var data;
        if (picked.length) data = S.TM().clipTable(picked, M.clipColumns());
        else {
          var sel = M.state.selected;
          var row = sel && M.findRow(sel.rowId);
          if (!row) return false;
          var one = S.TM().clipTable([row], [sel.key]);
          data = { text: one.text, html: one.html };
        }
        if (!data.text) return false;
        e.clipboardData.setData('text/plain', data.text);
        e.clipboardData.setData('text/html', data.html);
        e.preventDefault();
        var n = picked.length || 1;
        M.setStatus(picked.length ? n + (n > 1 ? ' lignes copiées' : ' ligne copiée') : 'Copié', 'ok');
        return true;
      };
      M.confirmPaste = function confirmPaste(n) {
        var message = 'Créer ' + n + ' cartes\u00a0?';
        var api = global.TpConfirm;
        if (api && typeof api.ask === 'function') return api.ask(M.t, { title: 'Coller', message: message, confirmText: 'Créer', cancelText: 'Annuler' });
        return Promise.resolve(global.confirm ? !!global.confirm(message) : true);
      };
      /** One card per title, in the list a new card goes to. One Annuler brings them all back. */
      M.pasteCards = function pasteCards(titles) {
        var list = M.newCardList();
        if (!list || !titles.length) return Promise.resolve();
        M.state.pasting = true;
        M.setStatus('Création de ' + titles.length + (titles.length > 1 ? ' cartes…' : ' carte…'), 'busy');
        var entries = [];
        var chain = Promise.resolve();
        titles.forEach(function (name) {
          chain = chain.then(function () {
            return S.TT().createRow(M.t, name, list.id).then(function (res) {
              if (res && res.cardId) entries.push(M.record({ type: 'create', targetId: res.cardId, title: name, after: list.name, quiet: true }));
            });
          });
        });
        return chain.then(null, M.fail).then(function () {
          M.state.pasting = false;
          return M.reload({ quiet: true });
        }).then(function () {
          if (!entries.length) return;
          var label = entries.length + (entries.length > 1 ? ' cartes créées' : ' carte créée') + ' dans « ' + list.name + ' »';
          if (M.HP) M.HP.toast(entries, label);
          else M.setStatus(label, 'ok');
          M.schedulePush();
        });
      };
      M.pasteText = function pasteText(text) {
        var titles = S.TM().parsePaste(text, M.clipColumns());
        if (!titles.length || M.state.pasting) return;
        var go = titles.length > BIG_PASTE ? M.confirmPaste(titles.length) : Promise.resolve(true);
        go.then(function (ok) { if (ok) M.pasteCards(titles); });
      };
    },
    run: function (M) {
      M.shell.addEventListener('keydown', function (e) {
        if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || String(e.key).toLowerCase() !== 'a') return;
        if (M.clipNative(e.target)) return;
        e.preventDefault();
        M.pickAll(true);
      });
      document.addEventListener('copy', function (e) {
        if (!M.clipHere(e) || M.clipNative(e.target) || !e.clipboardData) return;
        M.copyRows(e);
      });
      document.addEventListener('paste', function (e) {
        if (!M.clipHere(e) || M.clipNative(e.target) || !e.clipboardData) return;
        var text = e.clipboardData.getData('text/plain');
        if (!text || !text.trim()) return;
        e.preventDefault();
        M.pasteText(text);
      });
    },
  });
})(typeof window !== 'undefined' ? window : this);
