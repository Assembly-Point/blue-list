/*
 * Role: the channels and node types of the automations framework, shared by the page and the Worker. Every block is a
 * sentence with a verb ("Quand je reçois…", "Si…", "Créer une carte"). `live` marks what the Worker really runs; the
 * others stay loadable (older saved workflows) but are not offered. Needs automations-model.js. Also declares the
 * starting templates (window.AutomationsModel.TEMPLATES).
 */
(function (global) {
  'use strict';

  var M = global.AutomationsModel;

  /** `secret` fields go to the server only, encrypted: never to the browser's storage. */
  var PROVIDERS = [
    { id: 'telegram', name: 'Telegram', icon: 'brand-telegram', fields: [{ key: 'token', label: 'Jeton du bot', secret: true }, { key: 'chat', label: 'Numéro de conversation', placeholder: 'La première qui écrit' }] },
    { id: 'discord', name: 'Discord', icon: 'brand-discord', fields: [{ key: 'url', label: 'URL du webhook', secret: true }] },
    { id: 'slack', name: 'Slack', icon: 'brand-slack', fields: [{ key: 'url', label: 'URL du webhook', secret: true }] },
    { id: 'webhook', name: 'Webhook sortant', icon: 'webhook', fields: [{ key: 'url', label: 'URL', secret: true }] },
    { id: 'assistant', name: 'Assistant (OpenRouter)', icon: 'message-chatbot', fields: [{ key: 'key', label: 'Clé OpenRouter', secret: true }, { key: 'model', label: 'Modèle', placeholder: 'openrouter/auto' }] },
    { id: 'whatsapp', name: 'WhatsApp', icon: 'brand-whatsapp', soon: true, fields: [] },
    { id: 'email', name: 'Courriel', icon: 'mail', soon: true, fields: [] },
  ];
  PROVIDERS.forEach(M.registerProvider);

  function fold(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }

  function fill(template, text) { return String(template || '{{message}}').split('{{message}}').join(String(text)); }

  var MESSAGE_OUT = [{ name: 'message', label: 'Message', type: 'Message' }];
  var TEXT_IN = [{ name: 'text', label: 'Texte', type: 'Text', required: true }];
  function template(label) { return [{ key: 'text', label: label, placeholder: '{{message}}' }]; }

  function trigger(def) {
    def.category = 'Déclencheurs';
    def.outputs = MESSAGE_OUT;
    def.run = function (inputs, config, event) { return { message: event.text || '' }; };
    M.registerNode(def);
  }

  trigger({ id: 'telegram.in', name: 'Quand je reçois un message Telegram', icon: 'brand-telegram', provider: 'telegram', live: true });
  trigger({ id: 'schedule.in', name: 'Quand il est une certaine heure', icon: 'clock', source: 'schedule', live: true,
    config: [{ key: 'time', label: 'Heure', placeholder: '07:00', default: '07:00' },
      { key: 'day', label: 'Jour', placeholder: 'Tous les jours', options: ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'] },
      { key: 'text', label: 'Message', placeholder: 'Bonjour' }] });
  trigger({ id: 'webhook.in', name: 'Quand un webhook est appelé', icon: 'webhook', source: 'webhook', live: true });
  trigger({ id: 'slack.in', name: 'Quand on m’écrit sur Slack', icon: 'brand-slack', source: 'slack' });
  trigger({ id: 'discord.in', name: 'Quand on m’écrit sur Discord', icon: 'brand-discord', source: 'discord' });
  trigger({ id: 'whatsapp.in', name: 'Quand on m’écrit sur WhatsApp', icon: 'brand-whatsapp', source: 'whatsapp' });
  trigger({ id: 'email.in', name: 'Quand je reçois un courriel', icon: 'mail', source: 'email' });

  M.registerNode({ id: 'filter', name: 'Si le message contient un mot', icon: 'filter', category: 'Logique', live: true,
    inputs: [{ name: 'message', label: 'Message', type: 'Message', required: true }],
    outputs: [{ name: 'yes', label: 'Oui', type: 'Message' }, { name: 'no', label: 'Non', type: 'Message' }],
    config: [{ key: 'contains', label: 'Contient', placeholder: 'urgent' }],
    run: function (inputs, config) {
      var out = {};
      out[fold(inputs.message).indexOf(fold(config.contains).trim()) >= 0 ? 'yes' : 'no'] = inputs.message;
      return out;
    } });

  M.registerNode({ id: 'template', name: 'Rédiger un texte', icon: 'cursor-text', category: 'Logique', live: true,
    inputs: TEXT_IN, outputs: [{ name: 'text', label: 'Texte', type: 'Text' }], config: template('Texte'),
    run: function (inputs, config) { return { text: fill(config.text, inputs.text) }; } });

  M.registerNode({ id: 'wait', name: 'Attendre un moment', icon: 'player-pause', category: 'Logique', live: true,
    inputs: TEXT_IN, outputs: [{ name: 'text', label: 'Texte', type: 'Text' }],
    config: [{ key: 'minutes', label: 'Minutes', placeholder: '5', default: '5' }],
    run: function (inputs) { return { text: inputs.text }; } });

  M.registerNode({ id: 'assistant.ask', name: 'Demander à l’assistant', icon: 'message-chatbot', category: 'Actions', live: true, provider: 'assistant',
    inputs: TEXT_IN, outputs: [{ name: 'answer', label: 'Réponse', type: 'Text' }], config: template('Demande'),
    run: function (inputs, config) { return { answer: 'Réponse à « ' + fill(config.text, inputs.text) + ' »' }; } });

  [['card.create', 'Créer une carte', 'checkbox', [{ key: 'list', label: 'Liste', placeholder: 'La première' }]],
    ['card.complete', 'Terminer une carte', 'circle-check', []]].forEach(function (a) {
    M.registerNode({ id: a[0], name: a[1], icon: a[2], category: 'Actions', live: true, inputs: TEXT_IN,
      outputs: [{ name: 'card', label: 'Carte', type: 'Task' }], config: template('Titre').concat(a[3]),
      run: function (inputs, config) { return { card: fill(config.text, inputs.text) }; } });
  });
  M.registerNode({ id: 'note.create', name: 'Ajouter une note', icon: 'notes', category: 'Actions', inputs: TEXT_IN, config: template('Texte'),
    run: function () { return {}; } });

  [['telegram', 'Envoyer un message Telegram', 'brand-telegram', true], ['discord', 'Annoncer sur Discord', 'brand-discord', true],
    ['slack', 'Écrire sur Slack', 'brand-slack', true], ['webhook', 'Appeler un webhook', 'webhook', true],
    ['whatsapp', 'Écrire sur WhatsApp', 'brand-whatsapp', false], ['email', 'Envoyer un courriel', 'mail', false]].forEach(function (c) {
    M.registerNode({ id: c[0] + '.send', name: c[1], icon: c[2], category: 'Envois', provider: c[0], live: c[3],
      inputs: TEXT_IN, config: template('Message'), run: function () { return {}; } });
  });

  // Goes out on the person's own channels (Settings > Notifications): nothing to connect here.
  M.registerNode({ id: 'notify.send', name: 'Me notifier', icon: 'bell', category: 'Envois', live: true,
    inputs: TEXT_IN, config: template('Message'), run: function () { return {}; } });

  M.fill = fill;

  M.TEMPLATES = [
    { name: 'Quand je reçois un message Telegram, créer une carte', icon: 'brand-telegram',
      nodes: [['telegram.in', 36, 90], ['card.create', 306, 90], ['telegram.send', 576, 90, { text: 'Ajouté : {{message}}' }]],
      edges: [[0, 'message', 1, 'text'], [1, 'card', 2, 'text']] },
    { name: 'Chaque matin, m’envoyer un résumé', icon: 'clock',
      nodes: [['schedule.in', 36, 90, { text: 'Résume mes tâches du jour' }], ['assistant.ask', 306, 90], ['telegram.send', 576, 90]],
      edges: [[0, 'message', 1, 'text'], [1, 'answer', 2, 'text']] },
    { name: 'Quand je reçois un message urgent, créer une carte', icon: 'filter',
      nodes: [['telegram.in', 36, 162], ['filter', 306, 162, { contains: 'urgent' }], ['card.create', 576, 72], ['telegram.send', 576, 288, { text: 'Noté : {{message}}' }]],
      edges: [[0, 'message', 1, 'message'], [1, 'yes', 2, 'text'], [1, 'no', 3, 'text']] },
    { name: 'Quand un webhook est appelé, l’annoncer sur Discord', icon: 'webhook',
      nodes: [['webhook.in', 36, 90], ['template', 306, 90, { text: 'Nouveau : {{message}}' }], ['discord.send', 576, 90]],
      edges: [[0, 'message', 1, 'text'], [1, 'text', 2, 'text']] },
  ];
})(typeof window !== 'undefined' ? window : globalThis);
