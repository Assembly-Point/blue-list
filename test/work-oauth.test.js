'use strict';

// OAuth for the MCP server (claude.ai, ChatGPT): discovery, registration, approval, tokens, then an MCP call, the
// whole path through the Worker's router with a fake Durable Object.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { createHash, randomBytes } = require('crypto');
const { pathToFileURL } = require('url');

const dir = path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'work');
const load = (f) => import(pathToFileURL(path.join(dir, f)).href);

const ORIGIN = 'https://bluelist.io';
const USER = { email: 'me@example.com', name: 'Me', sub: '1234567890' };
const CALLBACK = 'https://claude.ai/api/mcp/auth_callback';

async function fakeEnv() {
  const { NativeBoard, starterState } = await load('native.js');
  const stores = new Map();
  const make = () => {
    const kv = new Map();
    let board = null;
    const native = (user) => (board = board || new NativeBoard(starterState(user)));
    const bucketOf = (name) => kv.get(name) || kv.set(name, {}).get(name);
    return {
      getValue: async (bucket, key) => bucketOf(bucket)[key] ?? null,
      getBucket: async (bucket) => ({ ...bucketOf(bucket) }),
      setValues: async (bucket, values) => {
        for (const [k, v] of Object.entries(values)) {
          if (v === null) delete bucketOf(bucket)[k];
          else bucketOf(bucket)[k] = JSON.parse(JSON.stringify(v));
        }
      },
      takeValue: async (bucket, key) => {
        const value = bucketOf(bucket)[key] ?? null;
        delete bucketOf(bucket)[key];
        return value;
      },
      erasedMarks: async () => ({}),
      boardSnapshot: async (user) => native(user).snapshot(),
      boardRest: async (user, method, p, params) => native(user).rest(method, p, params),
    };
  };
  const WORK_STORE = {
    idFromName: (name) => name,
    get: (name) => stores.get(name) || stores.set(name, make()).get(name),
  };
  return { WORK_STORE, SESSION_SECRET: 'test-secret', GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'x' };
}

async function send(env, url, { method = 'GET', headers = {}, body } = {}) {
  const { handleWork } = await load('index.js');
  const { handleWellKnown } = await load('oauth.js');
  const request = new Request(new URL(url, ORIGIN), { method, headers, body });
  const res = new URL(request.url).pathname.startsWith('/.well-known/') ? handleWellKnown(request, ORIGIN) : await handleWork(request, env);
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    /* a page */
  }
  return { status: res.status, headers: res.headers, text, body: data };
}

const form = (fields) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() });

async function setup() {
  const env = await fakeEnv();
  const { signJwt } = await load('jwt.js');
  const cookie = `app_session=${await signJwt(USER, env.SESSION_SECRET, 600)}`;
  const registered = await send(env, '/app/oauth/register', { method: 'POST', body: JSON.stringify({ client_name: 'Claude <b>', redirect_uris: [CALLBACK] }) });
  assert.equal(registered.status, 201);
  const verifier = randomBytes(32).toString('base64url');
  const params = { response_type: 'code', client_id: registered.body.client_id, redirect_uri: CALLBACK, state: 's1', code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', resource: `${ORIGIN}/app/api/v1/mcp` };
  const approve = (extra = {}, headers = {}) => {
    const req = form({ ...params, account: USER.email, decision: 'allow', ...extra });
    return send(env, '/app/oauth/authorize', { ...req, headers: { ...req.headers, cookie, origin: ORIGIN, ...headers } });
  };
  const exchange = (code, extra = {}) => send(env, '/app/oauth/token', form({ grant_type: 'authorization_code', code, client_id: params.client_id, redirect_uri: CALLBACK, code_verifier: verifier, ...extra }));
  const codeOf = async () => new URL((await approve()).headers.get('location')).searchParams.get('code');
  return { env, cookie, params, approve, exchange, codeOf };
}

const mcp = (env, token) => send(env, '/app/api/v1/mcp', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'getBoard', arguments: {} } }) });

test('oauth: a client without a token is told where to sign in', async () => {
  const env = await fakeEnv();
  const refused = await send(env, '/app/api/v1/mcp', { method: 'POST', body: '{}' });
  assert.equal(refused.status, 401);
  const metadata = /resource_metadata="([^"]+)"/.exec(refused.headers.get('www-authenticate'))[1];
  const resource = (await send(env, metadata)).body;
  assert.equal(resource.resource, `${ORIGIN}/app/api/v1/mcp`);
  const server = (await send(env, `${resource.authorization_servers[0]}/.well-known/oauth-authorization-server`)).body;
  assert.equal(server.authorization_endpoint, `${ORIGIN}/app/oauth/authorize`);
  assert.deepEqual(server.code_challenge_methods_supported, ['S256']);
});

test('oauth: approve, exchange the code, call a tool, refresh; reused secrets are refused', async () => {
  const { env, cookie, params, approve, exchange } = await setup();
  const consent = await send(env, `/app/oauth/authorize?${new URLSearchParams(params)}`, { headers: { cookie } });
  assert.equal(consent.status, 200);
  assert.match(consent.text, /Claude &lt;b&gt;/);
  assert.equal(consent.headers.get('x-frame-options'), 'DENY');

  const back = new URL((await approve()).headers.get('location'));
  assert.equal(back.origin + back.pathname, CALLBACK);
  assert.equal(back.searchParams.get('state'), 's1');
  const code = back.searchParams.get('code');

  const tokens = (await exchange(code)).body;
  assert.equal((await exchange(code)).body.error, 'invalid_grant');
  const board = await mcp(env, tokens.access_token);
  assert.equal(board.body.result.isError, false);
  // The token opens the MCP server only, not the REST routes.
  assert.equal((await send(env, '/app/api/v1/board', { headers: { authorization: `Bearer ${tokens.access_token}` } })).status, 401);

  const refresh = () => send(env, '/app/oauth/token', form({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: params.client_id }));
  const next = (await refresh()).body;
  assert.equal((await mcp(env, next.access_token)).status, 200);
  assert.equal((await mcp(env, tokens.access_token)).status, 401);
  assert.equal((await refresh()).body.error, 'invalid_grant');
  assert.equal((await mcp(env, next.access_token)).status, 401, 'a reused refresh token ends the connection');
});

test('oauth: wrong verifier, foreign post, unknown address and refusal give no code', async () => {
  const { env, params, approve, exchange, codeOf } = await setup();
  assert.equal((await exchange(await codeOf(), { code_verifier: 'x'.repeat(43) })).body.error, 'invalid_grant');
  assert.equal((await approve({}, { origin: 'https://evil.example' })).status, 403);
  const elsewhere = await approve({ redirect_uri: 'https://evil.example/cb' });
  assert.equal(elsewhere.status, 400);
  assert.equal(elsewhere.headers.get('location'), null);
  assert.equal(new URL((await approve({ decision: 'deny' })).headers.get('location')).searchParams.get('error'), 'access_denied');
  const bad = await send(env, '/app/oauth/register', { method: 'POST', body: JSON.stringify({ redirect_uris: ['javascript:alert(1)'] }) });
  assert.equal(bad.body.error, 'invalid_redirect_uri');
  // Signed out: the sign-in page, and the cookie that brings the person back here.
  const out = await send(env, `/app/oauth/authorize?${new URLSearchParams(params)}`);
  assert.match(out.text, /api\/auth\/google/);
  assert.match(out.headers.get('set-cookie'), /^app_return=%2Fapp%2Foauth%2Fauthorize%3F/);
});

test('oauth: the key page lists a connected application and disconnects it', async () => {
  const { env, cookie, exchange, codeOf } = await setup();
  const tokens = (await exchange(await codeOf())).body;
  const listed = await send(env, '/app/api/v1/key', { headers: { cookie } });
  const id = /data-revoke="([a-f0-9]+)"/.exec(listed.text)[1];
  const revoked = await send(env, `/app/api/v1/key?grant=${id}`, { method: 'DELETE', headers: { cookie, origin: ORIGIN } });
  assert.equal(revoked.status, 200);
  assert.equal((await mcp(env, tokens.access_token)).status, 401);
});
