'use strict';

// Several Google accounts signed in to bluelist.io/app in one browser.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

const dir = path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'work');
const load = (file) => import(pathToFileURL(path.join(dir, file)).href);
const ENV = { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'secret', SESSION_SECRET: 'shh', WORK_STORE: { idFromName: (name) => name, get: () => ({ erasedMarks: async () => ({}) }) } };
const ADA = 'ada@example.com';
const BOB = 'bob@example.com';

const token = async (email) => (await load('jwt.js')).signJwt({ email, name: email.split('@')[0], sub: `sub-${email}` }, ENV.SESSION_SECRET, 600);
/** The Cookie header a browser would send back after a response. */
const jar = (res) => res.headers.getSetCookie().filter((c) => !c.includes('Max-Age=0')).map((c) => c.split(';')[0]).join('; ');

async function call(route, cookie, body, headers = {}) {
  const { handleWork } = await load('index.js');
  const write = body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) };
  return handleWork(new Request(`https://bluelist.io/app/api/${route}`, { headers: { cookie, origin: 'https://bluelist.io', host: 'bluelist.io', ...headers }, ...write }), ENV, {}, null);
}
const list = async (cookie) => (await (await call('auth/accounts', cookie)).json()).accounts.map((a) => [a.email, a.active]);

async function twoAccounts() {
  const { addAccount } = await load('accounts.js');
  const first = jar(new Response(null, { headers: await addAccount(new Request('https://bluelist.io/app/'), ENV, await token(ADA)) }));
  const request = new Request('https://bluelist.io/app/', { headers: { cookie: first } });
  return jar(new Response(null, { headers: await addAccount(request, ENV, await token(BOB)) }));
}

test('accounts: a second sign-in keeps the first, and switching goes back to it', async () => {
  const both = await twoAccounts();
  assert.deepEqual(await list(both), [[ADA, false], [BOB, true]]);
  const switched = await call('auth/switch', both, { email: ADA });
  assert.equal(switched.status, 200);
  assert.deepEqual(await list(jar(switched)), [[ADA, true], [BOB, false]]);
  assert.equal((await call('auth/switch', both, { email: 'eve@example.com' })).status, 404);
});

test('accounts: sign out leaves the other account current; sign out of all clears both', async () => {
  const both = await twoAccounts();
  assert.deepEqual(await list(jar(await call('auth/logout', both, {}))), [[ADA, true]]);
  assert.equal(jar(await call('auth/logout', both, { all: true })), '');
});

test('accounts: another site cannot switch, and a tab of the other account is refused', async () => {
  const both = await twoAccounts();
  assert.equal((await call('auth/switch', both, { email: ADA }, { origin: 'https://evil.test' })).status, 403);
  const stale = await call('me', both, undefined, { 'x-account': encodeURIComponent(ADA) });
  assert.equal(stale.status, 409);
  assert.equal(stale.headers.get('x-account-changed'), '1');
});

test('accounts: "add" goes to Google even when already signed in', async () => {
  const res = await call('auth/google/add', await twoAccounts());
  assert.equal(new URL(res.headers.get('location')).host, 'accounts.google.com');
});
