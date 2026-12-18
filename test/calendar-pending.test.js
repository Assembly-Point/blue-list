'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../components/shared/pending-ops.js');

const gate = () => {
  let ok, ko;
  const promise = new Promise((a, b) => { ok = a; ko = b; });
  return { promise, ok, ko };
};
const tick = () => new Promise((r) => setImmediate(r));

test('pending: a move shows at once, even over a stale reload, and stays once saved', async () => {
  const pending = P.create();
  let rows = [{ id: 'a', dueDate: '2026-12-01' }];
  const g = gate();
  const done = pending.run({ coll: 'records', type: 'patch', id: 'a', value: { dueDate: '2026-12-09' } },
    () => g.promise, (ok, op) => { if (ok) rows = P.apply(rows, op, false); });
  assert.deepEqual(pending.view('records', [{ id: 'a', dueDate: '2026-12-01' }]), [{ id: 'a', dueDate: '2026-12-09', pending: true }]);
  g.ok();
  await done;
  assert.equal(pending.count(), 0);
  assert.deepEqual(rows, [{ id: 'a', dueDate: '2026-12-09' }]);
});

test('pending: a failed write goes back to what was read', async () => {
  const pending = P.create();
  const rows = [{ id: 'a' }];
  const g = gate();
  const done = pending.run({ coll: 'records', type: 'remove', id: 'a' }, () => g.promise, () => {});
  assert.deepEqual(pending.view('records', rows), []);
  g.ko(new Error('no'));
  await assert.rejects(done);
  assert.deepEqual(pending.view('records', rows), rows);
});

test('pending: two writes to one item are sent in order', async () => {
  const pending = P.create();
  const sent = [];
  const first = gate();
  const op = () => ({ coll: 'events', type: 'patch', id: 'e', calendarId: 'c', value: {} });
  pending.run(op(), () => { sent.push(1); return first.promise; }, () => {});
  const second = pending.run(op(), () => { sent.push(2); return Promise.resolve(); }, () => {});
  await tick();
  assert.deepEqual(sent, [1]);
  first.ok();
  await second;
  assert.deepEqual(sent, [1, 2]);
});

test('pending: writes of one item go out in order and the failed one sees who is still queued', async () => {
  const pending = P.create();
  const first = gate();
  const sent = [];
  const a = { coll: 'dates', type: 'patch', id: 'card1' };
  const b = { coll: 'dates', type: 'patch', id: 'card1' };
  const other = { coll: 'dates', type: 'patch', id: 'card2' };
  let waitingAtFailure = -1;
  const runA = pending.run(a, () => { sent.push('a'); return first.promise; }, (ok, op) => { if (!ok) waitingAtFailure = pending.waiting(op); });
  const runB = pending.run(b, () => { sent.push('b'); return Promise.resolve(); }, () => {});
  const runO = pending.run(other, () => { sent.push('other'); return Promise.resolve(); }, () => {});
  await runO;
  await tick();
  assert.deepEqual(sent, ['a', 'other'], 'b waits for a; another card does not');
  assert.equal(pending.waiting(a), 2);
  first.ko(new Error('offline'));
  await assert.rejects(runA);
  await runB;
  assert.equal(waitingAtFailure, 1, 'b is still queued when a fails, so a leaves the final state to b');
  assert.deepEqual(sent, ['a', 'other', 'b']);
  assert.equal(pending.count(), 0);
});
