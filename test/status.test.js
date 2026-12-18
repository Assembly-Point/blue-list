const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const AboutStatus = require('../components/about/about-status.js');

const load = () => import('../workers/trello-sheet-sync/src/work/status.js');

const summary = (indicator, incidents = []) => ({ status: { indicator }, incidents });

describe('status report', () => {
  it('reads a Statuspage summary and drops resolved incidents', async () => {
    const { readStatuspage } = await load();
    const out = readStatuspage(summary('major', [{ name: 'API down', status: 'identified' }, { name: 'Old', status: 'resolved' }]));
    assert.deepEqual(out, { state: 'down', incidents: ['API down'] });
    assert.equal(readStatuspage({}).state, 'unknown');
  });

  it('counts only open Google incidents on products the app uses', async () => {
    const { readGoogle } = await load();
    const out = readGoogle([
      { affected_products: [{ title: 'Google Drive' }], external_desc: '**Title**\nSlow uploads\nmore' },
      { affected_products: [{ title: 'ChromeOS' }] },
      { affected_products: [{ title: 'Gmail' }], end: '2026-12-01' },
    ]);
    assert.deepEqual(out, { state: 'warn', incidents: ['Slow uploads'] });
  });

  it('marks an unreachable service down and reports the server parts', async () => {
    const { statusReport, resetStatusCache } = await load();
    resetStatusCache();
    const fetcher = async (url) => {
      if (url.startsWith('https://api.trello.com')) throw new Error('offline');
      return new Response(JSON.stringify(url.endsWith('incidents.json') ? [] : summary('none')), { status: 200 });
    };
    const report = await statusReport({
      request: { cf: { colo: 'YUL' } },
      signInConfigured: true,
      fetcher,
      probes: [
        { id: 'storage', name: 'Base de données', run: async () => null },
        { id: 'site', name: 'Fichiers', run: async () => { throw new Error('502'); } },
      ],
    });
    assert.equal(report.region, 'YUL');
    assert.deepEqual(report.server.map((s) => s.state), ['ok', 'down']);
    assert.equal(report.services.find((s) => s.id === 'trello').state, 'down');
    assert.equal(report.services.find((s) => s.id === 'github').state, 'ok');
    assert.equal(AboutStatus.summarize(report).state, 'down');
  });

  it('summarizes disturbed services', () => {
    const services = [{ state: 'ok' }, { state: 'warn' }];
    assert.deepEqual(AboutStatus.summarize({ server: [], services }), { state: 'warn', text: '1 service perturbé' });
    assert.equal(AboutStatus.summarize(null).state, 'unknown');
  });
});

describe('status report without network', () => {
  it('says unknown, not down, when nothing at all answers', async () => {
    const { checkServices, resetStatusCache } = await load();
    resetStatusCache();
    const out = await checkServices(async () => { throw new Error('offline'); });
    assert.ok(out.list.every((s) => s.state === 'unknown'));
    resetStatusCache();
  });
});
