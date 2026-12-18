/*
 * Role: the assistant box's own settings (tools access, power, context size, model), kept in this browser.
 * Pure logic, no DOM: the popover (assistant-dock-settings.js) edits them, the dock turns them into
 * options for KanbanAI.run (llm = model call, allow = which board changes may be written, contextCards).
 *
 *   AssistantDockPrefs.load() / save(p) / normalize(p) / defaults()
 *   AssistantDockPrefs.runOptions(p, provider) -> { llm, allow, access, contextCards }
 *   AssistantDockPrefs.modelChoices(provider) -> [{ id, label }]
 *   AssistantDockPrefs.modelLabel(id) -> readable name ("openai/gpt-5-mini" -> "GPT-5 mini")
 */
(function (global) {
  'use strict';

  var KEY = 'tp-assistant-dock-prefs-v1';

  var TOOLS = ['read', 'write', 'all'];
  var POWER = ['fast', 'balanced', 'deep'];
  var CONTEXT = ['none', 'focus', 'standard', 'wide'];

  var DEFAULTS = { tools: 'all', power: 'balanced', context: 'standard', model: 'auto' };

  /** Board changes each access level lets the AI write. Answers, guides and reminders never touch the board. */
  var ALLOW = {
    read: [],
    write: ['create', 'update'],
    all: ['create', 'update', 'delete']
  };
  var POWER_CALL = {
    fast: { reasoningEffort: 'low', max_tokens: 800, temperature: 0.2 },
    balanced: { reasoningEffort: '', max_tokens: 1500, temperature: 0.2 },
    deep: { reasoningEffort: 'high', max_tokens: 3500, temperature: 0.2 }
  };
  var CONTEXT_CARDS = { none: 0, focus: 20, standard: 60, wide: 150 };

  function pick(list, value, fallback) {
    return list.indexOf(value) >= 0 ? value : fallback;
  }

  function normalize(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    return {
      tools: pick(TOOLS, src.tools, DEFAULTS.tools),
      power: pick(POWER, src.power, DEFAULTS.power),
      context: pick(CONTEXT, src.context, DEFAULTS.context),
      model: typeof src.model === 'string' && src.model.trim() ? src.model.trim().slice(0, 120) : DEFAULTS.model
    };
  }

  function load() {
    try {
      return normalize(JSON.parse(global.localStorage.getItem(KEY) || 'null'));
    } catch (e) {
      return normalize(null);
    }
  }

  function save(prefs) {
    var p = normalize(prefs);
    try {
      global.localStorage.setItem(KEY, JSON.stringify(p));
    } catch (e) {
      /* private mode: the choice lasts until the page closes */
    }
    return p;
  }

  /** Reasoning effort is only understood by GPT-5 and o-series models. */
  function reasons(modelId) {
    return /^(?:[a-z0-9_-]+\/)?(?:gpt-5|o\d)/i.test(String(modelId || ''));
  }

  /**
   * A model id as people read it: the label of a known model, otherwise the id without its provider prefix
   * ("openai/gpt-5-mini" -> "GPT-5 mini"), so the chip never shows a raw path.
   */
  function modelLabel(modelId) {
    var id = String(modelId || '').trim();
    if (!id) return '';
    var PA = global.PriorityAgent;
    var bare = id.replace(/^.*\//, '');
    var known = PA && PA.OPENAI_MODELS ? PA.OPENAI_MODELS.filter(function (m) { return m.id === bare; })[0] : null;
    if (known) return known.label;
    var gpt = /^gpt-(\d[\w.]*)(?:-(.+))?$/i.exec(bare);
    if (gpt) return 'GPT-' + gpt[1] + (gpt[2] ? ' ' + gpt[2].replace(/-/g, ' ') : '');
    var words = bare.replace(/[-_]+/g, ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
  }

  function modelChoices(provider) {
    var PA = global.PriorityAgent;
    var current = provider && provider.model ? String(provider.model) : '';
    var list = [];
    if (provider && (provider.preset === 'openai' || provider.preset === 'openrouter') && PA && PA.OPENAI_MODELS) {
      var prefix = provider.preset === 'openrouter' ? 'openai/' : '';
      list = PA.OPENAI_MODELS.map(function (m) {
        return { id: prefix + m.id, label: m.label };
      });
    }
    if (current && !list.some(function (m) { return m.id === current; })) list.unshift({ id: current, label: modelLabel(current) });
    return list;
  }

  function runOptions(prefs, provider) {
    var p = normalize(prefs);
    var model = p.model === 'auto' ? '' : p.model;
    var call = POWER_CALL[p.power];
    var llm = { temperature: call.temperature, max_tokens: call.max_tokens };
    if (model) llm.model = model;
    var effective = model || (provider && provider.model) || '';
    if (call.reasoningEffort && reasons(effective)) llm.reasoningEffort = call.reasoningEffort;
    return { llm: llm, allow: ALLOW[p.tools].slice(), access: p.tools, contextCards: CONTEXT_CARDS[p.context] };
  }

  global.AssistantDockPrefs = {
    KEY: KEY,
    TOOLS: TOOLS,
    POWER: POWER,
    CONTEXT: CONTEXT,
    CONTEXT_CARDS: CONTEXT_CARDS,
    defaults: function () { return normalize(null); },
    normalize: normalize,
    load: load,
    save: save,
    modelChoices: modelChoices,
    modelLabel: modelLabel,
    runOptions: runOptions
  };
})(typeof window !== 'undefined' ? window : this);
