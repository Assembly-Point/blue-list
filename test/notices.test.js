'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent, clearComponentCache } = require('./helpers/load');

describe('TpNotices', () => {
  beforeEach(() => { clearComponentCache(); delete global.TpNotices; });

  it('keeps one notice per id, newest first, until removed', () => {
    const { TpNotices } = loadComponent('shared/notices.js');
    TpNotices.add({ id: 'update', title: 'v1' });
    TpNotices.add({ id: 'fatal', title: 'boom' });
    TpNotices.add({ id: 'update', title: 'v2' });
    assert.deepEqual(TpNotices.list().map((n) => n.title), ['v2', 'boom']);
    TpNotices.remove('update');
    assert.deepEqual(TpNotices.list().map((n) => n.id), ['fatal']);
    assert.equal(TpNotices.hasBell(), false);
  });
});
