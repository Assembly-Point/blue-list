/*
 * Role: client-side prediction for the calendar. A write shows at once as a patch laid over what
 * was last read, so a reload that lands mid-save cannot pull the item back. Success folds the
 * patch into the data, failure drops it. Writes to one item are sent in order. No DOM.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CalendarPending = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function same(row, op) {
    return row.id === op.id && (op.coll !== 'events' || row.calendarId === op.calendarId);
  }

  /** `rows` with one op applied, as new objects; `pending` marks what the server has not confirmed. */
  function apply(rows, op, pending) {
    if (op.type === 'remove') return rows.filter(function (r) { return !same(r, op); });
    var mark = function (r) {
      var out = Object.assign({}, r, op.value);
      if (pending) out.pending = true;
      else delete out.pending;
      return out;
    };
    if (op.type === 'add') return rows.filter(function (r) { return !same(r, op); }).concat([mark({ id: op.id, calendarId: op.calendarId })]);
    return rows.map(function (r) { return same(r, op) ? mark(r) : r; });
  }

  function create() {
    var ops = [];
    var tails = {};
    return {
      count: function () { return ops.length; },
      /** What to show for one collection ('records' or 'events'). */
      view: function (coll, rows) {
        return ops.reduce(function (out, op) { return op.coll === coll ? apply(out, op, true) : out; }, rows);
      },
      /**
       * `op` = { coll, type: 'patch'|'add'|'remove', id, calendarId?, value? }; `send()` does the write.
       * `settle(ok, op)` runs once the op has left the list, before the returned promise settles.
       */
      run: function (op, send, settle) {
        ops.push(op);
        var key = op.coll + ':' + (op.calendarId || '') + ':' + op.id;
        var sent = (tails[key] || Promise.resolve()).then(send);
        tails[key] = sent.catch(function () {});
        function leave() { ops.splice(ops.indexOf(op), 1); }
        return sent.then(function (res) {
          leave();
          settle(true, op);
          return res;
        }, function (err) {
          leave();
          settle(false, op);
          throw err;
        });
      },
    };
  }

  return { create: create, apply: apply };
});
