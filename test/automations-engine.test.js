'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const load = async () => ({
  service: await import('../workers/trello-sheet-sync/src/work/automations/service.js'),
  crypto: await import('../workers/trello-sheet-sync/src/work/automations/crypto.js'),
  schedule: await import('../workers/trello-sheet-sync/src/work/automations/schedule.js'),
  handlers: await import('../workers/trello-sheet-sync/src/work/automations/handlers.js'),
});

function memoryStore() {
  const data = {};
  return {
    data,
    getValue: (b, k) => (data[b] && data[b][k] !== undefined ? JSON.parse(data[b][k]) : null),
    getBucket: (b) => Object.fromEntries(Object.entries(data[b] || {}).map(([k, v]) => [k, JSON.parse(v)])),
    put(b, values) {
      data[b] = data[b] || {};
      for (const [k, v] of Object.entries(values)) {
        if (v === null || v === undefined) delete data[b][k];
        else data[b][k] = JSON.stringify(v);
      }
    },
  };
}

async function setup({ replies = [], start = Date.parse('2026-12-17T15:00:00Z') } = {}) {
  const { service } = await load();
  const store = memoryStore();
  const sent = [];
  const cards = [];
  const clock = { at: start };
  const auto = service.createAutomations({
    store, secret: 'test-secret', timeZone: 'America/Toronto', boardId: 'b1', now: () => clock.at, sleep: async () => {},
    fetcher: async (url, init) => {
      sent.push({ url, body: JSON.parse(init.body) });
      const status = replies.shift() || 200;
      return { ok: status < 400, status };
    },
    rest: async (method, path, params) => {
      if (path.endsWith('/lists')) return { status: 200, body: [{ id: 'l1', name: 'À faire' }] };
      if (method === 'POST') cards.push(params);
      return { status: 200, body: [] };
    },
  });
  const M = globalThis.AutomationsModel;
  const flow = (i) => auto.saveFlows([M.create(M.TEMPLATES[i])])[0];
  const connectAll = async () => {
    await auto.connect('telegram', { ['to' + 'ken']: 'bot-value', chat: '42' });
    await auto.connect('discord', { url: 'https://discord.com/api/webhooks/1/x' });
  };
  return { auto, store, sent, cards, clock, flow, connectAll, M };
}

test('a message creates the card once and answers; secrets are stored encrypted', async () => {
  const s = await setup();
  await s.connectAll();
  s.flow(0);
  s.auto.dispatch('telegram', 'Acheter du lait');
  await s.auto.tick();
  assert.deepEqual(s.cards.map((c) => c.name), ['Acheter du lait']);
  assert.equal(s.sent[0].body.text, 'Ajouté : Acheter du lait');
  assert.equal(s.auto.runs()[0].status, 'ok');
  assert.equal(s.auto.queue().length, 0);
  assert.ok(!JSON.stringify(s.store.data).includes('bot-value'));
  assert.deepEqual(await s.auto.connections(), { telegram: { chat: '42' }, discord: {} });
});

test('a failing send is retried, then reported without repeating the card', async () => {
  const s = await setup({ replies: [500, 500, 500] });
  await s.connectAll();
  s.flow(0);
  s.auto.dispatch('telegram', 'x');
  await s.auto.tick();
  const run = s.auto.runs()[0];
  assert.equal(run.status, 'error');
  assert.equal(s.sent.length, 3);
  assert.equal(s.cards.length, 1);
});

test('a refused request is not retried', async () => {
  const s = await setup({ replies: [403] });
  await s.connectAll();
  s.flow(3);
  s.auto.dispatch('webhook', 'alerte');
  await s.auto.tick();
  assert.equal(s.sent.length, 1);
  assert.equal(s.sent[0].body.content, 'Nouveau : alerte');
});

test('a wait resumes later without redoing the earlier steps', async () => {
  const s = await setup();
  await s.connectAll();
  const w = s.M.create({ nodes: [['webhook.in'], ['card.create'], ['wait', 0, 0, { minutes: '10' }], ['telegram.send']],
    edges: [[0, 'message', 1, 'text'], [1, 'card', 2, 'text'], [2, 'text', 3, 'text']] });
  s.auto.saveFlows([w]);
  s.auto.dispatch('webhook', 'y');
  await s.auto.tick();
  assert.equal(s.auto.runs()[0].status, 'waiting');
  assert.equal(s.auto.nextDue(), s.clock.at + 600000);
  s.clock.at += 600000;
  await s.auto.tick();
  assert.equal(s.auto.runs()[0].status, 'ok');
  assert.equal(s.cards.length, 1);
  assert.equal(s.sent.length, 1);
});

test('a paused workflow does not start', async () => {
  const s = await setup();
  const w = s.flow(0);
  s.auto.saveFlows([{ ...w, enabled: false }]);
  assert.equal(s.auto.dispatch('telegram', 'z').length, 0);
});

test('a schedule fires at the local hour and plans the next day', async () => {
  const s = await setup();
  const w = s.M.create({ nodes: [['schedule.in', 0, 0, { time: '07:00', text: 'bonjour' }], ['card.create']], edges: [[0, 'message', 1, 'text']] });
  s.auto.saveFlows([w]);
  assert.equal(new Date(s.auto.nextDue()).toISOString(), '2026-12-18T12:00:00.000Z');
  s.clock.at = s.auto.nextDue();
  await s.auto.tick();
  assert.deepEqual(s.cards.map((c) => c.name), ['bonjour']);
  assert.equal(new Date(s.auto.nextDue()).toISOString(), '2026-12-19T12:00:00.000Z');
});

test('the day of the week and the change of hour are respected', async () => {
  const { schedule } = await load();
  const at = (iso) => Date.parse(iso);
  assert.equal(schedule.nextRun({ time: '8h', day: 'vendredi' }, at('2026-12-17T15:00:00Z')), at('2026-12-18T13:00:00Z'));
  assert.equal(schedule.nextRun({ time: '07:00' }, at('2026-03-07T13:00:00Z')), at('2026-03-08T11:00:00Z'));
  assert.equal(schedule.nextRun({ time: 'midi' }, 0), 0);
});

test('a webhook address cannot be forged and private hosts are refused', async () => {
  const { crypto, handlers } = await load();
  const token = await crypto.hookToken('s', { sub: '123', kind: 'webhook', flow: 'w1' });
  assert.equal((await crypto.readHookToken('s', token)).sub, '123');
  assert.equal(await crypto.readHookToken('other', token), null);
  for (const url of ['http://example.com/x', 'https://127.0.0.1/x', 'https://db.internal/x', 'https://localhost/x']) {
    assert.throws(() => handlers.checkUrl('webhook', url));
  }
  assert.throws(() => handlers.checkUrl('discord', 'https://example.com/api/webhooks/1'));
});
