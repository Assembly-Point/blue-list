/*
 * Role: the channels and node types of the automations framework. A new channel is one line in CHANNELS; a new
 * step is one registerNode call. The editor builds its palette, ports and fields from these declarations.
 * Needs automations-model.js. Also declares the starting templates (window.AutomationsModel.TEMPLATES).
 */
(function (global) {
  'use strict';

  var M = global.AutomationsModel;

  var BOT_SECRET = { key: 'token', label: 'Jeton', secret: true };
  var CHANNEL = { key: 'channel', label: 'Canal', placeholder: '#general' };
  var CHANNELS = [
    { id: 'telegram', name: 'Telegram', icon: 'brand-telegram', fields: [{ key: 'bot', label: 'Nom du bot', placeholder: '@mon_bot' }, BOT_SECRET] },
    { id: 'slack', name: 'Slack', icon: 'brand-slack', fields: [CHANNEL, BOT_SECRET] },
    { id: 'discord', name: 'Discord', icon: 'brand-discord', fields: [CHANNEL, BOT_SECRET] },
    { id: 'whatsapp', name: 'WhatsApp', icon: 'brand-whatsapp', fields: [{ key: 'phone', label: 'Numéro', placeholder: '+1 514 555-0100' }, BOT_SECRET] },
    { id: 'email', name: 'Courriel', icon: 'mail', fields: [{ key: 'address', label: 'Adresse', placeholder: 'moi@exemple.com' }] },
    { id: 'webhook', name: 'Webhook', icon: 'webhook', fields: [{ key: 'url', label: 'URL sortante', placeholder: 'https://…' }, { key: 'secret', label: 'Secret', secret: true }] },
    { id: 'schedule', name: 'Horaire', icon: 'clock', receiveOnly: true, fields: [{ key: 'time', label: 'Heure', placeholder: '08:00' }] },
  ];

  function fold(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }

  function fill(template, text) { return String(template || '{{message}}').split('{{message}}').join(String(text)); }

  CHANNELS.forEach(function (c) {
    M.registerProvider(c);
    M.registerNode({ id: c.id + '.in', name: c.name, icon: c.icon, category: 'Déclencheurs', provider: c.id,
      outputs: [{ name: 'message', label: 'Message', type: 'Message' }],
      run: function (inputs, config, event) { return { message: event.text || '' }; } });
  });

  M.registerNode({ id: 'filter', name: 'Filtre', icon: 'filter', category: 'Logique',
    inputs: [{ name: 'message', label: 'Message', type: 'Message', required: true }],
    outputs: [{ name: 'yes', label: 'Oui', type: 'Message' }, { name: 'no', label: 'Non', type: 'Message' }],
    config: [{ key: 'contains', label: 'Contient', placeholder: 'Tout' }],
    run: function (inputs, config) {
      var out = {};
      out[fold(inputs.message).indexOf(fold(config.contains).trim()) >= 0 ? 'yes' : 'no'] = inputs.message;
      return out;
    } });

  var TEXT_IN = [{ name: 'text', label: 'Texte', type: 'Text', required: true }];
  var TEMPLATE = [{ key: 'text', label: 'Modèle', placeholder: '{{message}}' }];

  M.registerNode({ id: 'template', name: 'Modèle de texte', icon: 'cursor-text', category: 'Logique',
    inputs: TEXT_IN, outputs: [{ name: 'text', label: 'Texte', type: 'Text' }], config: TEMPLATE,
    run: function (inputs, config) { return { text: fill(config.text, inputs.text) }; } });

  M.registerNode({ id: 'assistant.ask', name: 'Assistant', icon: 'message-chatbot', category: 'Actions',
    inputs: TEXT_IN, outputs: [{ name: 'answer', label: 'Réponse', type: 'Text' }],
    config: [{ key: 'text', label: 'Demande', placeholder: '{{message}}' }],
    run: function (inputs, config) { return { answer: 'Réponse à « ' + fill(config.text, inputs.text) + ' »' }; } });

  [['card.create', 'Créer une carte', 'checkbox'], ['card.complete', 'Terminer une carte', 'circle-check']].forEach(function (a) {
    M.registerNode({ id: a[0], name: a[1], icon: a[2], category: 'Actions', inputs: TEXT_IN,
      outputs: [{ name: 'card', label: 'Carte', type: 'Task' }], config: TEMPLATE,
      run: function (inputs, config) { return { card: fill(config.text, inputs.text) }; } });
  });
  M.registerNode({ id: 'note.create', name: 'Ajouter une note', icon: 'notes', category: 'Actions', inputs: TEXT_IN, config: TEMPLATE,
    run: function () { return {}; } });

  CHANNELS.forEach(function (c) {
    if (c.receiveOnly) return;
    M.registerNode({ id: c.id + '.send', name: 'Envoyer : ' + c.name, icon: c.icon, category: 'Envois', provider: c.id,
      inputs: TEXT_IN, config: TEMPLATE, run: function () { return {}; } });
  });

  M.TEMPLATES = [
    { name: 'Telegram vers carte', icon: 'brand-telegram',
      nodes: [['telegram.in', 36, 90], ['card.create', 306, 90], ['telegram.send', 576, 90, { text: 'Ajouté : {{message}}' }]],
      edges: [[0, 'message', 1, 'text'], [1, 'card', 2, 'text']] },
    { name: 'Assistant sur Slack', icon: 'brand-slack',
      nodes: [['slack.in', 36, 90], ['assistant.ask', 306, 90], ['slack.send', 576, 90]],
      edges: [[0, 'message', 1, 'text'], [1, 'answer', 2, 'text']] },
    { name: 'Trier les messages', icon: 'filter',
      nodes: [['telegram.in', 36, 162], ['filter', 306, 162, { contains: 'urgent' }], ['card.create', 576, 72], ['note.create', 576, 288]],
      edges: [[0, 'message', 1, 'message'], [1, 'yes', 2, 'text'], [1, 'no', 3, 'text']] },
  ];
})(typeof window !== 'undefined' ? window : this);
