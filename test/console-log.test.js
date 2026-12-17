const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const code = fs.readFileSync(path.join(__dirname, '../components/shared/console-log.js'), 'utf8');

function load(reply) {
  const lines = [];
  const log = (...a) => lines.push(a[0]);
  const window = { fetch: () => reply() };
  vm.runInNewContext(code, { window, console: { log, warn: log }, performance });
  lines.length = 0;
  return { window, lines };
}

test('logs a request when sent and again when answered, without credentials', async () => {
  const { window, lines } = load(() => Promise.resolve({ ok: true, status: 200 }));
  const pending = window.fetch('https://api.trello.com/1/me?key=abc&token=def&fields=id');
  assert.deepStrictEqual(lines, ['[bl:net] #1 -> GET https://api.trello.com/1/me?key=***&token=***&fields=id']);
  await pending;
  assert.match(lines[1], /^\[bl:net\] #1 <- GET .* 200 in [\d.]+ms$/);
});

test('a failed request is logged and still rejects', async () => {
  const { window, lines } = load(() => Promise.reject(new Error('offline')));
  await assert.rejects(window.fetch('/api/x', { method: 'post' }), /offline/);
  assert.match(lines[1], /<- POST \/api\/x failed in/);
});
