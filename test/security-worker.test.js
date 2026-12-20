'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

// The Worker imports `cloudflare:workers` (the Durable Object base class); Node needs a stand-in module for it.
const { register } = require('node:module');
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { if (s === 'cloudflare:workers') return { url: 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }', shortCircuit: true }; return next(s, c); }`));

const src = (...p) => pathToFileURL(path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', ...p)).href;
const SECRET = 'a-long-test-sync-secret';

// A WorkStore stand-in: the Worker code under test is the real one, only storage is in memory.
function fakeEnv(extra = {}) {
  const share = new Map();
  const stub = {
    shareApply: async (op) => {
      const { applyShare } = await import(src('share.js'));
      return applyShare((id) => share.get(id) || null, (id, v) => (v === null ? share.delete(id) : share.set(id, v)), op);
    },
    roadmapApply: async () => ({ ideas: [] }),
  };
  return { SYNC_SECRET: SECRET, WORK_STORE: { idFromName: (n) => n, get: () => stub }, ...extra };
}
const ctx = { waitUntil() {} };
const ask = async (url, init, env = fakeEnv()) => {
  const { default: worker } = await import(src('index.js'));
  return worker.fetch(new Request(url, init), env, ctx);
};
const post = (url, ip, body) => ({ method: 'POST', headers: { origin: new URL(url).origin, 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) });

test('share keys come from the crypto source and are unique', async () => {
  const { randomId } = await import(src('share.js'));
  const seen = new Set();
  for (let i = 0; i < 300; i++) seen.add(randomId(32));
  assert.equal(seen.size, 300);
  for (const k of seen) assert.match(k, /^[a-zA-Z0-9]{32}$/);
  // Roughly uniform over the alphabet: no character is wildly over- or under-used.
  const counts = {};
  for (const k of seen) for (const c of k) counts[c] = (counts[c] || 0) + 1;
  const values = Object.values(counts);
  assert.ok(Math.max(...values) < 3 * Math.min(...values), 'characters are evenly spread');
  const src1 = fs.readFileSync(path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'share.js'), 'utf8');
  assert.ok(!/rand = Math\.random/.test(src1), 'the default source is not Math.random');
});

test('every answer of the data Worker carries the baseline headers and nothing forbids Trello framing', async () => {
  for (const [url, init] of [['https://x.test/health'], ['https://x.test/nope'], ['https://x.test/info'], ['https://x.test/share/api/views/abcdefgh12']]) {
    const res = await ask(url, init, fakeEnv({ GOOGLE_SHEET_ID: 'x' }));
    assert.match(res.headers.get('strict-transport-security'), /max-age=\d{7,}/, url);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff', url);
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin', url);
    assert.equal(res.headers.get('x-frame-options'), null, url);
  }
});

test('the sync API needs the secret, and a missing secret opens nothing', async () => {
  assert.equal((await ask('https://x.test/info')).status, 401);
  assert.equal((await ask('https://x.test/info', { headers: { 'x-sync-secret': 'wrong' } })).status, 401);
  assert.equal((await ask('https://x.test/info', { headers: { 'x-sync-secret': SECRET.slice(0, -1) } })).status, 401);
  // No secret configured: neither an empty header nor /webhook/undefined gets in.
  const none = fakeEnv({ SYNC_SECRET: undefined });
  assert.equal((await ask('https://x.test/info', {}, none)).status, 401);
  assert.equal((await ask('https://x.test/webhook/undefined', { method: 'POST', body: '{}' }, none)).status, 401);
  // A wrong webhook address is not the webhook.
  assert.equal((await ask('https://x.test/webhook/wrong', { method: 'POST', body: '{}' })).status, 401);
});

test('safeEqual compares secrets exactly', async () => {
  const { safeEqual } = await import(src('security.js'));
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('abc', 'abcd'), false);
  assert.equal(safeEqual(null, 'abc'), false);
  assert.equal(safeEqual(undefined, undefined), true);
});

test('public share writes are origin checked and rate limited per address', async () => {
  const { resetRateLimits } = await import(src('security.js'));
  resetRateLimits();
  const env = fakeEnv();
  const url = 'https://bluelist.io/share/api/views';
  const view = { view: { title: 'Plan', items: [{ id: 'a', title: 'A' }] } };
  // A write from another site is refused.
  const foreign = await ask(url, { method: 'POST', headers: { origin: 'https://evil.example', 'cf-connecting-ip': '1.1.1.1' }, body: JSON.stringify(view) }, env);
  assert.equal(foreign.status, 403);
  // 20 creations per minute are fine, the 21st from the same address is not; another address is unaffected.
  let last = 0;
  for (let i = 0; i < 21; i++) last = (await ask(url, post(url, '2.2.2.2', view), env)).status;
  assert.equal(last, 429);
  assert.equal((await ask(url, post(url, '3.3.3.3', view), env)).status, 201);
  resetRateLimits();
});

test('an edit key of the wrong size or value changes nothing', async () => {
  const { resetRateLimits } = await import(src('security.js'));
  resetRateLimits();
  const env = fakeEnv();
  const url = 'https://bluelist.io/share/api/views';
  const made = await (await ask(url, post(url, '4.4.4.4', { view: { title: 'Plan', items: [] } }), env)).json();
  assert.match(made.key, /^[a-zA-Z0-9]{32}$/);
  const put = (key) => ask(`${url}/${made.id}`, { method: 'PUT', headers: { origin: 'https://bluelist.io', 'x-share-key': key, 'cf-connecting-ip': '4.4.4.4' }, body: JSON.stringify({ view: { title: 'Hacked', items: [] } }) }, env);
  assert.equal((await put('short')).status, 403);
  assert.equal((await put('x'.repeat(32))).status, 403);
  assert.equal((await put(made.key)).status, 200);
  const read = await (await ask(`${url}/${made.id}`, {}, env)).json();
  assert.equal(read.view.title, 'Hacked');
});

test('the site Worker adds the headers and the static _headers file names them too', async () => {
  const { default: worker } = await import('../worker/index.js');
  const res = await worker.fetch(new Request('https://bluelist.io/docs', { headers: { 'sec-fetch-dest': 'document' } }), { ASSETS: { fetch: async () => new Response('x') } });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.match(res.headers.get('strict-transport-security'), /max-age/);
  const build = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build-site.js'), 'utf8');
  const block = build.slice(build.indexOf('const HEADERS = `'));
  const first = block.slice(0, block.indexOf('/*.html'));
  assert.match(first, /\/\*\s+Strict-Transport-Security/);
  assert.match(first, /X-Content-Type-Options: nosniff/);
  assert.match(first, /\/privacy\*\s+X-Frame-Options: DENY/);
  assert.ok(!/\/\*\s+(?:[^\/]*\n)*\s*X-Frame-Options/.test(first.split('/privacy')[0]), 'framing is not forbidden everywhere: Trello embeds the pages');
});
