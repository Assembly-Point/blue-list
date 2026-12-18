/**
 * table-ui: mount() keyboard clipboard of the grid (after the multi-selection part).
 * Ctrl/Cmd+A picks every visible row; copy and paste come from the shared ClipCards (components/shared/clip-cards.js).
 * Order and shared names: table-ui.parts.json.
 */
(function (global) {
  'use strict';

  var S = (global.TableUiParts = global.TableUiParts || {});
  var P = (global.TableUiPartsMountMount = global.TableUiPartsMountMount || { list: [] });

  P.list.push({
    define: function (M) {
      // The columns that travel: what is shown, minus the card link (an internal address nobody wants in a sheet).
      M.clipColumns = function clipColumns() {
        return M.shownColumns().filter(function (k) { return k !== 'link'; });
      };
    },
    run: function (M) {
      M.shell.addEventListener('keydown', function (e) {
        if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || String(e.key).toLowerCase() !== 'a') return;
        if (global.ClipCards.isNative(e.target, M.state.editing)) return;
        e.preventDefault();
        M.pickAll(true);
      });
      global.ClipCards.install({
        t: M.t,
        root: M.shell,
        editing: function () { return M.state.editing; },
        picked: M.pickedRows,
        focused: function () {
          var sel = M.state.selected;
          var row = sel && M.findRow(sel.rowId);
          return row ? { row: row, keys: [sel.key] } : null;
        },
        columns: M.clipColumns,
        pasteList: M.newCardList,
        createRow: function (name, listId) { return S.TT().createRow(M.t, name, listId); },
        record: M.record,
        reload: function () { return M.reload({ quiet: true }); },
        toast: function (entries, label) { if (M.HP) M.HP.toast(entries, label); else M.setStatus(label, 'ok'); },
        status: M.setStatus,
        fail: M.fail,
        after: M.schedulePush,
      });
    },
  });
})(typeof window !== 'undefined' ? window : this);
