'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

const REPLY = {
  title: 'Préparer la réunion de lundi prochain',
  description: 'Ordre du jour et documents prêts pour l’équipe.',
  subtasks: [
    { text: 'Envoyer l’invitation', minutes: 10 },
    { text: 'Rédiger l’ordre du jour', minutes: 30 },
    { text: 'Rédiger l’ordre du jour', minutes: 30 },
    { text: '', minutes: 5 },
    { text: 'Imprimer les documents', minutes: 15 },
  ],
  impact: 7.3,
  ease: 14,
  urgency: 'vite',
  estimateMinutes: 55,
  due: '2026-12-21',
};

describe('TaskPlannerModel', () => {
  let PM;
  before(() => {
    loadComponent('planner/planner-model.js');
    PM = global.TaskPlannerModel;
  });

  it('accepts spelling and accent fixes, refuses rewrites', () => {
    assert.equal(PM.isSpellingFix('Preparer la reunion de lundi', 'Préparer la réunion de lundi'), true);
    assert.equal(PM.isSpellingFix('apeler le plombier', 'Appeler le plombier'), true);
    assert.equal(PM.isSpellingFix('Appeler le plombier', 'Appeler le plombier'), false);
    assert.equal(PM.isSpellingFix('Appeler le plombier', 'Trouver un électricien pour la cuisine'), false);
    assert.equal(PM.isSpellingFix('Courses', 'Faire les courses au marché'), false);
  });

  it('reads a fenced reply, clamps numbers, drops empty and repeated subtasks', () => {
    const p = PM.parseReply('Voici :\n```json\n' + JSON.stringify(REPLY) + '\n```');
    assert.deepEqual(p.subtasks.map((s) => s.text), ['Envoyer l’invitation', 'Rédiger l’ordre du jour', 'Imprimer les documents']);
    assert.equal(p.impact, 7.5);
    assert.equal(p.ease, 10);
    assert.equal(p.urgency, 'vite');
    assert.equal(p.due, '2026-12-21');
    assert.equal(PM.parseReply('pas de json'), null);
    assert.equal(PM.parseReply({ due: '2026-02-31', urgency: 'demain' }).due, '');
    assert.equal(PM.parseReply({ urgency: 'demain' }).urgency, '');
    assert.deepEqual(PM.parseReply({ subtasks: ['Une', 'Deux'] }).subtasks, [], 'two steps is not a project');
  });

  it('fills only the empty fields of a bare new card', () => {
    const p = PM.parseReply(REPLY);
    const patch = PM.planPatch({ name: 'Preparer la reunion de lundi prochain', desc: '', due: '', subtaskCount: 0, inputs: null }, p, '2026-12-18');
    assert.equal(patch.name, 'Préparer la réunion de lundi prochain');
    assert.equal(patch.desc, REPLY.description);
    assert.equal(patch.subtasks.length, 3);
    assert.equal(patch.due, '2026-12-21');
    assert.deepEqual(patch.inputs, { impact: 7.5, ease: 10, empressement: 'vite' });
    assert.equal(patch.estimate, undefined, 'subtasks carry the estimate');
    assert.deepEqual(patch.changes, ['titre', 'description', '3 sous-tâches', 'échéance', 'priorité']);
  });

  it('adds no subtasks to a short one-action title like « Appeler Kate »', () => {
    const p = PM.parseReply(Object.assign({}, REPLY, { title: 'Appeler Kate', description: '' }));
    const patch = PM.planPatch({ name: 'Appeler Kate', desc: '', due: '', subtaskCount: 0, inputs: { impact: 1, ease: 1 } }, p, '2026-12-18');
    assert.equal(patch.subtasks, undefined);
    assert.ok(!patch.changes.some((c) => /sous-tâches/.test(c)));
  });

  it('tells the model to invent nothing and to leave subtasks empty by default', () => {
    const text = PM.buildMessages({ name: 'Appeler Kate' })[0].content;
    assert.match(text, /n’invente rien/);
    assert.match(text, /liste vide par défaut/);
    assert.match(text, /"language"/);
    assert.match(text, /Ne mélange jamais deux langues/);
  });

  it('never overwrites what the person already set', () => {
    const p = PM.parseReply(Object.assign({}, REPLY, { subtasks: [] }));
    const card = {
      name: 'Préparer la réunion de lundi',
      desc: 'Avec Julie',
      due: '2026-12-19',
      subtaskCount: 0,
      inputs: { impact: 2, ease: 3, empressement: 'bientot' },
      estimate: 30,
    };
    const patch = PM.planPatch(card, p, '2026-12-18');
    assert.deepEqual(patch.changes, []);
  });

  it('keeps a due date in the past out, and fills the estimate when there are no subtasks', () => {
    const p = PM.parseReply(Object.assign({}, REPLY, { subtasks: [], due: '2026-12-01' }));
    const patch = PM.planPatch({ name: 'x', desc: 'd', subtaskCount: 0, inputs: { impact: 1, ease: 1 } }, p, '2026-12-18');
    assert.equal(patch.due, undefined);
    assert.equal(patch.estimate, 55);
    assert.deepEqual(patch.inputs, { empressement: 'vite' });
  });

  it('puts the card and its context in the prompt', () => {
    const msgs = PM.buildMessages({ name: 'Faire X', lists: ['À faire'], neighbours: ['Y'], today: '2026-12-18' });
    assert.equal(msgs[0].role, 'system');
    const ctx = JSON.parse(msgs[0].content.slice(msgs[0].content.lastIndexOf('\n') + 1));
    assert.equal(ctx.card.title, 'Faire X');
    assert.deepEqual(ctx.statuses, ['À faire']);
    assert.deepEqual(ctx.otherTasksOnBoard, ['Y']);
    assert.equal(ctx.today, '2026-12-18');
  });
});

describe('TaskPlanner.run', () => {
  let TP;
  let store;
  let card;
  let calls;

  function fakeT() {
    return {
      get: async (scope, vis, key) => store[scope + '/' + key],
      set: async (scope, vis, key, v) => { store[scope + '/' + key] = v; },
      lists: async () => [{ id: 'L1', name: 'À faire' }],
      cards: async () => [{ id: 'c1', name: card.name }, { id: 'c2', name: 'Autre tâche' }],
    };
  }

  before(() => {
    global.document = Object.assign(global.document || {}, { body: null });
    global.PriorityAgent = {
      getProvider: async () => ({ model: 'm', baseUrl: 'x', apiKey: 'k' }),
      isConfigured: () => true,
      modelForTier: (p, tier) => 'model-' + tier,
      chatCompletions: async (p, messages, opts) => {
        calls.push(opts);
        return { content: JSON.stringify(REPLY) };
      },
    };
    global.PriorityTrello = {
      DEFAULT_INPUTS: { impact: 5, ease: 5, empressement: 'aucun' },
      restGetCardJson: async () => ({ name: card.name, desc: card.desc, due: card.due, idList: 'L1' }),
      restPutCard: async (t, id, body) => {
        Object.keys(body).forEach((k) => { card[k] = body[k]; });
        return { ok: true };
      },
      getCardInputsById: async () => card.inputs,
      saveCardInputsById: async (t, id, inputs) => { card.inputs = Object.assign({}, card.inputs, inputs); },
    };
    global.CompletionTrello = {
      generateId: (() => { let n = 0; return () => 'i' + n++; })(),
      normalizeCompletionData: (d) => d,
      getCardCompletionById: async () => card.completion,
      saveCardCompletionById: async (t, id, data) => { card.completion = data; },
    };
    loadComponent('planner/planner-model.js');
    loadComponent('planner/planner.js');
    TP = global.TaskPlanner;
  });

  function reset() {
    store = {};
    calls = [];
    card = { name: 'Preparer la reunion de lundi prochain', desc: '', due: null, inputs: null, completion: { items: [] } };
  }

  it('fills a new card with the capable model, and Annuler puts it back', async () => {
    reset();
    const res = await TP.run(fakeT(), 'c1');
    assert.equal(calls[0].model, 'model-capable');
    assert.equal(card.name, 'Préparer la réunion de lundi prochain');
    assert.equal(card.desc, REPLY.description);
    assert.deepEqual(card.completion.items.map((i) => i.text), ['Envoyer l’invitation', 'Rédiger l’ordre du jour', 'Imprimer les documents']);
    assert.equal(card.completion.items[0].estimatedMinutes, 10);
    assert.equal(card.inputs.empressement, 'vite');
    await res.undo();
    assert.equal(card.name, 'Preparer la reunion de lundi prochain');
    assert.equal(card.desc, '');
    assert.deepEqual(card.completion.items, []);
    assert.equal(card.due, null);
    assert.deepEqual(card.inputs, { impact: 5, ease: 5, empressement: 'aucun' });
  });

  it('does nothing when switched off in the settings', async () => {
    reset();
    const t = fakeT();
    await TP.setEnabled(t, false);
    assert.equal(await TP.run(t, 'c1'), null);
    assert.equal(calls.length, 0);
    assert.equal(card.desc, '');
  });
});
