'use strict';

// bluelist.io/app: the Trello-free board, the open Google sign-in, the optional Drive and Sheet saves, and the
// router that ties them together (run against an in-memory store, no Cloudflare and no Google).

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

const dir = path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'work');
const load = (file) => import(pathToFileURL(path.join(dir, file)).href);

const USER = { sub: '1234567890', email: 'Ada@Example.com', name: 'Ada Lovelace', picture: 'https://img.test/a.png' };
const ENV = { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'secret', SESSION_SECRET: 'shh' };

function idToken(claims) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'RS256' })}.${enc(claims)}.sig`;
}
const goodClaims = { iss: 'https://accounts.google.com', aud: 'cid', exp: Math.floor(Date.now() / 1000) + 600, nonce: 'n1', email: 'ada@example.com', email_verified: true, name: 'Ada', sub: USER.sub };

async function freshBoard() {
  const { NativeBoard, starterState } = await load('native.js');
  return new NativeBoard(starterState(USER));
}

/* ── the board ─────────────────────────────────────────────────────────── */

test('native: a new account gets an Inbox, three lists and a welcome card, with ids derived from the Google account', async () => {
  const { starterState, identityOf } = await load('native.js');
  const state = starterState(USER);
  assert.deepEqual(state.lists.map((l) => l.name), ['Inbox', 'À faire', 'En cours', 'Terminé']);
  assert.equal(state.cards.length, 1);
  assert.equal(state.cards[0].idList, state.lists[0].id, 'the welcome card waits in the Inbox');
  const { memberId, boardId } = identityOf(USER);
  assert.equal(state.board.id, boardId);
  assert.equal(state.members[0].id, memberId);
  assert.equal(state.members[0].initials, 'AL');
  assert.notEqual(identityOf({ sub: 'other' }).boardId, boardId);
});

test('native: a card is created, moved, completed, labelled and deleted through the Trello REST routes', async () => {
  const board = await freshBoard();
  const [, todo, doing] = board.state.lists;
  const created = board.rest('POST', '/cards', { idList: todo.id, name: 'Écrire le rapport', due: '2026-12-31T17:00:00Z' });
  assert.equal(created.status, 200);
  assert.equal(created.body.idShort, 2);
  assert.equal(created.body.due, '2026-12-31T17:00:00.000Z');
  const id = created.body.id;

  assert.equal(board.rest('PUT', `/cards/${id}`, { idList: doing.id, pos: 'top' }).body.idList, doing.id);
  assert.equal(board.rest('PUT', `/cards/${id}`, { dueComplete: 'true' }).body.dueComplete, true);
  assert.equal(board.rest('PUT', `/cards/${id}`, { due: 'null' }).body.due, null);

  const label = board.rest('POST', '/labels', { name: 'Urgent', color: 'red' }).body;
  board.rest('POST', `/cards/${id}/idLabels`, { value: label.id });
  assert.deepEqual(board.rest('GET', `/cards/${id}`, {}).body.labels.map((l) => l.name), ['Urgent']);
  board.rest('DELETE', `/labels/${label.id}`, {});
  assert.deepEqual(board.rest('GET', `/cards/${id}`, {}).body.idLabels, []);

  assert.equal(board.rest('DELETE', `/cards/${id}`, {}).status, 200);
  assert.equal(board.rest('GET', `/cards/${id}`, {}).status, 404);
});

test('native: bad input is refused the way Trello refuses it', async () => {
  const board = await freshBoard();
  assert.equal(board.rest('POST', '/cards', { idList: 'nope', name: 'x' }).status, 400);
  const [, todo] = board.state.lists;
  assert.equal(board.rest('POST', '/cards', { idList: todo.id, name: 'x', due: 'not a date' }).status, 400);
  assert.equal(board.rest('POST', '/cards', { idList: todo.id, name: 'x', desc: 'a'.repeat(16385) }).status, 400);
  assert.equal(board.rest('PUT', '/cards/missing', { name: 'y' }).status, 404);
  assert.equal(board.rest('GET', '/nonsense', {}).status, 404);
});

test('native: the number of cards, lists and labels is capped per account', async () => {
  const { LIMITS } = await load('native.js');
  const board = await freshBoard();
  const [todo] = board.state.lists;
  board.state.cards.length = 0;
  for (let i = 0; i < LIMITS.cards; i += 1) board.state.cards.push({ id: `c${i}`, idShort: i + 1, name: '', desc: '', idList: todo.id, pos: i, closed: false, idMembers: [], idLabels: [], customFieldItems: [] });
  assert.equal(board.rest('POST', '/cards', { idList: todo.id, name: 'one too many' }).status, 400);
});

test('native: the snapshot feeds the same readers /work uses, so the views see lists, cards and the member', async () => {
  const { normalizeSnapshot, readFromSnapshot } = await load('model.js');
  const board = await freshBoard();
  const snap = normalizeSnapshot(board.snapshot());
  assert.deepEqual(readFromSnapshot(snap, 'lists', ['name'], {}).map((l) => l.name), ['Inbox', 'À faire', 'En cours', 'Terminé']);
  const cards = readFromSnapshot(snap, 'cards', ['name', 'idList', 'idMembers'], {});
  assert.equal(cards[0].name, 'Bienvenue dans Blue List');
  assert.deepEqual(cards[0].idMembers, [board.me().id]);
  assert.equal(readFromSnapshot(snap, 'board', ['name'], {}).name, 'Mes tâches');
});

test('native: only the rows an operation changed are reported for storage', async () => {
  const board = await freshBoard();
  const [todo] = board.state.lists;
  const welcome = board.state.cards[0];
  board.takeChanges();
  board.rest('PUT', `/cards/${welcome.id}`, { name: 'Renommée' });
  let changes = board.takeChanges();
  assert.deepEqual(changes.cards.map((c) => c.id), [welcome.id]);
  assert.equal(changes.meta, false);
  const created = board.rest('POST', '/cards', { idList: todo.id, name: 'Nouvelle' }).body;
  board.rest('DELETE', `/cards/${created.id}`, {});
  changes = board.takeChanges();
  assert.deepEqual(changes.removed, [created.id]);
  assert.equal(changes.cards.length, 0);
  assert.equal(changes.meta, true);
});

/* ── sign-in ───────────────────────────────────────────────────────────── */

test('auth: the open app accepts any verified Google account and needs no allowlist', async () => {
  const { OPEN_APP, WORK_APP, isConfigured, sessionFromIdToken, NotAllowedError } = await load('auth.js');
  assert.equal(isConfigured(ENV, OPEN_APP), true);
  assert.equal(isConfigured(ENV, WORK_APP), false, 'the allowlisted apps still need their list');
  const session = sessionFromIdToken(ENV, idToken(goodClaims), 'n1', Date.now(), OPEN_APP);
  assert.equal(session.email, 'ada@example.com');
  assert.equal(session.sub, USER.sub);
  assert.throws(() => sessionFromIdToken(ENV, idToken(goodClaims), 'n1', Date.now(), WORK_APP), NotAllowedError);
  assert.throws(() => sessionFromIdToken(ENV, idToken({ ...goodClaims, sub: undefined }), 'n1', Date.now(), OPEN_APP), /account id/);
  assert.throws(() => sessionFromIdToken(ENV, idToken({ ...goodClaims, email_verified: false }), 'n1', Date.now(), OPEN_APP), /verified/);
});

test('auth: a session of the open app needs an account id and is scoped to /app', async () => {
  const { OPEN_APP, readSession, sessionCookie } = await load('auth.js');
  const { signJwt } = await load('jwt.js');
  assert.match(sessionCookie('tok', 'https://bluelist.io/app/x', undefined, OPEN_APP), /app_session=tok; Path=\/app; HttpOnly/);
  const withSub = await signJwt({ email: 'a@b.c', sub: 's1' }, ENV.SESSION_SECRET, 60);
  const noSub = await signJwt({ email: 'a@b.c' }, ENV.SESSION_SECRET, 60);
  const request = (token) => new Request('https://bluelist.io/app/api/me', { headers: { cookie: `app_session=${token}` } });
  assert.equal((await readSession(request(withSub), ENV, OPEN_APP)).sub, 's1');
  assert.equal(await readSession(request(noSub), ENV, OPEN_APP), null);
  assert.equal(await readSession(new Request('https://bluelist.io/app/api/me'), ENV, OPEN_APP), null);
});

test('auth: the local dev user works on localhost only', async () => {
  const { OPEN_APP, readSession } = await load('auth.js');
  const env = { ...ENV, WORK_DEV_USER: 'dev@local.test' };
  assert.equal((await readSession(new Request('http://localhost:8787/app/api/me'), env, OPEN_APP)).email, 'dev@local.test');
  assert.equal(await readSession(new Request('https://bluelist.io/app/api/me'), env, OPEN_APP), null);
});

test('auth: the Drive connect asks only for drive.file, offline, and is pinned to the signed-in account', async () => {
  const { OPEN_APP, DRIVE_SCOPE, startGoogleSignIn, readCallbackState, finishGoogleConnect } = await load('auth.js');
  const plain = new URL(await startGoogleSignIn(ENV, 'https://bluelist.io/app/api/auth/google', OPEN_APP));
  assert.equal(plain.searchParams.get('scope'), 'openid email profile');
  assert.equal(plain.searchParams.get('access_type'), null);

  const connectUrl = new URL(await startGoogleSignIn(ENV, 'https://bluelist.io/app/api/auth/google/connect', OPEN_APP, { sub: USER.sub, email: 'ada@example.com' }));
  assert.equal(connectUrl.searchParams.get('scope'), `openid email ${DRIVE_SCOPE}`);
  assert.equal(connectUrl.searchParams.get('access_type'), 'offline');
  assert.equal(connectUrl.searchParams.get('redirect_uri'), 'https://bluelist.io/app/api/auth/google/callback');

  const callback = `https://bluelist.io/app/api/auth/google/callback?code=abc&state=${encodeURIComponent(connectUrl.searchParams.get('state'))}`;
  const state = await readCallbackState(ENV, callback);
  assert.equal(state.purpose, 'connect');
  assert.equal(state.sub, USER.sub);

  const realFetch = global.fetch;
  try {
    const tokens = (claims) => ({ id_token: idToken({ ...goodClaims, nonce: state.nonce, ...claims }), refresh_token: 'rt-1', scope: `openid email ${DRIVE_SCOPE}` });
    global.fetch = async () => new Response(JSON.stringify(tokens({})), { status: 200 });
    const granted = await finishGoogleConnect(ENV, callback, OPEN_APP, state);
    assert.equal(granted.refreshToken, 'rt-1');
    global.fetch = async () => new Response(JSON.stringify(tokens({ sub: 'someone-else' })), { status: 200 });
    await assert.rejects(() => finishGoogleConnect(ENV, callback, OPEN_APP, state), /another account/);
    global.fetch = async () => new Response(JSON.stringify({ ...tokens({}), refresh_token: undefined }), { status: 200 });
    await assert.rejects(() => finishGoogleConnect(ENV, callback, OPEN_APP, state), /refresh token/);
  } finally {
    global.fetch = realFetch;
  }
});

/* ── Drive and Sheet saves ─────────────────────────────────────────────── */

test('google: the Sheet is plain CSV, quoted, with no cell that a spreadsheet could run as a formula', async () => {
  const { csvLine, safeCell, sheetCsv } = await load('google.js');
  assert.equal(csvLine(['a', 'b,c', 'say "hi"', 'line\nbreak']), 'a,"b,c","say ""hi""","line\nbreak"');
  assert.equal(safeCell('=HYPERLINK("http://evil")'), `'=HYPERLINK("http://evil")`);
  assert.equal(safeCell('+1'), "'+1");
  assert.equal(safeCell('normal'), 'normal');
  assert.equal(safeCell(0), '0');

  const board = await freshBoard();
  const [, todo] = board.state.lists;
  const card = board.rest('POST', '/cards', { idList: todo.id, name: '=cmd|calc', due: '2026-12-31T17:00:00Z' }).body;
  const csv = sheetCsv(board.state, { [`card:${card.id}|shared`]: { cardPriority: { impact: 8, ease: 5 }, cardCompletion: { progress: 40 } } });
  const lines = csv.split('\r\n');
  assert.match(lines[0], /^Titre,Liste,/);
  assert.equal(lines.length, 3);
  const row = lines.find((line) => line.includes(card.id));
  assert.match(row, /^'=cmd\|calc,À faire,2026-12-31,,,,8,5,40,,/);
});

test('google: the Sheet uses Lexend, freezes the header and keeps only the used rows and columns', async () => {
  const { sheetStyle, SHEET_HEADERS } = await load('google.js');
  const requests = sheetStyle(7, 6);
  const grid = requests[0].updateSheetProperties.properties.gridProperties;
  assert.deepEqual(grid, { rowCount: 6, columnCount: SHEET_HEADERS.length, frozenRowCount: 1 });
  assert.equal(requests[1].repeatCell.cell.userEnteredFormat.textFormat.fontFamily, 'Lexend');
  assert.equal(sheetStyle(7, 1)[0].updateSheetProperties.properties.gridProperties.rowCount, 2);
});

test('google: a backup holds the board and the settings and reads back; anything else is refused', async () => {
  const { backupDocument, parseBackup } = await load('google.js');
  const board = await freshBoard();
  const doc = backupDocument({ state: board.state, buckets: { 'board:b|shared': { a: 1 } }, savedAt: '2026-12-16T10:00:00Z' });
  const back = parseBackup(JSON.stringify(doc));
  assert.equal(back.state.cards[0].name, 'Bienvenue dans Blue List');
  assert.deepEqual(back.buckets, { 'board:b|shared': { a: 1 } });
  assert.throws(() => parseBackup('nope'), /not_a_backup/);
  assert.throws(() => parseBackup(JSON.stringify({ format: 'other', state: {} })), /not_a_backup/);
  assert.throws(() => parseBackup(JSON.stringify({ ...doc, version: 9 })), /backup_version/);
});

/** A fake Google: records every call and answers like the token endpoint and Drive. */
function fakeGoogle({ existing = new Set(), refreshStatus = 200 } = {}) {
  const calls = [];
  let next = 1;
  const fetchImpl = async (url, init = {}) => {
    const text = typeof init.body === 'string' ? init.body : init.body instanceof Blob ? await init.body.text() : init.body ? String(init.body) : '';
    calls.push({ url: String(url), method: init.method || 'GET', body: text, headers: init.headers || {} });
    if (String(url).includes('oauth2.googleapis.com/token')) return new Response(JSON.stringify({ access_token: 'at-1' }), { status: refreshStatus });
    if (String(url).includes('sheets.googleapis.com')) return new Response(JSON.stringify({ sheets: [{ properties: { sheetId: 0 } }] }), { status: 200 });
    const method = init.method || 'GET';
    if (method === 'PATCH' || (method === 'GET' && String(url).includes('/drive/v3/files/'))) {
      const id = decodeURIComponent(String(url).split('/files/')[1].split('?')[0]);
      if (!existing.has(id)) return new Response('{}', { status: 404 });
      return new Response(JSON.stringify({ id, webViewLink: `https://drive.test/${id}` }), { status: 200 });
    }
    const id = `f${next++}`;
    existing.add(id);
    return new Response(JSON.stringify({ id, webViewLink: `https://drive.test/${id}` }), { status: 200 });
  };
  return { fetchImpl, calls, existing };
}

/** Runs a save and keeps what it returned, as the store does. */
async function saveOnce(google, connection, input, now) {
  const { runSaves } = await load('google.js');
  const { more, ...pieces } = await runSaves(ENV, connection, input, google.fetchImpl, now);
  return { connection: { ...connection, ...pieces }, more };
}

const uploads = (calls) => calls.filter((c) => c.url.includes('uploadType=multipart')).map((c) => /"name":"([^"]+)"/.exec(c.body)[1]);

test('google: a save fills a folder, later saves send only what changed, a deleted folder is made again', async () => {
  const { SHEET_NAME, BACKUP_NAME } = await load('google.js');
  const board = await freshBoard();
  const card = board.state.cards[0];
  card.desc = 'Photo : data:image/png;base64,aGVsbG8=';
  const input = { state: board.state, buckets: {} };
  const google = fakeGoogle();

  const first = await saveOnce(google, { refreshToken: 'rt', drive: { on: true }, sheet: { on: true } }, input, new Date('2026-12-16T10:00:00Z'));
  const names = uploads(google.calls);
  assert.deepEqual(names.slice(0, 3), [BACKUP_NAME, SHEET_NAME, 'LISEZ-MOI.md']);
  assert.ok(names.some((n) => n.startsWith('Bienvenue dans Blue List (') && n.endsWith('.md')), 'one file per card');
  assert.ok(names.some((n) => n.endsWith('.png')), 'the pasted picture is a real file');
  const styled = google.calls.find((c) => c.url.includes('sheets.googleapis.com') && c.url.endsWith(':batchUpdate'));
  assert.ok(styled, 'the saved Sheet is formatted');
  assert.equal(first.connection.sheet.savedAt, '2026-12-16T10:00:00.000Z');

  google.calls.length = 0;
  const second = await saveOnce(google, first.connection, input);
  assert.deepEqual(uploads(google.calls), [], 'nothing new to create');
  assert.equal(google.calls.filter((c) => c.url.includes('/upload/')).length, 2, 'only the full copy and the Sheet are rewritten');

  google.calls.length = 0;
  card.closed = true;
  await saveOnce(google, second.connection, input);
  assert.ok(google.calls.some((c) => c.method === 'PATCH' && c.body === '{"trashed":true}'), 'the file of a removed card goes to the trash');

  google.existing.clear();
  const third = await saveOnce(google, second.connection, input);
  assert.notEqual(third.connection.drive.folderId, first.connection.drive.folderId, 'the person deleted it in Drive: it is created again');
  assert.notEqual(third.connection.drive.fileId, first.connection.drive.fileId);
});

test('google: a large board is sent over several runs', async () => {
  const board = await freshBoard();
  const card = board.state.cards[0];
  board.state.cards = Array.from({ length: 45 }, (_, i) => ({ ...card, id: `card${String(i).padStart(6, '0')}` }));
  const input = { state: board.state, buckets: {} };
  const google = fakeGoogle();
  const first = await saveOnce(google, { refreshToken: 'rt', drive: { on: true } }, input);
  assert.equal(first.more, true);
  const second = await saveOnce(google, first.connection, input);
  assert.equal(second.more, undefined);
  assert.equal(uploads(google.calls).filter((n) => n.endsWith('.md')).length, 46);
});

test('google: a save that is switched off writes nothing, and revoked access is told apart from a failure', async () => {
  const { runSaves, GoogleAccessError } = await load('google.js');
  const board = await freshBoard();
  const input = { state: board.state, buckets: {} };
  const google = fakeGoogle();
  assert.deepEqual(await runSaves(ENV, { refreshToken: 'rt', drive: { on: false }, sheet: { on: false } }, input, google.fetchImpl), {});
  assert.equal(google.calls.filter((c) => !c.url.includes('/token')).length, 0);
  const revoked = fakeGoogle({ refreshStatus: 400 });
  await assert.rejects(() => runSaves(ENV, { refreshToken: 'rt', drive: { on: true } }, input, revoked.fetchImpl), GoogleAccessError);
});

/* ── the router, against an in-memory store ─────────────────────────────── */

/** The parts of the Durable Object the router calls, on a real NativeBoard and plain maps. */
async function memoryStore() {
  const { NativeBoard, starterState } = await load('native.js');
  const buckets = new Map();
  let board = null;
  const store = {
    board: (user) => (board = board || new NativeBoard(starterState(user))),
    boardMember: (user) => store.board(user).me(),
    boardSnapshot: (user) => store.board(user).snapshot(),
    async boardRest(user, method, pathname, params) {
      const b = store.board(user);
      const out = b.rest(method, pathname, params);
      b.takeChanges();
      return out;
    },
    exportAccount: (user) => ({ state: store.board(user).state, buckets: Object.fromEntries(buckets) }),
    connectionView: () => ({ connected: false }),
    async setValues(bucket, values) {
      const current = buckets.get(bucket) || {};
      for (const [k, v] of Object.entries(values)) (v == null ? delete current[k] : (current[k] = v));
      buckets.set(bucket, current);
      return Date.now();
    },
    getValue: (bucket, key) => ((buckets.get(bucket) || {})[key] ?? null),
    getBucket: (bucket) => buckets.get(bucket) || {},
    getAllBuckets: () => Object.fromEntries(buckets),
    marks: {},
    erasedMarks: () => store.marks,
  };
  return store;
}

async function appEnv(store) {
  const names = [];
  return { env: { ...ENV, WORK_STORE: { idFromName: (name) => (names.push(name), name), get: () => store }, WORK_ASSETS_ORIGIN: 'https://assets.test' }, names };
}

async function signedInCookie() {
  const { signJwt } = await load('jwt.js');
  const token = await signJwt({ email: 'ada@example.com', name: 'Ada', sub: USER.sub }, ENV.SESSION_SECRET, 600);
  return `app_session=${encodeURIComponent(token)}`;
}

test('app: the sign-in link goes to Google, or to the board when already signed in', async () => {
  const { handleWork } = await load('index.js');
  const { env } = await appEnv(await memoryStore());
  const url = 'https://bluelist.io/app/api/auth/google';
  const visitor = await handleWork(new Request(url), env, {}, null);
  assert.equal(new URL(visitor.headers.get('location')).host, 'accounts.google.com');
  const member = await handleWork(new Request(url, { headers: { cookie: await signedInCookie() } }), env, {}, null);
  assert.equal(member.headers.get('location'), '/app/dashboard');
  const phone = await handleWork(new Request(url, { headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Mobile/15E148', cookie: await signedInCookie() } }), env, {}, null);
  assert.equal(phone.headers.get('location'), '/app/notes');
});

test('app: a visitor sees the Google sign-in, with no allowlist message', async () => {
  const { handleWork } = await load('index.js');
  const { env } = await appEnv(await memoryStore());
  const page = await handleWork(new Request('https://bluelist.io/app/'), env, {}, null);
  assert.equal(page.status, 401);
  const html = await page.text();
  assert.match(html, /href="\/app\/api\/auth\/google"/);
  assert.match(html, /<title>Blue List · Connexion<\/title>/);
  assert.equal((await handleWork(new Request('https://bluelist.io/app/api/rpc', { method: 'POST', body: '{}' }), env, {}, null)).status, 401);
  const start = await handleWork(new Request('https://bluelist.io/app/api/auth/google'), env, {}, null);
  assert.equal(start.status, 302);
  assert.match(start.headers.get('location'), /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/);
  assert.match(start.headers.get('location'), /redirect_uri=https%3A%2F%2Fbluelist\.io%2Fapp%2Fapi%2Fauth%2Fgoogle%2Fcallback/);
});

test('app: a signed-in person works on a board of their own, keyed by their Google account', async () => {
  const { handleWork } = await load('index.js');
  const store = await memoryStore();
  const { env, names } = await appEnv(store);
  const headers = { cookie: await signedInCookie(), origin: 'https://bluelist.io', host: 'bluelist.io', 'content-type': 'application/json' };
  const call = (route, init = {}) => handleWork(new Request(`https://bluelist.io/app/api/${route}`, { headers, ...init }), env, {}, null);

  const lists = await (await call('rpc', { method: 'POST', body: JSON.stringify({ method: 'lists', args: ['name'], ctx: {} }) })).json();
  assert.deepEqual(lists.result.map((l) => l.name), ['Inbox', 'À faire', 'En cours', 'Terminé']);
  assert.ok(names.every((n) => n === `app:${USER.sub}`), 'one store per account');

  const todoId = store.board(USER).state.lists[0].id;
  const created = await (await call(`trello/1/cards?idList=${todoId}&name=${encodeURIComponent('Ma tâche')}&key=k&token=t`, { method: 'POST' })).json();
  assert.equal(created.name, 'Ma tâche');
  const cards = await (await call('rpc', { method: 'POST', body: JSON.stringify({ method: 'cards', args: ['name'], ctx: {} }) })).json();
  assert.deepEqual(cards.result.map((c) => c.name).sort(), ['Bienvenue dans Blue List', 'Ma tâche']);

  const put = await call(`trello/1/cards/${created.id}`, { method: 'PUT', body: JSON.stringify({ name: 'Renommée', dueComplete: true }) });
  assert.equal((await put.json()).dueComplete, true);
  assert.equal((await call('trello/1/tokens/x')).status, 403, 'token routes stay closed');

  // plugin data (score, status...) is kept per account, and the member id comes from the board
  const me = store.boardMember(USER).id;
  await call('rpc', { method: 'POST', body: JSON.stringify({ method: 'set', args: ['card', 'shared', { cardPriority: { impact: 7 } }], ctx: { card: created.id, board: 'x', member: 'y' } }) });
  const data = await (await call('data')).json();
  assert.deepEqual(data.buckets[`card:${created.id}|shared`], { cardPriority: { impact: 7 } });
  assert.ok(me.startsWith('u'));

  const exported = await call('export');
  assert.match(exported.headers.get('content-disposition'), /attachment; filename="blue-list-\d{4}-\d{2}-\d{2}\.json"/);
  const doc = await exported.json();
  assert.equal(doc.format, 'blue-list-backup');
  assert.equal(doc.state.cards.length, 2);
});

test('app: a write from another site is refused, and sign out clears the cookie', async () => {
  const { handleWork } = await load('index.js');
  const { env } = await appEnv(await memoryStore());
  const cookie = await signedInCookie();
  const evil = await handleWork(new Request('https://bluelist.io/app/api/rpc', { method: 'POST', headers: { cookie, origin: 'https://evil.test', host: 'bluelist.io' }, body: '{}' }), env, {}, null);
  assert.equal(evil.status, 403);
  const out = await handleWork(new Request('https://bluelist.io/app/api/auth/logout', { method: 'POST', headers: { cookie, origin: 'https://bluelist.io', host: 'bluelist.io' } }), env, {}, null);
  assert.equal(out.status, 200);
  assert.match(out.headers.get('set-cookie'), /app_session=; Path=\/app; HttpOnly; SameSite=Lax; Max-Age=0/);
});

test('app: a page gets the stand-in SDK and the signed-in identity, without the account id', async () => {
  const { handleWork } = await load('index.js');
  const { env } = await appEnv(await memoryStore());
  const realFetch = global.fetch;
  global.fetch = async () => new Response('<head><script src="https://p.trellocdn.com/power-up.min.js"></script></head><body>dashboard</body>', { status: 200, headers: { 'content-type': 'text/html' } });
  try {
    const res = await handleWork(new Request('https://bluelist.io/app/dashboard', { headers: { cookie: await signedInCookie() } }), env, {}, null);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /<script src="\/app\/sdk\.js"><\/script>/);
    const config = JSON.parse(/window\.__WORK__=(\{.*?\});<\/script>/.exec(html)[1]);
    assert.equal(config.app, 'app');
    assert.equal(config.user.email, 'ada@example.com');
    assert.equal(config.user.sub, undefined);
    assert.ok(config.board.startsWith('b'));
  } finally {
    global.fetch = realFetch;
  }
});

test('app: the open app reads the site files over the SITE binding, and falls back to the public site if it is missing', async () => {
  const { handleWork } = await load('index.js');
  const { env } = await appEnv(await memoryStore());
  const asked = [];
  const site = { fetch: async (url) => (asked.push(String(url)), new Response('<head></head><body>from binding</body>', { status: 200, headers: { 'content-type': 'text/html' } })) };
  const realFetch = global.fetch;
  global.fetch = async () => {
    throw new Error('the public site must not be fetched by the open app');
  };
  try {
    const res = await handleWork(new Request('https://bluelist.io/app/table', { headers: { cookie: await signedInCookie() } }), { ...env, SITE: site }, {}, null);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /from binding/);
    assert.deepEqual(asked, ['https://assets.test/table.html']);

    // a broken binding falls back to the public site instead of failing the page
    global.fetch = async () => new Response('<head></head><body>from the network</body>', { status: 200, headers: { 'content-type': 'text/html' } });
    const broken = { fetch: async () => { throw new Error('no such worker'); } };
    const fallback = await handleWork(new Request('https://bluelist.io/app/table', { headers: { cookie: await signedInCookie() } }), { ...env, SITE: broken }, {}, null);
    assert.match(await fallback.text(), /from the network/);
    const unreachable = { fetch: async () => new Response('', { status: 503 }) };
    const fallback503 = await handleWork(new Request('https://bluelist.io/app/table', { headers: { cookie: await signedInCookie() } }), { ...env, SITE: unreachable }, {}, null);
    assert.match(await fallback503.text(), /from the network/);

  } finally {
    global.fetch = realFetch;
  }
});

test('app: the home marked in the side panel wins over the default landing page', async () => {
  const { homeView } = await load('app.js');
  const ask = (cookie) => homeView(new Request('https://bluelist.io/app/api/auth/google', { headers: { cookie } }));
  assert.equal(ask('a=1; bl_home=kanban'), 'kanban');
  assert.equal(ask('bl_home=dashboard?section=triage'), 'dashboard?section=triage');
  assert.equal(ask('bl_home=//evil.example'), 'dashboard');
});

test('app: a session opened before the account was deleted is refused everywhere, a new one works', async () => {
  const { handleWork } = await load('index.js');
  const store = await memoryStore();
  const { env } = await appEnv(store);
  const headers = { cookie: await signedInCookie() };
  const call = (route) => handleWork(new Request(`https://bluelist.io/app/${route}`, { headers }), env, {}, null);
  store.marks = { deletedAt: Math.floor(Date.now() / 1000) + 5 };

  const api = await call('api/me');
  assert.equal(api.status, 409);
  assert.equal(api.headers.get('x-account-changed'), '1');
  assert.equal((await call('dashboard')).status, 401);

  store.marks = { deletedAt: Math.floor(Date.now() / 1000) - 5 };
  const fresh = await appEnv(store);
  assert.equal((await handleWork(new Request('https://bluelist.io/app/api/me', { headers }), fresh.env, {}, null)).status, 200);
});

test('native: a new card id carries its creation time like a Trello id, so Statistics can date it', async () => {
  const { newCardId } = await load('native.js');
  const { createdAt } = (() => { require('./helpers/load').loadComponent('statistics/statistics-model.js'); return global.StatisticsModel; })();
  const now = Date.now();
  const id = newCardId();
  assert.match(id, /^[0-9a-f]{24}$/);
  assert.ok(Math.abs(createdAt(id) - now) < 5000);
  const old = now - 10 * 86400000;
  assert.ok(Math.abs(createdAt(newCardId(old)) - old) < 1000);
  assert.ok(createdAt(newCardId(now + 9e9)) <= now + 1000); // never in the future
});
