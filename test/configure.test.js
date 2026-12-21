'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { validate, loadConfig, render, plan, TARGETS } = require('../scripts/configure.js');

const FORK = validate({
  appName: 'Team Tasks',
  appAuthor: 'Example Co',
  repository: 'example/team-tasks',
  siteDomain: 'tasks.example.org',
  redirectDomains: [],
  trelloAppKey: '',
  timezone: 'Europe/Paris',
  trelloBoardApps: null,
});

const fileOf = (file, config) => plan(config).find((p) => p.file === file).after;

describe('configure (blue-list.config.json)', () => {
  it('every generated block matches the committed config', () => {
    const stale = plan(loadConfig()).filter((p) => p.before !== p.after).map((p) => p.file);
    assert.deepEqual(stale, [], 'run `npm run configure`');
  });

  it('points a fork at its own domain, name and key', () => {
    const site = fileOf('wrangler.jsonc', FORK);
    assert.match(site, /"pattern": "tasks\.example\.org", "custom_domain": true \}\r?\n\s*\],/);
    assert.doesNotMatch(site, /bluelist\.(io|cloud|dev|work)"/);

    const data = fileOf('workers/trello-sheet-sync/wrangler.jsonc', FORK);
    assert.match(data, /"WORK_ASSETS_ORIGIN": "https:\/\/tasks\.example\.org"/);
    assert.match(data, /"TIMEZONE": "Europe\/Paris"/);
    assert.match(data, /"routes": \[\],/);
    assert.doesNotMatch(data, /alderoberge|LIFE_BOARD_ID"/);

    const brand = fileOf('components/shared/brand.js', FORK);
    assert.match(brand, /appName: 'Team Tasks',/);
    assert.match(brand, /siteOrigin: 'https:\/\/tasks\.example\.org',/);
    assert.match(brand, /trelloAppKey: '',/);
    assert.match(fileOf('workers/trello-sheet-sync/src/work/trello-sync.js', FORK), /TRELLO_APP_KEY = '';/);
  });

  it('keeps line endings, indentation and the text around a block', () => {
    const text = 'a\r\n  // configure:start routes x\r\n  old\r\n  // configure:end\r\nz';
    const out = render(text, TARGETS['wrangler.jsonc'], FORK);
    assert.ok(out.startsWith('a\r\n  // configure:start routes x\r\n  "routes": [\r\n'));
    assert.ok(out.endsWith('  ],\r\n  // configure:end\r\nz'));
    assert.ok(!/[^\r]\n/.test(out));
  });

  it('escapes quotes in names', () => {
    const brand = fileOf('components/shared/brand.js', { ...FORK, appName: "Alex's list" });
    assert.match(brand, /appName: 'Alex\\'s list',/);
  });

  it('refuses values that would deploy something broken', () => {
    assert.throws(() => validate({ ...FORK, siteDomain: 'https://x.org' }), /siteDomain/);
    assert.throws(() => validate({ ...FORK, trelloAppKey: 'secret-token' }), /trelloAppKey/);
    assert.throws(() => validate({ ...FORK, repository: 'nope' }), /repository/);
    assert.throws(() => validate({ ...FORK, trelloBoardApps: { domain: 'x.org', paths: ['life'] } }), /lifeBoardId/);
    assert.throws(() => render('no markers', TARGETS['wrangler.jsonc'], FORK), /configure:start routes/);
  });
});
