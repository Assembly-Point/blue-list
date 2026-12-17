'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const Model = require('../components/roadmap/roadmap-model.js');
const { parseHandoff, buildRoadmap } = require('../scripts/roadmap-build.js');

const coreUrl = pathToFileURL(path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'roadmap.js')).href;
const A = 'voter-aaaaaaaaaaaaaaaa';
const B = 'voter-bbbbbbbbbbbbbbbb';

test('a fresh board is seeded once and sorted by votes', async () => {
  const { applyRoadmap, emptyState, SEED } = await import(coreUrl);
  const state = emptyState();
  const first = applyRoadmap(state, { type: 'list', voter: A }, 1000).result.ideas;
  assert.equal(first.length, SEED.length);
  applyRoadmap(state, { type: 'vote', id: 'seed-url', voter: A }, 2000);
  applyRoadmap(state, { type: 'vote', id: 'seed-url', voter: B }, 2000);
  const again = applyRoadmap(state, { type: 'list', voter: A }, 3000).result.ideas;
  assert.equal(again.length, SEED.length);
  assert.equal(again[0].id, 'seed-url');
  assert.equal(again[0].votes, 2);
  assert.equal(again[0].voted, true);
});

test('a vote is one per voter and toggles off', async () => {
  const { applyRoadmap, emptyState } = await import(coreUrl);
  const state = emptyState();
  const on = applyRoadmap(state, { type: 'vote', id: 'seed-calendar', voter: A }).result.idea;
  assert.deepEqual([on.votes, on.voted], [1, true]);
  const off = applyRoadmap(state, { type: 'vote', id: 'seed-calendar', voter: A }).result.idea;
  assert.deepEqual([off.votes, off.voted], [0, false]);
  assert.equal(applyRoadmap(state, { type: 'vote', id: 'nope', voter: A }).result.error, 'not_found');
});

test('a done idea refuses votes', async () => {
  const { applyRoadmap, emptyState } = await import(coreUrl);
  const state = emptyState();
  applyRoadmap(state, { type: 'list', voter: A });
  state.ideas['seed-url'].status = 'done';
  assert.equal(applyRoadmap(state, { type: 'vote', id: 'seed-url', voter: A }).result.error, 'closed');
});

test('a new idea is trimmed, voted by its author, and checked', async () => {
  const { applyRoadmap, emptyState, LIMITS } = await import(coreUrl);
  const state = emptyState();
  const added = applyRoadmap(state, { type: 'add', title: '  Mode   sombre  ', body: ' x ', voter: A }).result.idea;
  assert.equal(added.title, 'Mode sombre');
  assert.deepEqual([added.votes, added.voted, added.mine, added.status], [1, true, true, 'idea']);
  assert.equal(applyRoadmap(state, { type: 'add', title: 'MODE SOMBRE', voter: B }).result.error, 'duplicate');
  assert.equal(applyRoadmap(state, { type: 'add', title: 'ab', voter: B }).result.error, 'title_short');
  for (let i = 1; i < LIMITS.ideasPerVoter; i += 1) assert.ok(applyRoadmap(state, { type: 'add', title: 'Idee numero ' + i, voter: A }).result.idea);
  assert.equal(applyRoadmap(state, { type: 'add', title: 'Une de trop', voter: A }).result.error, 'too_many');
  const seen = applyRoadmap(state, { type: 'list', voter: B }).result.ideas.find((i) => i.id === added.id);
  assert.deepEqual([seen.mine, seen.voted], [false, false]);
});

test('the HTTP handler refuses a bad voter and a cross-site write', async () => {
  const { handleRoadmap, applyRoadmap, emptyState } = await import(coreUrl);
  const state = emptyState();
  const env = { WORK_STORE: { idFromName: () => 'x', get: () => ({ roadmapApply: async (op) => applyRoadmap(state, op).result }) } };
  const call = (method, p, headers, body) => handleRoadmap(new Request('https://bluelist.io' + p, { method, headers, body }), env);
  assert.equal((await call('GET', '/roadmap/api/ideas', {})).status, 400);
  assert.equal((await call('GET', '/roadmap/api/ideas', { 'x-voter': A })).status, 200);
  assert.equal((await call('POST', '/roadmap/api/ideas/seed-url/vote', { 'x-voter': A, origin: 'https://evil.example' })).status, 403);
  const ok = await call('POST', '/roadmap/api/ideas/seed-url/vote', { 'x-voter': A, origin: 'https://bluelist.io' });
  assert.equal((await ok.json()).idea.votes, 1);
  const dup = await call('POST', '/roadmap/api/ideas', { 'x-voter': A, origin: 'https://bluelist.io' }, JSON.stringify({ title: 'Vue Calendrier' }));
  assert.equal(dup.status, 409);
  assert.equal((await call('GET', '/roadmap/api/other', { 'x-voter': A })).status, 404);
});

test('handoff plan checkboxes become a percentage', () => {
  const text = '# Mon projet\n\n## Asked\nFaire le truc.\n\n## Plan\n- [x] un\n- [X] deux\n- [ ] trois\n- [ ] quatre\n\n## Decisions\n- [ ] not a plan step\n';
  const p = parseHandoff('2026-12-16-1200-claude-truc.md', text);
  assert.deepEqual([p.title, p.done, p.total, p.percent, p.summary], ['Mon projet', 2, 4, 50, 'Faire le truc.']);
  assert.equal(parseHandoff('MEMORY.md', text), null);
  assert.equal(parseHandoff('2026-12-16-1200-claude-x.md', '# T\n\n## Plan\nno boxes'), null);
});

test('buildRoadmap lists ongoing projects before finished ones', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-'));
  fs.writeFileSync(path.join(dir, '2026-12-16-1000-claude-old-done.md'), '# Done\n## Plan\n- [x] a\n');
  fs.writeFileSync(path.join(dir, '2026-12-10-1000-claude-open.md'), '# Open\n## Plan\n- [x] a\n- [ ] b\n');
  fs.writeFileSync(path.join(dir, 'OPEN.md'), '- nothing');
  assert.deepEqual(buildRoadmap(dir).map((p) => p.title), ['Open', 'Done']);
  assert.deepEqual(buildRoadmap(path.join(dir, 'missing')), []);
});

test('the page state round-trips through the address', () => {
  assert.deepEqual(Model.readState(''), { tab: 'ideas', status: '', sort: 'top' });
  assert.deepEqual(Model.readState('?tab=projects&status=planned&sort=new'), { tab: 'projects', status: 'planned', sort: 'new' });
  assert.deepEqual(Model.readState('?tab=x&status=zzz&sort=y'), { tab: 'ideas', status: '', sort: 'top' });
  assert.equal(Model.writeState({ tab: 'ideas', status: '', sort: 'top' }), '');
  assert.equal(Model.writeState({ tab: 'projects', status: 'open', sort: 'new' }), '?tab=projects&status=open&sort=new');
});

test('filters, sorting and optimistic votes', () => {
  const ideas = [
    { id: 'a', status: 'idea', votes: 1, createdAt: 1, voted: false },
    { id: 'b', status: 'done', votes: 5, createdAt: 2, voted: false },
    { id: 'c', status: 'planned', votes: 5, createdAt: 3, voted: true },
  ];
  assert.deepEqual(Model.visibleIdeas(ideas, { status: '', sort: 'top' }).map((i) => i.id), ['c', 'b', 'a']);
  assert.deepEqual(Model.visibleIdeas(ideas, { status: 'open', sort: 'new' }).map((i) => i.id), ['c', 'a']);
  assert.equal(Model.countByStatus(ideas).open, 2);
  assert.deepEqual(Model.flipVote(ideas[2]), { id: 'c', status: 'planned', votes: 4, createdAt: 3, voted: false });
  assert.equal(Model.withIdea(ideas, { id: 'z', votes: 0 }).length, 4);
});

test('the roadmap keeps the app address: its own keys change, ?section= and Trello keys stay', () => {
  assert.equal(Model.writeSearch('?section=roadmap', { tab: 'ideas', status: '', sort: 'top' }), '?section=roadmap');
  assert.equal(Model.writeSearch('?section=roadmap&tab=ideas&status=done', { tab: 'projects', status: '', sort: 'new' }), '?section=roadmap&tab=projects&sort=new');
  assert.equal(Model.writeSearch('?board=abc&tab=projects', { tab: 'ideas', status: '', sort: 'top' }), '?board=abc');
});
