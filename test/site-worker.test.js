const test = require('node:test');
const assert = require('node:assert/strict');

// Which of the two "docs" pages bluelist.io answers with: see worker/index.js.
async function ask(path, dest) {
  const { default: worker } = await import('../worker/index.js');
  const env = { ASSETS: { fetch: async (req) => new Response(new URL(req.url).pathname) } };
  const headers = dest ? { 'sec-fetch-dest': dest } : {};
  return worker.fetch(new Request('https://bluelist.io' + path, { headers }), env);
}

test('a visit to /docs gets the documentation', async () => {
  const res = await ask('/docs', 'document');
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://bluelist.io/docs/');
});

test('Trello’s iframe and the data Worker still get the Documents view', async () => {
  for (const [path, dest] of [['/docs', 'iframe'], ['/docs.html?v=1', 'iframe'], ['/docs.html', '']]) {
    assert.equal(await (await ask(path, dest)).text(), '/documents');
  }
});
