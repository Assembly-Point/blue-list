'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

function load(href) {
  global.location = { href };
  const file = path.join(__dirname, '..', 'components', 'shared', 'item-url.js');
  delete require.cache[file];
  require(file);
  return global.ItemUrl;
}

describe('ItemUrl.restore', () => {
  it('opens once even when opening restores again (assistant on a phone)', () => {
    const ItemUrl = load('https://app.test/assistant?chat=hi_abc');
    let opened = 0;
    const open = () => { opened++; ItemUrl.restore('chat', open); };
    ItemUrl.restore('chat', open);
    assert.equal(opened, 1);
  });

  it('tries again while the item is not loaded yet', () => {
    const ItemUrl = load('https://app.test/assistant?chat=hi_abc');
    let opened = 0;
    ItemUrl.restore('chat', () => { opened++; return false; });
    ItemUrl.restore('chat', () => { opened++; });
    ItemUrl.restore('chat', () => { opened++; });
    assert.equal(opened, 2);
  });
});
