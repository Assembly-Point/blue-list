'use strict';

// The Durable Object behind bluelist.io/app (workers/trello-sheet-sync/src/work/store.js), run under Node:
// `cloudflare:workers` is replaced by a tiny base class and the DO's SQLite by node:sqlite. What matters here is
// the stateful part: the board rows, the Google connection (a refresh token that must never reach the browser),
// the automatic save alarm, and restoring a backup.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const workDir = path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'work');
// node:sqlite arrived in Node 22.5 (no flag from 22.13); older Node cannot run this file, CI uses 22.
const hasSqlite = (() => {
  try {
    require('node:sqlite');
    return true;
  } catch {
    return false;
  }
})();
const storeTest = (name, fn) => test(name, { skip: hasSqlite ? false : 'needs node:sqlite (Node 22.13 or newer)' }, fn);

const USER = { sub: 'sub-1', email: 'ada@example.com', name: 'Ada Lovelace', picture: null };

/** Loads store.js with the Cloudflare import swapped for a fake and its relative imports made absolute. */
async function loadStoreClass() {
  const { DatabaseSync } = require('node:sqlite');
  let source = fs.readFileSync(path.join(workDir, 'store.js'), 'utf8');
  source = source.replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }');
  source = source.replace(/from '(\.\.?\/[\w/-]+\.js)'/g,(_, rel) => `from '${pathToFileURL(path.join(workDir, rel)).href}'`);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'app-store-')), 'store.mjs');
  fs.writeFileSync(file, source);
  const { WorkStore } = await import(pathToFileURL(file).href);

  /** A DO context: SQL over an in-memory database, transactions, and an alarm slot. */
  function newStore(env = {}) {
    const db = new DatabaseSync(':memory:');
    const ctx = {
      alarm: null,
      storage: {
        sql: {
          exec(query, ...bindings) {
            const rows = /^\s*select/i.test(query) ? db.prepare(query).all(...bindings) : (db.prepare(query).run(...bindings), []);
            return Object.assign(rows, { toArray: () => rows });
          },
        },
        transactionSync: (fn) => fn(),
        getAlarm: async () => ctx.alarm,
        deleteAlarm: async () => {
          ctx.alarm = null;
        },
        setAlarm: async (at) => {
          ctx.alarm = at;
        },
      },
    };
    return { store: new WorkStore(ctx, env), ctx };
  }
  return newStore;
}

storeTest('store: the board is created once with the starter lists and survives a reload from storage', async () => {
  const newStore = await loadStoreClass();
  const { store } = newStore();
  const snapshot = store.boardSnapshot(USER);
  assert.deepEqual(snapshot.lists.map((l) => l.name), ['Inbox', 'À faire', 'En cours', 'Terminé']);
  const listId = snapshot.lists[1].id;
  const created = await store.boardRest(USER, 'POST', '/cards', { idList: listId, name: 'Persistée' });
  assert.equal(created.status, 200);

  store.native = null; // the object was evicted: the next call must rebuild the board from its rows
  const names = store.boardSnapshot(USER).cards.map((c) => c.name).sort();
  assert.deepEqual(names, ['Bienvenue dans Blue List', 'Persistée']);

  await store.boardRest(USER, 'DELETE', `/cards/${created.body.id}`, {});
  store.native = null;
  assert.deepEqual(store.boardSnapshot(USER).cards.map((c) => c.name), ['Bienvenue dans Blue List']);
});

storeTest('store: nothing but Power-Up settings is handed to the browser, never the board rows or the Google token', async () => {
  const newStore = await loadStoreClass();
  const { store } = newStore();
  store.boardSnapshot(USER);
  await store.connectGoogle({ refreshToken: 'REFRESH-SECRET', email: USER.email });
  await store.setValues('card:c1|shared', { cardPriority: { impact: 4 } });
  const everything = JSON.stringify([store.getAllBuckets(), store.changesSince(0), await store.connectionView()]);
  assert.ok(everything.includes('"impact":4'));
  assert.ok(!everything.includes('REFRESH-SECRET'), 'the refresh token stays in the store');
  assert.ok(!everything.includes('Bienvenue'), 'the board rows are served by the REST routes, not as plugin data');
});

storeTest('store: connecting Drive saves at once, the Sheet stays off until chosen', async () => {
  const newStore = await loadStoreClass();
  const { store, ctx } = newStore();
  assert.deepEqual(await store.connectionView(), { connected: false });
  await store.connectGoogle({ refreshToken: 'rt', email: USER.email });
  assert.ok(ctx.alarm <= Date.now(), 'the first save runs right away');
  let view = await store.connectionView();
  assert.equal(view.connected, true);
  assert.equal(view.pending, true);
  assert.equal(view.sheet.on, false);

  await store.configureGoogle({ sheet: true });
  view = await store.connectionView();
  assert.equal(view.sheet.on, true);
  // reconnecting (a new refresh token) keeps what the person already chose
  await store.connectGoogle({ refreshToken: 'rt-2', email: USER.email });
  assert.equal((await store.connectionView()).sheet.on, true);
  assert.equal(store.connection().refreshToken, 'rt-2');
  await assert.rejects(() => newStore().store.configureGoogle({ sheet: true }), /not_connected/);

  assert.equal(store.disconnectGoogle(), 'rt-2');
  assert.deepEqual(await store.connectionView(), { connected: false });
});

storeTest('store: every change schedules one save a moment later', async () => {
  const newStore = await loadStoreClass();
  const { store, ctx } = newStore();
  await store.setValues('card:c1|shared', { a: 1 });
  assert.equal(ctx.alarm, null, 'no connection: nothing to save to');

  await store.connectGoogle({ refreshToken: 'rt', email: USER.email });
  ctx.alarm = null;
  const before = Date.now();
  await store.setValues('card:c1|shared', { a: 2 });
  assert.ok(ctx.alarm >= before + 5 * 1000 && ctx.alarm <= before + 15 * 1000, 'about 10 seconds later');
  const first = ctx.alarm;
  await store.setValues('card:c1|shared', { a: 3 });
  assert.equal(ctx.alarm, first, 'a burst of edits is one save');

  // a change of the bookkeeping buckets is not a reason to save
  ctx.alarm = null;
  await store.setValues('meta', { importedAt: 'x' });
  assert.equal(ctx.alarm, null);
});

storeTest('store: a save writes through Google, records when it ran, and revoked access is remembered', async () => {
  const newStore = await loadStoreClass();
  const calls = [];
  const realFetch = global.fetch;
  global.fetch = async (url, init = {}) => {
    calls.push(`${init.method || 'GET'} ${String(url).split('?')[0]}`);
    if (String(url).includes('/token')) return new Response(JSON.stringify({ access_token: 'at' }), { status: 200 });
    return new Response(JSON.stringify({ id: 'file-1', webViewLink: 'https://drive.test/file-1' }), { status: 200 });
  };
  try {
    const { store } = newStore({ GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 's' });
    store.boardSnapshot(USER);
    await store.connectGoogle({ refreshToken: 'rt', email: USER.email });
    const view = await store.saveNow(USER);
    assert.equal(view.error, '');
    assert.equal(view.drive.url, 'https://drive.test/file-1');
    assert.ok(view.drive.savedAt);
    assert.equal(store.connection().drive.fileId, 'file-1');
    assert.ok(calls.some((c) => c.startsWith('POST https://www.googleapis.com/upload/drive/v3/files')));

    global.fetch = async () => new Response('{}', { status: 400 }); // Google no longer accepts the token
    const revoked = await store.saveNow(USER);
    assert.equal(revoked.error, 'revoked');
  } finally {
    global.fetch = realFetch;
  }
});

storeTest('store: the alarm saves, keeps retrying a failure, and stops once access is revoked', async () => {
  const newStore = await loadStoreClass();
  const realFetch = global.fetch;
  const realError = console.error;
  console.error = () => {};
  try {
    const { store, ctx } = newStore({ GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 's' });
    store.boardSnapshot(USER);
    await store.connectGoogle({ refreshToken: 'rt', email: USER.email });

    global.fetch = async () => new Response('boom', { status: 500 });
    ctx.alarm = null;
    await store.alarm();
    assert.equal(store.connection().error, 'failed');
    assert.ok(ctx.alarm > Date.now() + 30 * 1000, 'retry in about a minute');
    assert.equal(store.connection().tries, 1);

    store.saveConnection({ ...store.connection(), tries: 500 });
    ctx.alarm = null;
    await store.alarm();
    assert.ok(ctx.alarm > Date.now() + 50 * 60 * 1000 && ctx.alarm <= Date.now() + 61 * 60 * 1000, 'never gives up, at most hourly');

    global.fetch = async () => new Response('{}', { status: 401 });
    store.saveConnection({ ...store.connection(), error: '', tries: 0 });
    ctx.alarm = null;
    await store.alarm();
    assert.equal(store.connection().error, 'revoked');
    assert.equal(ctx.alarm, null);
  } finally {
    global.fetch = realFetch;
    console.error = realError;
  }
});

storeTest('store: a backup restores the board and the settings, and another account\'s backup is refused', async () => {
  const newStore = await loadStoreClass();
  const { store } = newStore();
  const listId = store.boardSnapshot(USER).lists[1].id;
  await store.boardRest(USER, 'POST', '/cards', { idList: listId, name: 'À garder' });
  await store.setValues('board:b|shared', { theme: 'dark' });
  const backup = JSON.parse(JSON.stringify(store.exportAccount(USER)));

  // later: the board is changed, then restored from the saved copy
  await store.boardRest(USER, 'POST', '/cards', { idList: listId, name: 'À perdre' });
  await store.setValues('board:b|shared', { theme: 'light' });
  await store.setValues('card:gone|shared', { x: 1 });
  await store.restoreAccount(USER, backup);
  assert.deepEqual(store.boardSnapshot(USER).cards.map((c) => c.name).sort(), ['Bienvenue dans Blue List', 'À garder']);
  assert.deepEqual(store.getAllBuckets(), { 'board:b|shared': { theme: 'dark' } });

  const other = JSON.parse(JSON.stringify(backup));
  other.state.board.id = 'bsomeoneelse';
  await assert.rejects(() => store.restoreAccount(USER, other), /backup_other_account/);
});

storeTest('store: Drive is asked for by default, never again after a no, and the Trello token stays on the server', async () => {
  const newStore = await loadStoreClass();
  const { store } = newStore();
  assert.equal(store.wantsDrive(), true);
  store.declineDrive();
  assert.equal(store.wantsDrive(), false);
  await store.connectGoogle({ refreshToken: 'rt', email: USER.email });
  assert.equal(store.wantsDrive(), false, 'already connected');
  store.disconnectGoogle();
  assert.equal(store.wantsDrive(), false, 'disconnecting is a no');

  store.saveTrelloLink({ token: 'secret-token', boardId: 'x', boardName: 'X', lists: {}, labels: {}, cards: { a: {} }, syncedAt: '', error: '' });
  await store.setValues('board:b|shared', { theme: 'dark' });
  const seen = JSON.stringify([store.trelloView(), store.getAllBuckets(), store.changesSince(0), store.exportAccount(USER)]);
  assert.ok(!seen.includes('secret-token'));
  assert.equal(store.unlinkTrello(), 'secret-token');
  assert.deepEqual(store.trelloView(), { linked: false });
});

storeTest('eraseAll empties the account and hands back the tokens to revoke', async () => {
  const newStore = await loadStoreClass();
  const { store, ctx } = newStore();
  const board = store.board(USER);
  board.rest('POST', '/cards', { name: 'secret plan', idList: board.snapshot().lists[0].id });
  store.flushBoard(board);
  store.connectCalendar({ refreshToken: 'cal-token', email: USER.email });
  ctx.alarm = 1;
  const tokens = await store.eraseAll({ keepDriveOff: true });
  assert.deepEqual(tokens, { google: ['cal-token'], trello: null });
  assert.equal(ctx.alarm, null);
  assert.equal(store.calendarConnection(), null);
  assert.ok(!JSON.stringify(store.boardSnapshot(USER)).includes('secret plan'));
  assert.equal(store.wantsDrive(), false);
});

storeTest('eraseAll marks the erase, and only deleting the account ends older sessions', async () => {
  const newStore = await loadStoreClass();
  const { store } = newStore();
  await store.eraseAll({ account: true });
  const first = store.erasedMarks();
  assert.ok(first.erasedAt > 0 && first.deletedAt > 0);
  await store.eraseAll();
  assert.equal(store.erasedMarks().deletedAt, first.deletedAt);
});
