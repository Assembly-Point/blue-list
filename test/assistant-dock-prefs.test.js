'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

describe('AssistantDockPrefs', () => {
  let P;
  before(() => {
    loadComponent('shared/assistant-dock-prefs.js');
    P = global.AssistantDockPrefs;
  });

  it('falls back to the current behaviour for missing or invalid values', () => {
    assert.deepEqual(P.normalize(null), { tools: 'all', power: 'balanced', context: 'standard', model: 'auto' });
    assert.deepEqual(P.normalize({ tools: 'root', power: 9, context: '', model: '  ' }), P.defaults());
  });

  it('keeps a valid choice and trims the model id', () => {
    const p = P.normalize({ tools: 'read', power: 'deep', context: 'wide', model: ' gpt-5.4 ' });
    assert.deepEqual(p, { tools: 'read', power: 'deep', context: 'wide', model: 'gpt-5.4' });
  });

  it('maps tools access to the board changes the AI may write', () => {
    assert.deepEqual(P.runOptions({ tools: 'read' }, null).allow, []);
    assert.deepEqual(P.runOptions({ tools: 'write' }, null).allow, ['create', 'update']);
    assert.deepEqual(P.runOptions({ tools: 'all' }, null).allow, ['create', 'update', 'delete']);
  });

  it('maps context size to a card count', () => {
    assert.equal(P.runOptions({ context: 'none' }, null).contextCards, 0);
    assert.equal(P.runOptions({ context: 'focus' }, null).contextCards, 20);
    assert.equal(P.runOptions({ context: 'wide' }, null).contextCards, 150);
  });

  it('asks for reasoning effort only from models that understand it', () => {
    const deep = (model, provider) => P.runOptions({ power: 'deep', model }, provider).llm;
    assert.equal(deep('auto', { model: 'gpt-5.4-mini' }).reasoningEffort, 'high');
    assert.equal(deep('openai/gpt-5.4', null).reasoningEffort, 'high');
    assert.equal(deep('gpt-4.1', null).reasoningEffort, undefined);
    assert.equal(P.runOptions({ power: 'balanced' }, { model: 'gpt-5.4-mini' }).llm.reasoningEffort, undefined);
    assert.equal(P.runOptions({ power: 'fast' }, { model: 'gpt-5.4-mini' }).llm.reasoningEffort, 'low');
  });

  it('sends the chosen model, and none for Auto', () => {
    assert.equal(P.runOptions({ model: 'gpt-4.1' }, null).llm.model, 'gpt-4.1');
    assert.equal('model' in P.runOptions({ model: 'auto' }, null).llm, false);
  });

  it('lists the connected model even when it is not in the curated list', () => {
    const list = P.modelChoices({ preset: 'custom', model: 'my-local-model' });
    assert.deepEqual(list, [{ id: 'my-local-model', label: 'My local model' }]);
  });

  it('names a model the way people read it, never as a raw provider path', () => {
    assert.equal(P.modelLabel('openai/gpt-5-mini'), 'GPT-5 mini');
    assert.equal(P.modelLabel('gpt-5.4-nano'), 'GPT-5.4 nano');
    assert.equal(P.modelLabel('anthropic/claude-sonnet'), 'Claude sonnet');
    assert.equal(P.modelLabel(''), '');
    assert.deepEqual(P.modelChoices({ preset: 'custom', model: 'openai/gpt-5-mini' }), [{ id: 'openai/gpt-5-mini', label: 'GPT-5 mini' }]);
  });
});
