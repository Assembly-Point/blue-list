'use strict';

const { it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent, clearComponentCache } = require('./helpers/load');

const realFetch = global.fetch;
afterEach(() => { global.fetch = realFetch; });

function setup(responder) {
  clearComponentCache();
  delete global.PriorityAgent;
  const Agent = loadComponent('agent/agent.js').PriorityAgent;
  const bodies = [];
  global.fetch = async (url, init) => {
    bodies.push(JSON.parse(init.body));
    const [status, payload] = responder(bodies[bodies.length - 1]);
    return { ok: status < 400, status, text: async () => JSON.stringify(payload) };
  };
  return { Agent, bodies };
}

const provider = { preset: 'openrouter', apiKey: 'k', model: 'openai/gpt-5.4-mini' };
const refused = [402, { error: { message: "This request's maximum cost exceeds your available credits." } }];
const ok = [200, { choices: [{ message: { content: 'ok' } }] }];
const ask = [{ role: 'user', content: 'x' }];

it('falls back to the free router when OpenRouter refuses for credits', async () => {
  const { Agent, bodies } = setup((b) => (b.model === 'openrouter/free' ? ok : refused));
  const out = await Agent.chatCompletions(provider, ask, {});
  assert.equal(out.content, 'ok');
  assert.deepEqual(bodies.map((b) => b.max_tokens), [4000, 1500, 1500]);
});

it('says in French that credits ran out when the free router refuses too', async () => {
  const { Agent } = setup(() => refused);
  await assert.rejects(Agent.chatCompletions(provider, ask, {}), /Crédits épuisés/);
});

it('keeps a Gemini model as chosen', () => {
  const { Agent } = setup(() => ok);
  const gemini = Agent.normalizeProvider({ preset: 'gemini', apiKey: 'k' });
  assert.equal(Agent.resolveChatModel(gemini, [], 'efficient'), 'gemini-flash-latest');
  assert.equal(Agent.classifyModelClass('gemini-flash-latest'), 'unknown');
});
