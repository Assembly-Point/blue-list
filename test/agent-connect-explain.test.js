'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { AgentConnect } = require('../components/agent/agent-connect.js');
const explain = AgentConnect.explain;

test('a refused key says so', () => {
  assert.match(explain('Incorrect API key provided: sk-x.', 'OpenAI'), /Clé refusée par OpenAI/);
});

test('a key on an account without credit asks to add credit', () => {
  assert.match(explain('You exceeded your current quota, please check your plan and billing details.', 'OpenAI'), /pas de crédit/);
});

test('an unknown error is kept as is', () => {
  assert.strictEqual(explain('Boom', 'OpenAI'), 'Boom');
});
