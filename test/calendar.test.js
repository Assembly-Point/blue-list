'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../components/calendar/calendar-model.js');

const load = () => import('../workers/trello-sheet-sync/src/work/calendar.js');
const routes = () => import('../workers/trello-sheet-sync/src/work/calendar-routes.js');
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('calendar: a month is whole weeks from Sunday', () => {
  const days = M.visibleDays('month', '2026-12-16');
  assert.equal(days[0], '2026-11-29');
  assert.equal(days[days.length - 1], '2027-01-02');
  assert.equal(M.addMonths('2027-01-31', 1), '2027-02-28');
});

test('calendar: bars never share a lane and are cut at the week edges', () => {
  const item = (title, startDay, endDay) => ({ title, startDay, endDay, startMin: null });
  const segs = M.layoutRow([item('b', '2026-12-24', '2027-01-03'), item('a', '2026-12-25', '2026-12-25')], M.visibleDays('week', '2026-12-20'));
  assert.deepEqual(segs.map((s) => [s.item.title, s.col, s.span, s.lane, s.after]), [['b', 4, 3, 0, true], ['a', 5, 1, 1, false]]);
});

test('calendar: overlapping events of a day sit side by side', () => {
  const at = (key, startMin, endMin) => ({ key, startDay: '2026-12-16', endDay: '2026-12-16', startMin, endMin });
  const out = M.layoutDay([at('a', 600, 660), at('b', 630, 690), at('c', 720, 750)], '2026-12-16');
  assert.deepEqual(out.map((s) => [s.col, s.cols]), [[0, 2], [1, 2], [0, 1]]);
});

test('calendar: all-day ends are inclusive in the view and exclusive at Google', async () => {
  const C = await load();
  const event = C.toEvent({ id: '1', start: { date: '2026-12-24' }, end: { date: '2026-12-27' } }, { id: 'c', color: '#000', canEdit: true });
  assert.equal(event.end, '2026-12-26');
  assert.deepEqual(C.toGoogleEvent({ allDay: true, start: '2026-12-24', end: '2026-12-26' }).end, { date: '2026-12-27' });
  assert.throws(() => C.toGoogleEvent({ allDay: true, start: '2026-12-26', end: '2026-12-24' }), /bad_event/);
});

test('calendar: the agenda reads the chosen calendars and survives one that fails', async () => {
  const C = await load();
  const fetchImpl = async (url) => {
    if (url.includes('calendarList')) return reply({ items: [{ id: 'me', primary: true, accessRole: 'owner' }, { id: 'bad', selected: true }, { id: 'off' }] });
    if (url.includes('/calendars/bad/')) return reply({}, 500);
    return reply({ items: [{ id: 'e', summary: 'Paie', start: { date: '2026-12-10' }, end: { date: '2026-12-11' } }] });
  };
  const out = await C.readAgenda('t', { from: 'a', to: 'b', ids: null }, fetchImpl);
  assert.deepEqual(out.events.map((e) => [e.calendarId, e.title]), [['me', 'Paie']]);
  assert.deepEqual(out.calendars.map((c) => c.shown), [true, true, false]);
});

test('calendar: disconnecting keeps the Google grant while Drive uses it', async () => {
  const { handleCalendar } = await routes();
  for (const drive of [null, { refreshToken: 'd' }]) {
    const calls = [];
    let gone = false;
    const store = { calendarConnection: () => ({ refreshToken: 'c' }), disconnectCalendar: () => { gone = true; }, connection: () => drive };
    const url = new URL('https://x.test/app/api/calendar/disconnect');
    await handleCalendar(new Request(url, { method: 'POST' }), {}, url, store, '/calendar/disconnect', true, async (u) => { calls.push(u); return reply({}); });
    assert.equal(gone, true);
    assert.equal(calls.length, drive ? 0 : 1);
  }
});

test('calendar: access withdrawn at Google asks to connect again', async () => {
  const { handleCalendar } = await routes();
  const url = new URL('https://x.test/app/api/calendar?from=2026-12-01&to=2027-01-01');
  const res = await handleCalendar(new Request(url), {}, url, { calendarConnection: () => ({ refreshToken: 'c' }) }, '/calendar', true, async () => reply({ error: 'invalid_grant' }, 400));
  assert.deepEqual([res.status, (await res.json()).error], [200, 'revoked']);
});

test('calendar: a dragged block moves and resizes on quarter hours', () => {
  const item = { startDay: '2026-12-16', endDay: '2026-12-16', startMin: 600, endMin: 660 };
  const at = (day, min) => ({ day, min });
  assert.deepEqual(M.dragged('move', item, at('2026-12-16', 610), at('2026-12-17', 724)), { startDay: '2026-12-17', endDay: '2026-12-17', startMin: 720, endMin: 780 });
  assert.equal(M.dragged('end', item, at('2026-12-16', 660), at('2026-12-16', 500)).endMin, 615);
  assert.equal(M.dragged('start', item, at('2026-12-16', 600), at('2026-12-16', 541)).startMin, 540);
  assert.deepEqual(M.dragged('move', item, at('2026-12-16', 610), at('2026-12-18', null)), { startDay: '2026-12-18', endDay: '2026-12-18', startMin: null, endMin: null });
  assert.deepEqual(M.dragged('create', null, at('2026-12-16', 610), at('2026-12-16', 545)), { startDay: '2026-12-16', endDay: '2026-12-16', startMin: 540, endMin: 615 });
});

test('calendar: a card stays a point until it is resized, then keeps a start and a due time', () => {
  const point = M.fromRecord({ id: '1', dueDate: '2026-12-16', dueTime: '10:30' });
  const to = (startMin, endMin) => ({ startDay: '2026-12-16', endDay: '2026-12-16', startMin, endMin });
  assert.deepEqual(M.cardDates(point, to(660, 690)), { startDate: '', startTime: '', dueDate: '2026-12-16', dueTime: '11:00' });
  assert.deepEqual(M.cardDates(point, to(630, 720)), { startDate: '2026-12-16', startTime: '10:30', dueDate: '2026-12-16', dueTime: '12:00' });
  const block = M.fromRecord({ id: '2', startDate: '2026-12-16', startTime: '10:30', dueDate: '2026-12-16', dueTime: '12:00' });
  assert.deepEqual([block.startMin, block.endMin], [630, 720]);
});
