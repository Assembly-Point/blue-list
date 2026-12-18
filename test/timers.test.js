'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

loadComponent('shared/notify-client.js');
loadComponent('shared/timers.js');
const T = global.Timers;

test('parseDuration reads Québec French durations', () => {
  assert.equal(T.parseDuration('45 min'), 45);
  assert.equal(T.parseDuration('2 h 30'), 150);
  assert.equal(T.parseDuration('2h30'), 150);
  assert.equal(T.parseDuration('1 heure 15 minutes'), 75);
  assert.equal(T.parseDuration('1,5 h'), 90);
  assert.equal(T.parseDuration('1 j'), 1440);
  assert.equal(T.parseDuration('90'), 90);
  assert.equal(T.parseDuration('1:30'), 90);
});

test('parseDuration rejects garbage and non positive values', () => {
  ['', null, 'bientôt', '0', '-5', 'abc 2', '10 min foo'].forEach((v) => assert.equal(T.parseDuration(v), null, String(v)));
});

test('formatRemaining stays short', () => {
  assert.equal(T.formatRemaining(30000), '30 s');
  assert.equal(T.formatRemaining(12 * 60000), '12 min');
  assert.equal(T.formatRemaining(125 * 60000), '2 h 05');
  assert.equal(T.formatRemaining(26 * 3600000), '1 j 2 h');
  assert.equal(T.formatRemaining(-5), '0 s');
});

test('dueTimers only returns ended, unannounced timers', () => {
  const now = Date.parse('2026-11-02T12:00:00Z');
  const map = {
    a: { id: 'a:1', cardId: 'a', endsAt: '2026-11-02T11:59:00Z' },
    b: { id: 'b:1', cardId: 'b', endsAt: '2026-11-02T12:01:00Z' },
    c: { id: 'c:1', cardId: 'c', endsAt: '2026-11-02T11:00:00Z', firedAt: '2026-11-02T11:00:05Z' },
  };
  assert.deepEqual(T.dueTimers(map, now).map((x) => x.cardId), ['a']);
});

test('upsert replaces the card timer and without removes it', () => {
  const one = T.upsert({}, { id: '1', cardId: 'a', endsAt: 'x' });
  const two = T.upsert(one, { id: '2', cardId: 'a', endsAt: 'y' });
  assert.equal(Object.keys(two).length, 1);
  assert.equal(two.a.id, '2');
  assert.deepEqual(T.without(two, 'a'), {});
  assert.equal(Object.keys(two).length, 1);
});

function fakeTrello() {
  const store = {};
  return {
    get: async (s, v, k) => store[k],
    set: async (s, v, k, val) => { store[k] = val; },
  };
}

test('set, list and cancel round trip through plugin data', async () => {
  const t = fakeTrello();
  const timer = await T.set(t, { id: 'c1', name: 'Colle' }, 30, 'sécher');
  assert.equal(timer.cardId, 'c1');
  assert.ok(Date.parse(timer.endsAt) > Date.now() + 29 * 60000);
  assert.equal((await T.list(t)).length, 1);
  await T.cancel(t, 'c1');
  assert.equal((await T.list(t)).length, 0);
});

test('start fires a due timer once and marks it fired', async () => {
  const t = fakeTrello();
  await t.set('board', 'shared', T.KEY, { c1: { id: 'c1:1', cardId: 'c1', title: 'Colle', endsAt: new Date(Date.now() - 1000).toISOString() } });
  const fired = [];
  const stop = T.start(t, { onFire: (x) => fired.push(x.id) });
  await new Promise((r) => setTimeout(r, 50));
  stop();
  assert.deepEqual(fired, ['c1:1']);
  const [saved] = await T.list(t);
  assert.ok(saved.firedAt);
});

test('running(cardId) stays a function (the ticker flag must not overwrite it)', () => {
  assert.equal(typeof T.running, 'function');
  assert.equal(typeof T.ensure, 'function');
});

const T0 = Date.parse('2026-12-18T12:00:00Z');
const run = (over) => Object.assign({ id: 'c1:1', cardId: 'c1', title: 'Lessive', startedAt: new Date(T0).toISOString(), durationMs: 600000, endsAt: new Date(T0 + 600000).toISOString() }, over);

test('formatClock shows mm:ss under an hour and h:mm:ss above', () => {
  assert.equal(T.formatClock(65000), '01:05');
  assert.equal(T.formatClock(3599000), '59:59');
  assert.equal(T.formatClock(3725000), '1:02:05');
  assert.equal(T.formatClock(-1), '00:00');
});

test('an old record (endsAt only) still reads: state, remaining, progress', () => {
  const old = { id: 'c1:1', cardId: 'c1', endsAt: new Date(T0 + 120000).toISOString() };
  assert.equal(T.stateOf(old, T0), 'running');
  assert.equal(T.remainingMs(old, T0), 120000);
  assert.equal(T.progressOf(old, T0), 0);
  assert.equal(T.stateOf(old, T0 + 120000), 'finished');
  assert.equal(T.progressOf(old, T0 + 120000), 1);
});

test('pause keeps the remaining time and parks endsAt; resume restarts from it', () => {
  const paused = T.pauseRecord(run(), T0 + 200000);
  assert.equal(T.stateOf(paused, T0 + 900000), 'paused');
  assert.equal(T.remainingMs(paused, T0 + 900000), 400000);
  assert.ok(Date.parse(paused.endsAt) > T0 + 20 * 86400000, 'a paused timer never looks due to the Worker');
  assert.deepEqual(T.dueTimers({ c1: paused }, T0 + 40 * 86400000), []);
  const back = T.resumeRecord(paused, T0 + 1000000);
  assert.equal(T.stateOf(back, T0 + 1000000), 'running');
  assert.equal(Date.parse(back.endsAt), T0 + 1400000);
  assert.equal(back.pausedAt, undefined);
  assert.equal(back.remainingMs, undefined);
});

test('pausing a finished timer or resuming a running one changes nothing', () => {
  const done = run({ endsAt: new Date(T0 - 1).toISOString() });
  assert.equal(T.pauseRecord(done, T0), done);
  const live = run();
  assert.equal(T.resumeRecord(live, T0), live);
});

test('extend grows a running or paused countdown and restarts a finished one with a new id', () => {
  const grown = T.extendRecord(run(), 5, T0 + 1000);
  assert.equal(T.remainingMs(grown, T0 + 1000), 599000 + 300000);
  assert.equal(grown.durationMs, 900000);
  const paused = T.extendRecord(T.pauseRecord(run(), T0 + 100000), 5, T0 + 200000);
  assert.equal(T.remainingMs(paused, T0 + 200000), 500000 + 300000);
  const finished = run({ firedAt: new Date(T0 + 600000).toISOString() });
  const again = T.extendRecord(finished, 5, T0 + 700000);
  assert.notEqual(again.id, finished.id);
  assert.equal(again.firedAt, undefined);
  assert.equal(T.stateOf(again, T0 + 700000), 'running');
  assert.equal(T.remainingMs(again, T0 + 700000), 300000);
  assert.equal(T.extendRecord(run(), 0, T0).endsAt, run().endsAt);
});

test('pause, resume and extend persist through plugin data', async () => {
  const t = fakeTrello();
  await T.set(t, { id: 'c9', name: 'Lessive' }, 10);
  await T.pause(t, 'c9');
  assert.equal(T.stateOf(T.forCard('c9')), 'paused');
  assert.ok(T.remainingMs(T.forCard('c9')) > 9 * 60000 - 2000);
  await T.extend(t, 'c9', 5);
  assert.ok(T.remainingMs(T.forCard('c9')) > 14 * 60000 - 2000);
  await T.resume(t, 'c9');
  assert.equal(T.stateOf(T.forCard('c9')), 'running');
  const [saved] = await T.list(t);
  assert.ok(saved.durationMs >= 15 * 60000 - 1);
  await assert.rejects(() => T.pause(t, 'nope'));
});

test('a finished timer is announced through BlueNotify exactly once, even if two tickers race on it', async () => {
  const t = fakeTrello();
  await t.set('board', 'shared', T.KEY, { c2: { id: 'c2:1', cardId: 'c2', title: 'Colle', endsAt: new Date(Date.now() - 1000).toISOString() } });
  const sent = [];
  const real = global.BlueNotify.send;
  global.BlueNotify.send = (note) => { sent.push(note); return Promise.resolve({ delivered: [] }); };
  const fired = [];
  const a = T.start(t, { onFire: (x) => fired.push(x.id) });
  const b = T.start(t, { onFire: (x) => fired.push(x.id) });
  await new Promise((r) => setTimeout(r, 80));
  a();
  b();
  global.BlueNotify.send = real;
  assert.equal(sent.length, 1);
  assert.ok(fired.length >= 1 && fired.every((id) => id === 'c2:1'));
  assert.equal(sent[0].kind, 'timer');
  assert.equal(sent[0].key, 'c2:1');
  assert.equal(sent[0].cardId, 'c2');
  assert.match(sent[0].title, /Colle/);
});

test('BlueNotify.send resolves and never delivers the same key twice', async () => {
  const first = await global.BlueNotify.send({ kind: 'timer', title: 'x', key: 'k-1' });
  const second = await global.BlueNotify.send({ kind: 'timer', title: 'x', key: 'k-1' });
  assert.ok(Array.isArray(first.delivered));
  assert.deepEqual(second.delivered, []);
});

test('in the open app the server is asked to announce a running timer, and told when it is paused, resumed or stopped', async () => {
  const t = fakeTrello();
  const calls = [];
  const real = global.BlueNotify;
  global.BlueNotify = { remote: true, send: () => Promise.resolve({ delivered: [] }), schedule: (note, at) => { calls.push(['schedule', note.key, at, note.url]); return Promise.resolve(true); }, cancel: (key) => { calls.push(['cancel', key]); return Promise.resolve(true); } };
  try {
    const timer = await T.set(t, { id: 'c7', name: 'Lessive' }, 30);
    assert.deepEqual(calls, [['schedule', 'timer:c7', Date.parse(timer.endsAt), '/app/popup?__card=c7']]);
    await T.pause(t, 'c7');
    assert.deepEqual(calls[1], ['cancel', 'timer:c7']);
    const resumed = await T.resume(t, 'c7');
    assert.deepEqual(calls[2].slice(0, 3), ['schedule', 'timer:c7', Date.parse(resumed.endsAt)]);
    const longer = await T.extend(t, 'c7', 5);
    assert.equal(calls[3][2], Date.parse(longer.endsAt));
    await T.cancel(t, 'c7');
    assert.deepEqual(calls[4], ['cancel', 'timer:c7']);
    assert.equal(calls.length, 5);
  } finally {
    global.BlueNotify = real;
  }
});
