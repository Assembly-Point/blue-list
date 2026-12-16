/*
 * Role: the automations framework, concept stage (pure logic, no DOM, no network).
 * A provider (Telegram, Slack...) declares what it needs to connect and which events it emits; an action is
 * one step an automation runs. A new channel or step is one registerProvider / registerAction call: the page
 * builds its forms from these declarations. Nothing runs yet: plan() only says what a server would do.
 * Exposes window.AutomationsModel.
 */
(function (global) {
  'use strict';

  var STORAGE_NAME = 'blue-list/automations';

  var providers = [];
  var actions = [];

  function byId(list, id) {
    return list.filter(function (x) { return x.id === id; })[0] || null;
  }

  function register(list, def) {
    var i = list.indexOf(byId(list, def.id));
    if (i >= 0) list[i] = def;
    else list.push(def);
    return def;
  }

  /** { id, name, icon, fields: [{ key, label, placeholder, secret }], events: [{ id, label }], canSend } */
  function registerProvider(def) { return register(providers, def); }
  /** { id, label, icon, placeholder ('' = no value), needsProvider (the step sends through a channel) } */
  function registerAction(def) { return register(actions, def); }

  var MESSAGE = [{ id: 'message', label: 'Message reçu' }, { id: 'command', label: 'Commande reçue' }];
  var BOT_SECRET = { key: 'token', label: 'Jeton', secret: true };

  registerProvider({ id: 'telegram', name: 'Telegram', icon: 'brand-telegram', canSend: true, events: MESSAGE,
    fields: [{ key: 'bot', label: 'Nom du bot', placeholder: '@mon_bot' }, BOT_SECRET] });
  registerProvider({ id: 'slack', name: 'Slack', icon: 'brand-slack', canSend: true, events: MESSAGE,
    fields: [{ key: 'channel', label: 'Canal', placeholder: '#general' }, BOT_SECRET] });
  registerProvider({ id: 'discord', name: 'Discord', icon: 'brand-discord', canSend: true, events: MESSAGE,
    fields: [{ key: 'channel', label: 'Canal', placeholder: '#general' }, BOT_SECRET] });
  registerProvider({ id: 'whatsapp', name: 'WhatsApp', icon: 'brand-whatsapp', canSend: true, events: [MESSAGE[0]],
    fields: [{ key: 'phone', label: 'Numéro', placeholder: '+1 514 555-0100' }, BOT_SECRET] });
  registerProvider({ id: 'email', name: 'Courriel', icon: 'mail', canSend: true, events: [{ id: 'message', label: 'Courriel reçu' }],
    fields: [{ key: 'address', label: 'Adresse', placeholder: 'moi@exemple.com' }] });
  registerProvider({ id: 'webhook', name: 'Webhook', icon: 'webhook', canSend: true, events: [{ id: 'request', label: 'Requête reçue' }],
    fields: [{ key: 'url', label: 'URL sortante', placeholder: 'https://…' }, { key: 'secret', label: 'Secret', secret: true }] });
  registerProvider({ id: 'schedule', name: 'Horaire', icon: 'clock', canSend: false,
    events: [{ id: 'daily', label: 'Chaque jour' }, { id: 'weekly', label: 'Chaque semaine' }],
    fields: [{ key: 'time', label: 'Heure', placeholder: '08:00' }] });

  registerAction({ id: 'card.create', label: 'Créer une carte', icon: 'checkbox', placeholder: '{{message}}' });
  registerAction({ id: 'note.create', label: 'Ajouter une note', icon: 'notes', placeholder: '{{message}}' });
  registerAction({ id: 'card.complete', label: 'Terminer une carte', icon: 'circle-check', placeholder: '{{message}}' });
  registerAction({ id: 'assistant.ask', label: 'Demander à l’assistant', icon: 'message-chatbot', placeholder: '{{message}}' });
  registerAction({ id: 'send', label: 'Envoyer un message', icon: 'send', placeholder: '{{message}}', needsProvider: true });

  var TEMPLATES = [
    { name: 'Telegram vers carte', trigger: { provider: 'telegram', event: 'message', contains: '' },
      actions: [{ type: 'card.create', value: '{{message}}' }, { type: 'send', provider: 'telegram', value: 'Ajouté : {{message}}' }] },
    { name: 'Assistant sur Slack', trigger: { provider: 'slack', event: 'message', contains: '' },
      actions: [{ type: 'assistant.ask', value: '{{message}}' }, { type: 'send', provider: 'slack', value: '{{reponse}}' }] },
    { name: 'Plan du matin', trigger: { provider: 'schedule', event: 'daily', contains: '' },
      actions: [{ type: 'assistant.ask', value: 'Que faire en premier aujourd’hui ?' }, { type: 'send', provider: 'email', value: '{{reponse}}' }] },
  ];

  function copy(x) { return JSON.parse(JSON.stringify(x)); }

  function newId() {
    return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function create(template) {
    var base = template ? copy(template) : {
      name: 'Nouvelle automatisation',
      trigger: { provider: 'telegram', event: 'message', contains: '' },
      actions: [{ type: 'card.create', value: '{{message}}' }],
    };
    base.id = newId();
    base.enabled = true;
    return base;
  }

  /** Only the declared, non-secret fields are kept: a token never goes to the browser's storage. */
  function publicValues(providerId, values) {
    var p = byId(providers, providerId);
    var out = {};
    (p ? p.fields : []).forEach(function (f) {
      var v = String((values && values[f.key]) || '').trim();
      if (!f.secret && v) out[f.key] = v;
    });
    return out;
  }

  function normalize(raw) {
    var state = { connections: {}, automations: [] };
    if (!raw || typeof raw !== 'object') return state;
    Object.keys(raw.connections || {}).forEach(function (id) {
      var values = publicValues(id, raw.connections[id]);
      if (Object.keys(values).length) state.connections[id] = values;
    });
    (raw.automations || []).forEach(function (a) {
      if (!a || !a.id || !a.trigger) return;
      state.automations.push({
        id: String(a.id),
        name: String(a.name || 'Sans nom'),
        enabled: a.enabled !== false,
        trigger: { provider: a.trigger.provider, event: a.trigger.event, contains: String(a.trigger.contains || '') },
        actions: (a.actions || []).filter(function (s) { return s && byId(actions, s.type); }),
      });
    });
    return state;
  }

  function load(storage) {
    try { return normalize(JSON.parse(storage.getItem(STORAGE_NAME))); } catch (e) { return normalize(null); }
  }

  /** False when the browser refused the write (storage blocked or full). */
  function save(storage, state) {
    try { storage.setItem(STORAGE_NAME, JSON.stringify(normalize(state))); return true; } catch (e) { return false; }
  }

  /** Providers the automation uses that are not connected yet. */
  function missing(state, a) {
    var used = [a.trigger.provider].concat(a.actions.map(function (s) {
      return byId(actions, s.type).needsProvider ? s.provider : null;
    }));
    return used.filter(function (id, i) {
      return id && used.indexOf(id) === i && !state.connections[id];
    });
  }

  /** Enabled automations an incoming event would start. `contains` ignores case and accents. */
  function match(state, event) {
    function fold(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
    return state.automations.filter(function (a) {
      return a.enabled && a.trigger.provider === event.provider && a.trigger.event === event.event &&
        fold(event.text).indexOf(fold(a.trigger.contains.trim())) >= 0;
    });
  }

  /** The steps a run would take, with {{message}} filled in. */
  function plan(a, event) {
    return a.actions.map(function (s) {
      var def = byId(actions, s.type);
      var to = def.needsProvider ? byId(providers, s.provider) : null;
      return {
        icon: def.icon,
        label: def.label + (to ? ' (' + to.name + ')' : ''),
        value: String(s.value || '').split('{{message}}').join((event && event.text) || ''),
      };
    });
  }

  global.AutomationsModel = {
    STORAGE_NAME: STORAGE_NAME,
    TEMPLATES: TEMPLATES,
    providers: providers,
    actions: actions,
    registerProvider: registerProvider,
    registerAction: registerAction,
    provider: function (id) { return byId(providers, id); },
    action: function (id) { return byId(actions, id); },
    create: create,
    publicValues: publicValues,
    normalize: normalize,
    load: load,
    save: save,
    missing: missing,
    match: match,
    plan: plan,
  };
})(typeof window !== 'undefined' ? window : this);
