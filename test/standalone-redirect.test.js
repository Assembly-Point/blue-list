'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

function page(hostname, pathname, framed, search) {
  const win = { location: { hostname, pathname, search: search || '', hash: '' } };
  win.parent = framed ? {} : win;
  return win;
}

describe('views opened outside Trello', () => {
  let url;

  before(() => {
    global.PriorityBrand = { siteOrigin: 'https://bluelist.io' };
    loadComponent('priority/priority-trello-sort-actions.js');
    url = global.PriorityTrelloParts.standaloneAppUrl;
  });

  it('follows the site of a self-hosted copy', () => {
    global.PriorityBrand = { siteOrigin: 'https://tasks.example.org' };
    try {
      assert.equal(url(page('tasks.example.org', '/kanban', false)), '/app/kanban');
      assert.equal(url(page('bluelist.io', '/kanban', false)), '');
    } finally {
      global.PriorityBrand = { siteOrigin: 'https://bluelist.io' };
    }
  });

  it('sends a bluelist.io view to the same view under /app/', () => {
    assert.equal(url(page('bluelist.io', '/dashboard', false, '?section=today')), '/app/dashboard?section=today');
    assert.equal(url(page('bluelist.io', '/gantt.html', false)), '/app/gantt.html');
  });

  it('stays inside Trello, on /app, on other hosts and on non-view pages', () => {
    assert.equal(url(page('bluelist.io', '/dashboard', true)), '');
    assert.equal(url(page('bluelist.io', '/app/dashboard', false)), '');
    assert.equal(url(page('localhost', '/dashboard', false)), '');
    assert.equal(url(page('bluelist.io', '/popup.html', false)), '');
  });
});
