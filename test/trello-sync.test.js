'use strict';

// The optional two-way sync between the board of bluelist.io/app and a Trello board, against a fake Trello.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

const load = (file) => import(pathToFileURL(path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'work', file)).href);

/** A Trello board held by a second NativeBoard: it answers the same REST routes the real one does. */
async function world() {
  const { NativeBoard, starterState } = await load('native.js');
  const { emptyLink, runTrelloSync } = await load('trello-sync.js');
  const mine = new NativeBoard(starterState({ sub: 'me', email: 'a@b.test' }));
  const theirs = new NativeBoard(starterState({ sub: 'trello', email: 'a@b.test' }));
  theirs.state.cards.length = 0;
  const writes = [];
  const run = (method, url, q = {}) => {
    if (method !== 'GET') writes.push(`${method} ${url}`);
    const params = { ...q };
    if (params.due === 'null') params.due = null;
    let out;
    if (url.endsWith('/cards/all')) out = theirs.rest('GET', '/boards/x/cards', { ...params, filter: 'all' });
    else if (method === 'POST' && url.endsWith('/labels')) out = theirs.rest('POST', '/labels', params);
    else out = theirs.rest(method, url, params);
    if (out.status >= 400) throw Object.assign(new Error(out.body), { status: out.status });
    return Promise.resolve(out.body);
  };
  const client = { get: (u, q) => run('GET', u, q), post: (u, q) => run('POST', u, q), put: (u, q) => run('PUT', u, q) };
  const link = emptyLink('t', { id: 'x', name: 'X' });
  return { mine, theirs, link, writes, sync: () => runTrelloSync({ board: mine, link, client }) };
}

const card = (board, name) => board.state.cards.find((c) => c.name === name);
const inbox = (board) => board.state.lists[0].id;
const add = (board, name, extra = {}) => board.rest('POST', '/cards', { idList: inbox(board), name, ...extra }).body;

test('linking brings both boards to the same cards, and a second run writes nothing', async () => {
  const w = await world();
  add(w.mine, 'Ici');
  add(w.theirs, 'Sur Trello', { due: '2027-01-05T17:00:00Z' });
  await w.sync();
  await w.sync();
  assert.ok(card(w.theirs, 'Ici'));
  assert.equal(card(w.mine, 'Sur Trello').due, '2027-01-05T17:00:00.000Z');
  assert.equal(w.theirs.state.lists.length, 4, 'lists of the same name are matched, not doubled');
  w.writes.length = 0;
  await w.sync();
  assert.deepEqual(w.writes, []);
});

test('a change on either side reaches the other, and the newer one wins a conflict', async () => {
  const w = await world();
  add(w.mine, 'A');
  add(w.mine, 'B');
  await w.sync();
  w.mine.rest('PUT', `/cards/${card(w.mine, 'A').id}`, { desc: 'from the app' });
  w.theirs.rest('PUT', `/cards/${card(w.theirs, 'B').id}`, { idList: w.theirs.state.lists[2].id });
  await w.sync();
  assert.equal(card(w.theirs, 'A').desc, 'from the app');
  assert.equal(card(w.mine, 'B').idList, w.mine.state.lists[2].id);

  w.mine.rest('PUT', `/cards/${card(w.mine, 'A').id}`, { name: 'A app' });
  w.theirs.rest('PUT', `/cards/${card(w.theirs, 'A').id}`, { name: 'A trello' });
  card(w.theirs, 'A trello').dateLastActivity = '2099-01-01T00:00:00.000Z';
  await w.sync();
  assert.equal(card(w.mine, 'A trello').name, 'A trello');
});

test('deleting on one side archives on the other, never deletes', async () => {
  const w = await world();
  add(w.mine, 'A');
  add(w.mine, 'B');
  await w.sync();
  w.mine.rest('DELETE', `/cards/${card(w.mine, 'A').id}`);
  w.theirs.rest('DELETE', `/cards/${card(w.theirs, 'B').id}`);
  await w.sync();
  assert.equal(card(w.theirs, 'A').closed, true);
  assert.equal(card(w.mine, 'B').closed, true);
});

test('a big board goes over in several runs without doubling a card', async () => {
  const { MAX_CALLS } = await load('trello-sync.js');
  const w = await world();
  for (let i = 0; i < MAX_CALLS + 5; i += 1) add(w.mine, `n${i}`);
  assert.equal((await w.sync()).more, true);
  await w.sync();
  assert.equal(w.theirs.state.cards.filter((c) => c.name.startsWith('n')).length, MAX_CALLS + 5);
});
