/*
 * Role: where the automations live. In the open app (bluelist.io/app) the account's Worker saves and runs them;
 * elsewhere there is no server and the page only simulates. Exposes window.AutomationsApi.
 */
(function (global) {
  'use strict';

  var on = /^\/app\//.test(global.location.pathname);

  var MESSAGES = {
    missing_secret: 'Il manque le jeton ou l’adresse.',
    telegram_refused: 'Telegram refuse ce jeton.',
    queue_full: 'Trop d’exécutions en attente.',
    daily_limit: 'Limite d’exécutions du jour atteinte.',
    no_trigger: 'Ajoutez d’abord un bloc « Quand… ».',
    unauthorized: 'Reconnectez-vous.',
  };

  function call(method, path, body) {
    return global.fetch('/app/api/automations' + path, {
      method: method,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(MESSAGES[data.error] || 'Le serveur ne répond pas (' + res.status + ').');
        return data;
      });
    });
  }

  global.AutomationsApi = {
    on: on,
    load: function () { return call('GET', ''); },
    save: function (flows) { return call('PUT', '', { flows: flows }); },
    connect: function (provider, values) { return call('POST', '/connect', { provider: provider, values: values }); },
    disconnect: function (provider) { return call('POST', '/disconnect', { provider: provider }); },
    run: function (id, text) { return call('POST', '/run', { id: id, text: text }); },
  };
})(typeof window !== 'undefined' ? window : globalThis);
