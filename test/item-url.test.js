'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { loadComponent } = require('./helpers/load');

loadComponent('shared/item-url.js');
const ItemUrl = global.ItemUrl;

function at(href) {
  global.location = new URL(href);
  global.history = { state: null, replaceState: (s, t, url) => { global.location = new URL(url); } };
}

test('set writes a readable slug and the id, keeping the other parameters', () => {
  at('https://bluelist.io/app/table?lang=fr');
  ItemUrl.set('task', 'abc123', 'Réparer l’évier (cuisine) !');
  assert.strictEqual(global.location.search, '?lang=fr&task=reparer-l-evier-cuisine_abc123');
  assert.strictEqual(ItemUrl.read('task'), 'abc123');
});

test('the id is read back with or without a slug, underscores included', () => {
  assert.strictEqual(ItemUrl.idOf('a-title_n_42'), 'n_42');
  assert.strictEqual(ItemUrl.idOf('_n_42'), 'n_42');
  assert.strictEqual(ItemUrl.idOf('abc123'), 'abc123');
});

test('clear only removes the item it names', () => {
  at('https://bluelist.io/app/kanban?task=a_1');
  ItemUrl.clear('task', '2');
  assert.strictEqual(ItemUrl.read('task'), '1');
  ItemUrl.clear('task', '1');
  assert.strictEqual(global.location.search, '');
});

test('a tracker follows the selected item across kinds', () => {
  at('https://bluelist.io/app/mindmap');
  const track = ItemUrl.tracker();
  track('task', '1', 'One');
  track('goal', 'g', 'Two');
  assert.strictEqual(global.location.search, '?goal=two_g');
  track('goal', '', '');
  assert.strictEqual(global.location.search, '');
});

test('restore retries until the item is loaded, then runs once', () => {
  at('https://bluelist.io/app/docs?doc=plan_d1');
  const seen = [];
  ItemUrl.restore('doc', () => false);
  ItemUrl.restore('doc', (id) => { seen.push(id); });
  ItemUrl.restore('doc', (id) => { seen.push(id); });
  assert.deepStrictEqual(seen, ['d1']);
});

test('strip drops item parameters from a link to another view', () => {
  assert.strictEqual(ItemUrl.strip('?lang=en&task=a_1&doc=b_2'), '?lang=en');
  assert.strictEqual(ItemUrl.strip('?note=a_1'), '');
});
