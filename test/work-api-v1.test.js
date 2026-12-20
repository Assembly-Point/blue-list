'use strict';

// The public API (/<app>/api/v1): keys, task reads and writes, against the open app's own board (NativeBoard) kept
// in a fake Durable Object, so the whole request path runs without Cloudflare or Trello.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

const dir = path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'work');
const load = (f) => import(pathToFileURL(path.join(dir, f)).href);

const USER = { email: 'me@example.com', name: 'Me', sub: '1234567890' };
const APP = { name: 'app', prefix: '/app', open: true };
const ORIGIN = 'https://bluelist.io';

/** One fake store per name, holding plain buckets and a NativeBoard, like WorkStore does. */
async function fakeEnv() {
  const { NativeBoard, starterState } = await load('native.js');
  const stores = new Map();
  const make = () => {
    const kv = new Map();
    let board = null;
    const native = (user) => (board = board || new NativeBoard(starterState(user)));
    return {
      kv,
      getValue: async (bucket, key) => (kv.has(bucket) && key in kv.get(bucket) ? kv.get(bucket)[key] : null),
      getBucket: async (bucket) => ({ ...(kv.get(bucket) || {}) }),
      setValues: async (bucket, values) => {
        const row = kv.get(bucket) || {};
        for (const [k, v] of Object.entries(values)) {
          if (v === null) delete row[k];
          else row[k] = JSON.parse(JSON.stringify(v));
        }
        kv.set(bucket, row);
      },
      boardSnapshot: async (user) => native(user).snapshot(),
      boardRest: async (user, method, p, params) => {
        const out = native(user).rest(method, p, params);
        native(user).takeChanges();
        return out;
      },
    };
  };
  const WORK_STORE = {
    idFromName: (name) => name,
    get: (name) => {
      if (!stores.has(name)) stores.set(name, make());
      return stores.get(name);
    },
  };
  return { env: { WORK_STORE, APP_NAME: 'app', WORK_ALLOWED_EMAILS: 'me@example.com' }, stores };
}

async function call(env, method, route, { body, bearer, origin, user = USER } = {}) {
  const { handleV1 } = await load('api-v1.js');
  const { accountEnv } = await load('index.js');
  const headers = {};
  if (bearer) headers.authorization = `Bearer ${bearer}`;
  if (body) headers['content-type'] = 'application/json';
  if (origin) headers.origin = origin;
  const request = new Request(`${ORIGIN}/app/api/v1${route}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const res = await handleV1(request, env, new URL(request.url), APP, {
    origin: ORIGIN,
    session: async () => user,
    sameSite: () => origin === ORIGIN,
    envFor: (u) => accountEnv(env, u),
  });
  const type = res.headers.get('content-type') || '';
  return { status: res.status, body: type.includes('json') ? await res.json() : await res.text() };
}

test('api v1: keys parse only in our format, and the account part is the Google id', async () => {
  const { parseKey, formatKey, accountPart } = await load('api-v1-model.js');
  const key = formatKey('app', '1234', 'a'.repeat(40));
  assert.deepEqual(parseKey(key), { app: 'app', account: '1234', secret: 'a'.repeat(40) });
  assert.equal(parseKey('bl_app_1234_short'), null);
  assert.equal(parseKey('sk-something'), null);
  assert.equal(accountPart('work', USER), 'main');
  assert.equal(accountPart('app', { sub: 'ab:c/1' }), 'abc1');
});

test('api v1: no key or a wrong key is refused; the schema is public', async () => {
  const { env } = await fakeEnv();
  assert.equal((await call(env, 'GET', '/tasks')).status, 401);
  assert.equal((await call(env, 'GET', '/tasks', { bearer: 'bl_app_1234567890_' + 'x'.repeat(40) })).status, 401);
  const schema = await call(env, 'GET', '/openapi.json');
  assert.equal(schema.status, 200);
  assert.equal(schema.body.servers[0].url, 'https://bluelist.io/app/api/v1');
  const ids = Object.values(schema.body.paths).flatMap((p) => Object.values(p).map((op) => op.operationId).filter(Boolean));
  assert.deepEqual(ids.sort(), ['createTask', 'getBoard', 'getTask', 'searchTasks', 'updateTask']);
});

test('api v1: a key is created only from this site, works, and a new one replaces it', async () => {
  const { env, stores } = await fakeEnv();
  assert.equal((await call(env, 'POST', '/key', { body: {}, origin: 'https://evil.test' })).status, 403);
  const first = (await call(env, 'POST', '/key', { body: {}, origin: ORIGIN })).body.key;
  assert.match(first, /^bl_app_1234567890_[A-Za-z0-9]{40}$/);
  // Only the hash is stored.
  assert.ok(!JSON.stringify([...stores.get('app:1234567890').kv]).includes(first.split('_').pop()));
  assert.equal((await call(env, 'GET', '/board', { bearer: first })).status, 200);
  const second = (await call(env, 'POST', '/key', { body: {}, origin: ORIGIN })).body.key;
  assert.equal((await call(env, 'GET', '/board', { bearer: first })).status, 401);
  assert.equal((await call(env, 'GET', '/board', { bearer: second })).status, 200);
  await call(env, 'DELETE', '/key', { origin: ORIGIN });
  assert.equal((await call(env, 'GET', '/board', { bearer: second })).status, 401);
});

test('api v1: create, search, update and archive a task on the account board', async () => {
  const { env } = await fakeEnv();
  const key = (await call(env, 'POST', '/key', { body: {}, origin: ORIGIN })).body.key;
  const board = (await call(env, 'GET', '/board', { bearer: key })).body;
  assert.deepEqual(board.lists.map((l) => l.name), ['Inbox', 'À faire', 'En cours', 'Terminé']);

  const created = await call(env, 'POST', '/tasks', { bearer: key, body: { name: 'Acheter du lait', due: '2026-12-19', labels: ['Nope'] } });
  assert.equal(created.status, 201);
  assert.equal(created.body.task.list, 'Inbox');
  assert.equal(created.body.task.due, '2026-12-19T12:00:00.000Z');
  assert.match(created.body.warnings[0], /unknown label "Nope"/);
  const id = created.body.task.id;

  assert.equal((await call(env, 'POST', '/tasks', { bearer: key, body: { description: 'no name' } })).status, 400);

  const found = (await call(env, 'GET', '/tasks?q=LAIT', { bearer: key })).body;
  assert.deepEqual(found.tasks.map((t) => t.name), ['Acheter du lait']);

  const moved = await call(env, 'PATCH', `/tasks/${id}`, { bearer: key, body: { list: 'termine', appendNote: 'Pris 2 litres.', due: null } });
  assert.equal(moved.status, 200);
  assert.equal(moved.body.task.list, 'Terminé');
  assert.equal(moved.body.task.done, true);
  assert.equal(moved.body.task.due, null);
  assert.equal(moved.body.task.description, 'Pris 2 litres.');

  assert.match((await call(env, 'PATCH', `/tasks/${id}`, { bearer: key, body: { list: 'Nulle part' } })).body.error, /no list named/);

  const left = (await call(env, 'GET', '/tasks?done=false', { bearer: key })).body.tasks.map((t) => t.name);
  assert.ok(!left.includes('Acheter du lait'));

  await call(env, 'PATCH', `/tasks/${id}`, { bearer: key, body: { archived: true } });
  const got = await call(env, 'GET', `/tasks/${id}`, { bearer: key });
  assert.equal(got.body.task.archived, true);
  assert.ok(!(await call(env, 'GET', '/tasks', { bearer: key })).body.tasks.some((t) => t.id === id));
  assert.equal((await call(env, 'GET', '/tasks/000000000000000000000000', { bearer: key })).status, 404);
});

test('api v1: a /work key is cut when its address leaves the allowed list', async () => {
  const { env } = await fakeEnv();
  const { issueKey, userOfKey } = await load('api-v1-keys.js');
  const key = await issueKey(env, 'work', USER);
  assert.match(key, /^bl_work_main_/);
  assert.equal((await userOfKey(env, 'work', key)).email, USER.email);
  assert.equal(await userOfKey(env, 'life', key), null);
  assert.equal(await userOfKey({ ...env, WORK_ALLOWED_EMAILS: 'other@example.com' }, 'work', key), null);
});

/** One MCP JSON-RPC call to /mcp (a header key, or ?key= when `query` is set). */
async function mcp(env, key, message, { query = false } = {}) {
  const { handleV1 } = await load('api-v1.js');
  const { accountEnv } = await load('index.js');
  const headers = { 'content-type': 'application/json' };
  if (key && !query) headers.authorization = `Bearer ${key}`;
  const request = new Request(`${ORIGIN}/app/api/v1/mcp${query ? `?key=${key}` : ''}`, { method: 'POST', headers, body: JSON.stringify(message) });
  const res = await handleV1(request, env, new URL(request.url), APP, {
    origin: ORIGIN,
    session: async () => USER,
    sameSite: () => false,
    envFor: (u) => accountEnv(env, u),
  });
  const raw = await res.text();
  return { status: res.status, body: raw ? JSON.parse(raw) : null };
}
const rpc = (method, params, id = 1) => ({ jsonrpc: '2.0', id, method, params });

test('mcp: needs the key, answers initialize and lists the five tools', async () => {
  const { env } = await fakeEnv();
  assert.equal((await mcp(env, null, rpc('initialize', {}))).status, 401);
  const key = (await call(env, 'POST', '/key', { body: {}, origin: ORIGIN })).body.key;
  const init = await mcp(env, key, rpc('initialize', { protocolVersion: '2025-03-26' }));
  assert.equal(init.body.result.protocolVersion, '2025-03-26');
  assert.equal((await mcp(env, key, rpc('initialize', { protocolVersion: '1999-01-01' }))).body.result.protocolVersion, '2025-06-18');
  assert.equal((await mcp(env, key, { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const tools = (await mcp(env, key, rpc('tools/list'))).body.result.tools;
  assert.deepEqual(tools.map((t) => t.name).sort(), ['createTask', 'getBoard', 'getTask', 'searchTasks', 'updateTask']);
  assert.ok(tools.every((t) => t.inputSchema.type === 'object' && !('request' in t)));
  assert.equal((await mcp(env, key, rpc('nope'))).body.error.code, -32601);
});

test('mcp: tools create, find, change and archive a task on the account board, and report task errors', async () => {
  const { env } = await fakeEnv();
  const key = (await call(env, 'POST', '/key', { body: {}, origin: ORIGIN })).body.key;
  const run = async (name, args, opts) => (await mcp(env, key, rpc('tools/call', { name, arguments: args }), opts)).body.result;

  assert.deepEqual((await run('getBoard', {})).structuredContent.lists.map((l) => l.name), ['Inbox', 'À faire', 'En cours', 'Terminé']);
  const created = await run('createTask', { name: 'Payer le loyer', due: '2026-12-31' });
  assert.equal(created.isError, false);
  const id = created.structuredContent.task.id;
  assert.equal(created.structuredContent.task.list, 'Inbox');
  assert.equal(JSON.parse(created.content[0].text).task.id, id);

  // The key in the address works too (clients that cannot set a header).
  const found = await run('searchTasks', { q: 'loyer', done: false }, { query: true });
  assert.deepEqual(found.structuredContent.tasks.map((t) => t.id), [id]);

  const moved = await run('updateTask', { id, list: 'En cours', appendNote: 'Virement fait' });
  assert.equal(moved.structuredContent.task.list, 'En cours');
  assert.equal((await run('getTask', { id })).structuredContent.task.description, 'Virement fait');

  const bad = await run('updateTask', { id, list: 'Nulle part' });
  assert.equal(bad.isError, true);
  assert.match(JSON.parse(bad.content[0].text).error, /no list named/);
  assert.equal((await run('createTask', {})).isError, true);

  await run('updateTask', { id, archived: true });
  assert.equal((await run('searchTasks', {})).structuredContent.tasks.some((t) => t.id === id), false);
  assert.equal((await mcp(env, key, rpc('tools/call', { name: 'deleteTask', arguments: {} }))).body.error.code, -32602);
});

test('mcp: a batch answers every request, GET is refused, and a bad body is a parse error', async () => {
  const { env } = await fakeEnv();
  const key = (await call(env, 'POST', '/key', { body: {}, origin: ORIGIN })).body.key;
  const batch = await mcp(env, key, [rpc('ping', {}, 1), rpc('tools/list', {}, 2), { jsonrpc: '2.0', method: 'notifications/initialized' }]);
  assert.deepEqual(batch.body.map((r) => r.id), [1, 2]);
  const { handleV1 } = await load('api-v1.js');
  const send = (init) => {
    const request = new Request(`${ORIGIN}/app/api/v1/mcp`, { headers: { authorization: `Bearer ${key}` }, ...init });
    return handleV1(request, env, new URL(request.url), APP, { origin: ORIGIN, session: async () => USER, sameSite: () => false, envFor: async () => env });
  };
  assert.equal((await send({ method: 'GET' })).status, 405);
  const bad = await send({ method: 'POST', body: '{nope' });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error.code, -32700);
  const preflight = await send({ method: 'OPTIONS', headers: {} });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), '*');
});
