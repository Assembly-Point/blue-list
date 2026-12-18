'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

const load = (f) => import(pathToFileURL(path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'work', f)).href);

test('open app: a missing page sends a signed-in person home and asks others to sign in', async () => {
  const { handleWork } = await load('index.js');
  const { signJwt } = await load('jwt.js');
  const { OPEN_APP } = await load('auth.js');
  const env = {
    SESSION_SECRET: 'shh',
    WORK_STORE: { idFromName: (n) => n, get: () => ({ boardMember: async () => ({ id: 'm' }), erasedMarks: async () => ({}) }) },
    SITE: { fetch: async () => new Response('', { status: 404 }) },
  };
  const get = (headers = {}) => handleWork(new Request('https://bluelist.io/app/demo', { headers }), env, {}, {});

  assert.equal((await get()).status, 401);

  const token = await signJwt({ email: 'a@b.c', sub: '1', name: 'A' }, 'shh', 60);
  const signedIn = await get({ cookie: `${OPEN_APP.cookie}=${token}` });
  assert.equal(signedIn.status, 302);
  assert.match(signedIn.headers.get('location'), /^\/app\/(dashboard|notes)$/);
});
