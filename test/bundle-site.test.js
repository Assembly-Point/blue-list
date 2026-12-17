'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { bundleSite } = require('../scripts/bundle-site');

describe('bundle-site', () => {
  it('joins the scripts and styles of a page in order, keeping imports and self-locating files', () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-'));
    const dir = path.join(out, 'components', 'shared');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'a.js'), 'var order = ["a"]');
    fs.writeFileSync(path.join(dir, 'b.js'), '(function(){order.push("b")})()');
    fs.writeFileSync(path.join(dir, 'debug-log.js'), '1');
    fs.writeFileSync(path.join(dir, 'base.css'), '.base{}');
    fs.writeFileSync(path.join(dir, 'x.css'), '@import"./base.css";@import url(\'https://f.example/c?w=1;2\');.x{}');
    fs.writeFileSync(path.join(out, 'table.html'), [
      '<script src="./components/shared/debug-log.js"></script>',
      '<link rel="stylesheet" href="./components/shared/x.css?v=1" />',
      '<script src="./components/shared/a.js?v=1"></script>',
      '<script src="./components/shared/b.js?v=1"></script>',
    ].join('\n'));

    bundleSite(out);

    const html = fs.readFileSync(path.join(out, 'table.html'), 'utf8');
    assert.match(html, /shared\/debug-log\.js/);
    const read = (kind) => fs.readFileSync(path.join(out, html.match(new RegExp(`components/b/\\w+\\.${kind}`))[0]), 'utf8');
    assert.deepEqual(new Function(`${read('js')}; return order;`)(), ['a', 'b']);
    assert.equal(read('css'), "@import url('https://f.example/c?w=1;2');.base{}.x{}");
    assert.match(html, /data-files="\.\/components\/shared\/a\.js\?v=1 \.\/components\/shared\/b\.js\?v=1"/);
    fs.rmSync(out, { recursive: true, force: true });
  });
});
