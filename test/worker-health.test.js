'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

const load = () => import(pathToFileURL(path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'health.js')).href);
const site = (info, status = 200) => async () => new Response(JSON.stringify(info), { status });

test('health reports the running build and which dependencies are set up, never their values', async () => {
  const { healthReport } = await load();
  const env = { TRELLO_KEY: 'k-secret', TRELLO_TOKEN: 't-secret', TRELLO_BOARD_ID: 'b', GOOGLE_SHEET_ID: 'sheet-id-123', SYNC_SECRET: 's-secret', WORK_STORE: {} };
  const out = await healthReport(env, site({ version: '1.2.34', builtAt: '2026-12-18T10:00:00.000Z', commit: 'abc1234' }));
  assert.equal(out.ok, true);
  assert.equal(out.version, '1.2.34');
  assert.equal(out.builtAt, '2026-12-18T10:00:00.000Z');
  assert.deepEqual(out.dependencies, { trello: true, sheet: true, drive: false, store: true, site: true });
  const text = JSON.stringify(out);
  for (const secret of ['k-secret', 't-secret', 's-secret', 'sheet-id-123']) assert.ok(!text.includes(secret));
});

test('health still answers ok when the site stamp cannot be read', async () => {
  const { healthReport } = await load();
  for (const fetcher of [site({}, 503), async () => { throw new Error('offline'); }]) {
    const out = await healthReport({}, fetcher);
    assert.equal(out.ok, true);
    assert.equal(out.version, null);
    assert.equal(out.dependencies.site, false);
    assert.equal(out.dependencies.trello, false);
  }
});
