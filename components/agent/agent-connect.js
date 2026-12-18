/*
 * Role: "connect your AI account" card (empty chat and Settings) and the OpenRouter sign-in (OAuth PKCE).
 * OpenRouter is the only common provider that lets an app sign the user in; the others give a key to paste.
 *
 *   AgentConnect.create({ onConnect(preset, apiKey) → Promise, onAdvanced() }) → HTMLElement
 */
(function (global) {
  'use strict';

  var AUTH_URL = 'https://openrouter.ai/auth';
  var KEYS_URL = 'https://openrouter.ai/api/v1/auth/keys';
  var MESSAGE_TYPE = 'bluelist:openrouter-code';

  function base64Url(buffer) {
    var bin = String.fromCharCode.apply(null, new Uint8Array(buffer));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function challengeFor(verifier) {
    return global.crypto.subtle
      .digest('SHA-256', new TextEncoder().encode(verifier))
      .then(base64Url);
  }

  function exchange(code, verifier) {
    return global
      .fetch(KEYS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code, code_verifier: verifier, code_challenge_method: 'S256' })
      })
      .then(function (res) {
        if (!res.ok) throw new Error('OpenRouter a refusé la connexion (' + res.status + ').');
        return res.json();
      })
      .then(function (data) {
        if (!data || !data.key) throw new Error('OpenRouter n’a pas renvoyé de clé.');
        return data.key;
      });
  }

  /** Waits for the callback page: postMessage from the popup, or a same-origin channel when the opener link is cut. */
  function waitForCode(popup) {
    return new Promise(function (resolve, reject) {
      var channel = global.BroadcastChannel ? new BroadcastChannel(MESSAGE_TYPE) : null;
      var timer = setTimeout(function () {
        finish(new Error('Connexion expirée. Réessayez.'));
      }, 5 * 60 * 1000);
      function finish(err, code) {
        clearTimeout(timer);
        global.removeEventListener('message', onMessage);
        if (channel) channel.close();
        try {
          popup.close();
        } catch (e) {
          /* already closed */
        }
        if (err) reject(err);
        else resolve(code);
      }
      function accept(data) {
        if (data && data.type === MESSAGE_TYPE && data.code) finish(null, data.code);
      }
      function onMessage(e) {
        if (e.origin === global.location.origin) accept(e.data);
      }
      global.addEventListener('message', onMessage);
      if (channel) channel.onmessage = function (e) { accept(e.data); };
    });
  }

  function loginOpenRouter() {
    // Opened before any await, or the browser blocks it.
    var popup = global.open('about:blank', 'bluelist-openrouter', 'width=520,height=720');
    if (!popup) return Promise.reject(new Error('Autorisez les fenêtres surgissantes, puis réessayez.'));
    var verifier = base64Url(global.crypto.getRandomValues(new Uint8Array(48)).buffer);
    var callback = new URL('./oauth-openrouter.html', global.location.href);
    callback.search = '';
    callback.hash = '';
    var code = waitForCode(popup);
    return challengeFor(verifier).then(function (challenge) {
      popup.location.href =
        AUTH_URL +
        '?callback_url=' + encodeURIComponent(callback.href) +
        '&code_challenge=' + challenge +
        '&code_challenge_method=S256';
      return code.then(function (c) {
        return exchange(c, verifier);
      });
    });
  }

  /** Turns a provider's English error into one sentence saying what to do. */
  function explain(detail, name) {
    var text = String(detail || '');
    var who = name || 'Le fournisseur';
    if (/incorrect api key|invalid.{0,10}api.?key|api key not valid|invalid_api_key|unauthorized|401/i.test(text)) {
      return 'Clé refusée par ' + who + '. Copiez-la au complet, ou créez-en une nouvelle.';
    }
    if (/quota|billing|credit|insufficient_quota|402/i.test(text)) {
      return 'La clé est bonne, mais votre compte ' + who + ' n’a pas de crédit. Ajoutez-en dans sa page de facturation, puis réessayez.';
    }
    if (/rate.?limit|too many requests|429/i.test(text)) {
      return who + ' reçoit trop de demandes. Réessayez dans une minute.';
    }
    if (/model.*(not found|does not exist|not have access)|model_not_found/i.test(text)) {
      return 'La clé est bonne, mais ce compte ' + who + ' n’a pas accès au modèle demandé.';
    }
    if (/permission|insufficient.{0,20}scope|missing scopes|403/i.test(text)) {
      return 'Cette clé ' + who + ' n’a pas les permissions requises. Créez une clé avec accès complet.';
    }
    return text || 'Connexion impossible.';
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        reject(new Error('Aucune réponse après une minute. Vérifiez votre connexion, puis réessayez.'));
      }, ms);
      promise.then(resolve, reject).then(function () { clearTimeout(timer); });
    });
  }

  function node(tag, className, text) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    if (text) n.textContent = text;
    return n;
  }

  function button(className, icon, text) {
    var b = node('button', className);
    b.type = 'button';
    var i = node('i', 'ti ' + icon);
    i.setAttribute('aria-hidden', 'true');
    b.appendChild(i);
    b.appendChild(node('span', '', text));
    return b;
  }

  function create(options) {
    var card = node('div', 'agent-connect');
    card.appendChild(node('h3', 'agent-connect-title', 'Connecter votre IA'));

    var openRouter = button('agent-connect-option is-primary', 'ti-login-2', 'Se connecter avec OpenRouter');
    var openAi = button('agent-connect-option', 'ti-key', 'Utiliser une clé OpenAI');
    var gemini = button('agent-connect-option', 'ti-key', 'Utiliser une clé Gemini (gratuit)');
    var KEY_PRESETS = {
      openai: { label: 'Clé API OpenAI', hint: 'sk-…', url: 'https://platform.openai.com/api-keys' },
      gemini: { label: 'Clé API Gemini', hint: 'AIza…', url: 'https://aistudio.google.com/apikey' },
      mistral: { label: 'Clé API Mistral', hint: 'Clé', url: 'https://console.mistral.ai/api-keys' },
      groq: { label: 'Clé API Groq', hint: 'gsk_…', url: 'https://console.groq.com/keys' },
      deepseek: { label: 'Clé API DeepSeek', hint: 'sk-…', url: 'https://platform.deepseek.com/api_keys' },
      xai: { label: 'Clé API xAI', hint: 'xai-…', url: 'https://console.x.ai' },
      together: { label: 'Clé API Together', hint: 'Clé', url: 'https://api.together.ai/settings/api-keys' }
    };
    var MORE = ['mistral', 'groq', 'deepseek', 'xai', 'together'];
    var keyPreset = 'openai';

    var form = node('form', 'agent-connect-key');
    form.hidden = true;
    var input = node('input', 'agent-input');
    input.type = 'password';
    input.autocomplete = 'off';
    var submit = node('button', 'tp-button agent-btn', 'Connecter');
    submit.type = 'submit';
    var keys = node('a', 'tp-link', 'Obtenir une clé');
    keys.target = '_blank';
    keys.rel = 'noopener';
    form.appendChild(input);
    form.appendChild(submit);
    form.appendChild(keys);

    /* Autre fournisseur: five more key providers, then the Settings page for anything else */
    var other = node('details', 'agent-connect-other');
    other.appendChild(node('summary', 'tp-link', 'Autre fournisseur'));
    var moreList = node('div', 'agent-connect-more');
    var moreButtons = MORE.map(function (id) {
      var b = button('agent-connect-option', 'ti-key', 'Utiliser une clé ' + KEY_PRESETS[id].label.replace('Clé API ', ''));
      b.addEventListener('click', function () { toggleKeyForm(id); });
      moreList.appendChild(b);
      return b;
    });
    var settings = button('agent-connect-option', 'ti-pencil', 'Autres réglages');
    settings.addEventListener('click', function () { options.onAdvanced(); });
    moreList.appendChild(settings);
    other.appendChild(moreList);
    var status = node('p', 'agent-connect-status');
    status.setAttribute('role', 'status');
    status.hidden = true;

    function say(text, failed) {
      // A failure is told by the shared error panel (cause, fix, copy, ignore), not by a line of status text.
      if (text && failed && global.TpErrors) { global.TpErrors.notify(text, { scope: 'assistant' }); text = ''; failed = false; }
      status.hidden = !text;
      status.textContent = text || '';
      status.classList.toggle('is-fail', !!failed);
    }

    function connect(preset, keyPromise) {
      submit.disabled = true;
      submit.textContent = 'Vérification…';
      say('');
      keyPromise
        .then(function (key) {
          return withTimeout(options.onConnect(preset, key), 60000);
        })
        .then(
          function () {
            input.value = '';
            say('Connecté. L’assistant est prêt.');
          },
          function (err) {
            say((err && err.message) || 'Connexion impossible.', true);
          }
        )
        .then(function () {
          submit.disabled = false;
          submit.textContent = 'Connecter';
        });
    }

    openRouter.addEventListener('click', function () {
      card.insertBefore(status, openRouter.nextSibling);
      connect('openrouter', loginOpenRouter());
    });
    function toggleKeyForm(id) {
      form.hidden = !form.hidden && keyPreset === id;
      keyPreset = id;
      input.placeholder = KEY_PRESETS[id].hint;
      input.setAttribute('aria-label', KEY_PRESETS[id].label);
      keys.href = KEY_PRESETS[id].url;
      // The one key form sits right under the button that opened it.
      var anchor = MORE.indexOf(id) >= 0 ? moreButtons[MORE.indexOf(id)] : id === 'gemini' ? gemini : openAi;
      anchor.parentNode.insertBefore(form, anchor.nextSibling);
      // The answer shows where the person is looking: under the form.
      form.appendChild(status);
      say('');
      if (!form.hidden) input.focus();
    }
    openAi.addEventListener('click', function () { toggleKeyForm('openai'); });
    gemini.addEventListener('click', function () { toggleKeyForm('gemini'); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var key = input.value.trim();
      if (key) connect(keyPreset, Promise.resolve(key));
    });
    [openRouter, openAi, gemini, other, status].forEach(function (el) {
      card.appendChild(el);
    });
    return card;
  }

  global.AgentConnect = { create: create, loginOpenRouter: loginOpenRouter, explain: explain, MESSAGE_TYPE: MESSAGE_TYPE };
})(typeof window !== 'undefined' ? window : this);
