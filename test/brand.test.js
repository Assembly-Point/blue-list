'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent, clearComponentCache } = require('./helpers/load');

describe('PriorityBrand', () => {
  beforeEach(() => {
    clearComponentCache();
    delete global.PriorityBrand;
    delete global.PriorityRestConfig;
    delete global.PriorityUI;
  });

  it('exposes customizable appName defaulting to Blue List', () => {
    const g = loadComponent('shared/brand.js');
    assert.equal(g.PriorityBrand.appName, 'Blue List');
    assert.equal(g.PriorityBrand.getAppName(), 'Blue List');
  });

  it('getAppName trims and falls back when empty', () => {
    const g = loadComponent('shared/brand.js');
    g.PriorityBrand.appName = '  Nova  ';
    assert.equal(g.PriorityBrand.getAppName(), 'Nova');
    g.PriorityBrand.appName = '   ';
    assert.equal(g.PriorityBrand.getAppName(), 'Blue List');
  });

  it('pageTitle is "App · Page" with a middle dot, or the app name alone', () => {
  const g = loadComponent('shared/brand.js');
  assert.equal(g.PriorityBrand.pageTitle('Gantt'), 'Blue List · Gantt');
  assert.equal(g.PriorityBrand.pageTitle(' Marque '), 'Blue List · Marque');
  assert.equal(g.PriorityBrand.pageTitle(''), 'Blue List');
  assert.equal(g.PriorityBrand.pageTitle(), 'Blue List');
 });

 it('applyDocumentTitle writes the page title on the given document', () => {
  const g = loadComponent('shared/brand.js');
  const doc = { title: '' };
  assert.equal(g.PriorityBrand.applyDocumentTitle(doc, 'Bienvenue'), 'Blue List · Bienvenue');
  assert.equal(doc.title, 'Blue List · Bienvenue');
  g.PriorityBrand.applyDocumentTitle(doc);
  assert.equal(doc.title, 'Blue List');
 });

 it('PriorityUI DEFINE_PRIORITY_LABEL follows brand name', () => {
    loadComponent('shared/brand.js');
    const g = loadComponent('priority/priority-ui.js');
    assert.equal(g.PriorityUI.DEFINE_PRIORITY_LABEL, 'Blue List');
  });

  it('rest-config picks up brand appName', () => {
    const g = loadComponent('shared/brand.js');
    g.PriorityBrand.appName = 'Renamed';
    loadComponent('shared/rest-config.js');
    assert.equal(g.PriorityRestConfig.appName, 'Renamed');
  });

  it('withBuild stamps the deploy version on a file the page loads by itself', () => {
    const prev = global.document;
    global.document = { querySelector: (q) => (q === 'meta[name="cerveau-build"]' ? { getAttribute: () => 'abc123' } : null) };
    try {
      const g = loadComponent('shared/brand.js');
      assert.equal(g.PriorityBrand.withBuild('./components/shared/focus-bar.js'), './components/shared/focus-bar.js?v=abc123');
      assert.equal(g.PriorityBrand.withBuild('./x.css?v=old'), './x.css?v=old');
      assert.equal(g.PriorityBrand.withBuild('https://cdn.test/a.js'), 'https://cdn.test/a.js');
    } finally {
      global.document = prev;
    }
  });
});
