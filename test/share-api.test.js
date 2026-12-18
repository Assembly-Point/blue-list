'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

const coreUrl = pathToFileURL(path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'share.js')).href;

function memory() {
  const rows = new Map();
  return { get: (id) => rows.get(id) || null, put: (id, v) => (v === null ? rows.delete(id) : rows.set(id, v)), rows };
}

const view = {
  title: '  Avant  le voyage ',
  items: [
    {
      id: 'p1',
      title: 'Déménagement',
      secret: 'dropped',
      children: [
        { id: 'c1', title: 'Boîtes', done: true, estimate: 60 },
        { id: 'c2', title: 'Camion', progress: 50, estimate: 60, children: [{ id: 's1', title: '' }] },
      ],
    },
  ],
};

test('a link is created, read by anyone, and cleaned of unknown fields', async () => {
  const { applyShare } = await import(coreUrl);
  const m = memory();
  const made = applyShare(m.get, m.put, { type: 'create', id: 'abcdefgh12', keyHash: 'h1', view }, 1000);
  assert.equal(made.view.title, 'Avant le voyage');
  const got = applyShare(m.get, m.put, { type: 'get', id: 'abcdefgh12' });
  assert.equal(got.view.items[0].secret, undefined);
  assert.equal(got.view.items[0].children.length, 2);
  assert.equal(got.view.items[0].children[1].children, undefined, 'an untitled sub task is dropped');
  assert.equal(m.rows.get('abcdefgh12').keyHash, 'h1');
});

test('only the key holder replaces or removes a link', async () => {
  const { applyShare } = await import(coreUrl);
  const m = memory();
  applyShare(m.get, m.put, { type: 'create', id: 'abcdefgh12', keyHash: 'h1', view }, 1000);
  const next = { ...view, title: 'Presque' };
  assert.equal(applyShare(m.get, m.put, { type: 'replace', id: 'abcdefgh12', keyHash: 'nope', view: next }).error, 'forbidden');
  assert.equal(applyShare(m.get, m.put, { type: 'replace', id: 'abcdefgh12', keyHash: 'h1', view: next }, 2000).view.title, 'Presque');
  assert.equal(applyShare(m.get, m.put, { type: 'delete', id: 'abcdefgh12', keyHash: 'nope' }).error, 'forbidden');
  assert.deepEqual(applyShare(m.get, m.put, { type: 'delete', id: 'abcdefgh12', keyHash: 'h1' }), { ok: true });
  assert.equal(applyShare(m.get, m.put, { type: 'get', id: 'abcdefgh12' }).error, 'not_found');
});

test('bad ids, titles and deep trees are refused or capped', async () => {
  const { applyShare, cleanItems } = await import(coreUrl);
  const m = memory();
  assert.equal(applyShare(m.get, m.put, { type: 'get', id: '../x' }).error, 'not_found');
  assert.equal(applyShare(m.get, m.put, { type: 'create', id: 'abcdefgh12', keyHash: 'h', view: { title: ' ', items: [] } }).error, 'bad_request');
  let deep = { id: 'leaf', title: 'leaf' };
  for (let i = 0; i < 10; i++) deep = { id: 'n' + i, title: 'n' + i, children: [deep] };
  let depth = 0;
  let node = cleanItems([deep])[0];
  while (node.children) {
    depth++;
    node = node.children[0];
  }
  assert.equal(depth, 5);
  assert.equal(cleanItems([{ id: 'x', title: 'x', progress: 400 }])[0].progress, 100);
});

test('the preview percent weighs tasks by estimate', async () => {
  const { overallPercent, cleanItems } = await import(coreUrl);
  assert.equal(overallPercent(cleanItems(view.items)), 75);
  assert.equal(overallPercent([{ title: 'a', done: true }, { title: 'b' }]), 50);
  assert.equal(overallPercent([]), 0);
});
