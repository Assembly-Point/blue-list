/*
 * Role: the background planner. PriorityTrello.createCard calls TaskPlanner.schedule(t, cardId) for every new task;
 * a moment later (so the composer's own writes land first) the card is sent to the member's AI on its most capable
 * tier, and the empty fields are filled: spelling of the title, description, ordered subtasks, impact, ease,
 * urgency, estimate, due date. Nothing the person typed is overwritten (TaskPlannerModel.planPatch), the card is read
 * again just before writing, and a toast offers Annuler, which puts the card back as it was.
 *
 *   TaskPlanner.schedule(t, cardId)          queue a new card (no-op when off or when no AI is connected)
 *   TaskPlanner.isEnabled(t) / setEnabled(t, on)
 *   TaskPlanner.bindToggle(checkbox, t)      Réglages > Assistant
 *
 * Runs in the page that created the card: closing it before the reply arrives drops that card's pass.
 */
(function (global) {
  'use strict';

  var SETTINGS_KEY = 'blue-list/planner';
  var START_DELAY_MS = 2500; // NewCard writes the description, due date and urgency right after the card exists
  var AGENT_WAIT_MS = 15000; // pages that get the agent from assistant-dock-boot load it after first paint
  var MAX_PENDING = 5; // a paste of many rows is an import, not new tasks to plan one by one: the rest are skipped
  var TOAST_MS = 10000;

  var queue = [];
  var queued = {};
  var running = false;

  function M() { return global.TaskPlannerModel; }
  function PT() { return global.PriorityTrello; }
  function CT() { return global.CompletionTrello; }

  function sleep(ms) { return new Promise(function (r) { global.setTimeout(r, ms); }); }

  function todayIso() {
    var d = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  async function isEnabled(t) {
    try {
      var s = await t.get('member', 'private', SETTINGS_KEY);
      return !(s && s.enabled === false);
    } catch (e) {
      return true;
    }
  }

  function setEnabled(t, on) {
    return t.set('member', 'private', SETTINGS_KEY, { enabled: !!on });
  }

  async function agent() {
    var waited = 0;
    while (!global.PriorityAgent && waited < AGENT_WAIT_MS) {
      await sleep(500);
      waited += 500;
    }
    return global.PriorityAgent || null;
  }

  function schedule(t, cardId) {
    var id = String(cardId || '');
    if (!t || !id || queued[id] || !M() || !PT()) return false;
    if (queue.length >= MAX_PENDING) return false;
    queued[id] = true;
    queue.push({ t: t, id: id });
    if (!running) drain();
    return true;
  }

  async function drain() {
    running = true;
    await sleep(START_DELAY_MS);
    while (queue.length) {
      var job = queue.shift();
      try {
        await planCard(job.t, job.id);
      } catch (err) {
        console.warn('[blue-list:planner] card ' + job.id, err);
      }
      delete queued[job.id];
    }
    running = false;
  }

  /** The card as it stands: what planPatch compares against, and what Annuler restores. */
  async function readCard(t, id) {
    var json = await PT().restGetCardJson(t, id, 'fields=name,desc,due,idList,closed');
    if (!json || json.closed) return null;
    var inputs = null;
    try { inputs = await PT().getCardInputsById(t, id); } catch (e) { inputs = null; }
    var completion = { items: [] };
    if (CT() && CT().getCardCompletionById) {
      try { completion = await CT().getCardCompletionById(t, id); } catch (e) { completion = { items: [] }; }
    }
    return {
      id: id,
      name: json.name || '',
      desc: json.desc || '',
      due: json.due ? String(json.due).slice(0, 10) : (inputs && inputs.dueDate) || '',
      idList: json.idList || '',
      inputs: inputs,
      completion: completion,
      subtaskCount: (completion.items || []).length,
      estimate: completion.estimatedMinutes || null,
    };
  }

  async function boardContext(t, card) {
    var lists = [];
    var neighbours = [];
    try {
      var all = await t.lists('id', 'name');
      lists = all.map(function (l) { return l.name; });
      var here = all.filter(function (l) { return l.id === card.idList; })[0];
      card.list = here ? here.name : '';
    } catch (e) { /* lists are only a hint */ }
    try {
      var cards = await t.cards('id', 'name', 'closed');
      neighbours = cards
        .filter(function (c) { return c.id !== card.id && !c.closed && c.name && !/^(\uD83D\uDCC4|\uD83E\uDDE9)/.test(c.name); })
        .slice(-25)
        .map(function (c) { return c.name; });
    } catch (e) { /* idem */ }
    return { lists: lists, neighbours: neighbours };
  }

  async function ask(Agent, t, card) {
    var provider = await Agent.getProvider(t);
    if (!Agent.isConfigured(provider)) return null;
    var ctx = await boardContext(t, card);
    var messages = M().buildMessages({
      name: card.name,
      desc: card.desc,
      due: card.due,
      list: card.list,
      lists: ctx.lists,
      neighbours: ctx.neighbours,
      subtasks: (card.completion.items || []).map(function (i) { return i.text; }),
      inputs: card.inputs,
      estimate: card.estimate,
      today: todayIso(),
    });
    var model = Agent.modelForTier ? Agent.modelForTier(provider, 'capable') : provider.model;
    var res = await Agent.chatCompletions(provider, messages, { jsonMode: true, model: model, max_tokens: 1500, temperature: 0.2 });
    return M().parseReply(res && res.content);
  }

  function completionWith(card, patch) {
    var C = CT();
    var data = Object.assign({}, card.completion || { items: [] });
    if (patch.subtasks) {
      data.items = patch.subtasks.map(function (s) {
        var item = { id: C.generateId(), text: s.text, progress: 0 };
        if (s.minutes) item.estimatedMinutes = s.minutes;
        return item;
      });
      delete data.progress;
      delete data.estimatedMinutes;
    } else if (patch.estimate) {
      data.estimatedMinutes = patch.estimate;
    }
    return C.normalizeCompletionData(data);
  }

  async function write(t, card, patch) {
    var id = card.id;
    var rest = {};
    if (patch.name) rest.name = patch.name;
    if (patch.desc) rest.desc = patch.desc;
    if (Object.keys(rest).length) await PT().restPutCard(t, id, rest);
    if (patch.due) {
      if (global.GanttTrello && global.GanttTrello.saveCardDates) await global.GanttTrello.saveCardDates(t, id, { dueDate: patch.due });
      else await PT().restPutCard(t, id, { due: patch.due + 'T21:00:00.000Z' });
    }
    if (patch.inputs) {
      await PT().saveCardInputsById(t, id, patch.inputs, { syncDue: false, autoSort: false, skipStatutAutoMove: true });
    }
    if ((patch.subtasks || patch.estimate) && CT() && CT().saveCardCompletionById) {
      await CT().saveCardCompletionById(t, id, completionWith(card, patch));
    }
  }

  /** Puts back every field the pass wrote, from the snapshot taken just before. */
  async function undo(t, before, patch) {
    var id = before.id;
    var rest = {};
    if (patch.name) rest.name = before.name;
    if (patch.desc) rest.desc = before.desc;
    if (Object.keys(rest).length) await PT().restPutCard(t, id, rest);
    if (patch.due) {
      // saveCardDates with no due clears it in Trello and in the stored inputs; a start date stays.
      var start = before.inputs && before.inputs.startDate ? { startDate: before.inputs.startDate } : {};
      if (global.GanttTrello && global.GanttTrello.saveCardDates) await global.GanttTrello.saveCardDates(t, id, start);
      else await PT().restPutCard(t, id, { due: null });
    }
    if (patch.inputs) {
      var defaults = PT().DEFAULT_INPUTS || {};
      var back = {};
      Object.keys(patch.inputs).forEach(function (k) {
        var was = before.inputs && before.inputs[k] != null ? before.inputs[k] : defaults[k];
        if (was != null) back[k] = was;
      });
      if (Object.keys(back).length) {
        await PT().saveCardInputsById(t, id, back, { syncDue: false, autoSort: false, skipStatutAutoMove: true });
      }
    }
    if ((patch.subtasks || patch.estimate) && CT()) await CT().saveCardCompletionById(t, id, before.completion);
  }

  /** One pass on one card. Returns null when nothing was written, else { patch, undo() }. */
  async function planCard(t, id) {
    if (!(await isEnabled(t))) return null;
    var Agent = await agent();
    if (!Agent || !Agent.chatCompletions) return null;
    var first = await readCard(t, id);
    if (!first) return null;
    var proposal = await ask(Agent, t, first);
    if (!proposal) return null;
    // The person may have typed while the model was thinking: compare against the card as it is now.
    var now = await readCard(t, id);
    if (!now) return null;
    var patch = M().planPatch(now, proposal, todayIso());
    if (!patch.changes.length) return null;
    try {
      await write(t, now, patch);
    } catch (err) {
      toast('L\u2019IA n\u2019a pas pu compl\u00e9ter \u00ab\u00a0' + now.name + '\u00a0\u00bb.', null);
      throw err;
    }
    function putBack() { return undo(t, now, patch); }
    toast(M().summary(patch.name || now.name, patch.changes), function () {
      return putBack().catch(function (err) {
        console.warn('[blue-list:planner] undo ' + id, err);
        toast('Annulation impossible pour \u00ab\u00a0' + now.name + '\u00a0\u00bb.', null);
      });
    });
    return { patch: patch, undo: putBack };
  }

  var toastEl = null;
  var toastTimer = null;

  function hideToast() {
    global.clearTimeout(toastTimer);
    if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
    toastEl = null;
  }

  /** Same look and place as the history toast (Annuler on the right), so it reads as part of the app. */
  function toast(message, onUndo) {
    var doc = global.document;
    if (!doc || !doc.body) return;
    hideToast();
    toastEl = doc.createElement('div');
    toastEl.className = 'tp-planner-toast';
    toastEl.setAttribute('role', 'status');
    var icon = doc.createElement('i');
    icon.className = 'ti ti-sparkles';
    icon.setAttribute('aria-hidden', 'true');
    var msg = doc.createElement('span');
    msg.className = 'tp-planner-toast-msg';
    msg.textContent = message;
    toastEl.appendChild(icon);
    toastEl.appendChild(msg);
    if (onUndo) {
      var btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'tp-planner-toast-btn';
      btn.innerHTML = '<i class="ti ti-arrow-back-up" aria-hidden="true"></i><span>Annuler</span>';
      btn.addEventListener('click', function () {
        hideToast();
        onUndo();
      });
      toastEl.appendChild(btn);
    }
    var VS = global.ViewShell;
    var px = VS && typeof VS.dockBottom === 'function' ? VS.dockBottom(12) : null;
    if (px != null) toastEl.style.bottom = px + 'px';
    doc.body.appendChild(toastEl);
    toastTimer = global.setTimeout(hideToast, TOAST_MS);
  }

  function bindToggle(input, t) {
    if (!input || !t) return;
    isEnabled(t).then(function (on) { input.checked = on; });
    input.addEventListener('change', function () {
      var want = input.checked;
      setEnabled(t, want).catch(function () { input.checked = !want; });
    });
  }

  global.TaskPlanner = {
    schedule: schedule,
    run: planCard,
    isEnabled: isEnabled,
    setEnabled: setEnabled,
    bindToggle: bindToggle,
  };
})(typeof window !== 'undefined' ? window : this);
