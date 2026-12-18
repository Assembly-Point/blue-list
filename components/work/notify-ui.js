/*
 * Role: the "Notifications" section of Settings in the open app (https://bluelist.io/app/settings): switch each
 * channel on (this device, email, Gmail, Telegram, Signal), choose which kind of note goes where, the reminder
 * lead, the morning summary and the quiet hours. Talks to /app/api/notifications/* (workers/.../work/notify).
 * Browser only, no bundler.
 */
(function () {
  'use strict';

  var API = '/app/api/notifications';
  var section = document.getElementById('notificationsSection');
  if (!section || !window.__WORK__ || window.__WORK__.app !== 'app') return;
  section.hidden = false;

  var EN = /^en/i.test(document.documentElement.lang || '');
  var T = EN ? {
    loading: 'Loading…', details: 'Details', copy: 'Copy details', copied: 'Copied', channels: 'Channels', what: 'What to send', options: 'Options', test: 'Test', sent: 'Sent. Check that it arrived.',
    none: 'No channel is on', waiting: 'Waiting for Telegram…', openTelegram: 'Open',
    names: { push: 'This device', email: 'Email', gmail: 'Gmail', telegram: 'Telegram', signal: 'Signal' },
    kinds: { due: 'Due dates', timer: 'Timers', automation: 'Automations', digest: 'Morning summary' },
    lead: 'Due date reminder', leads: { 0: 'On time', 15: '15 min before', 60: '1 h before', 1440: '1 day before' },
    digest: 'Morning summary at', quiet: 'Do not disturb', from: 'From', to: 'to',
    devices: function (n) { return n + (n > 1 ? ' devices' : ' device'); },
    unsupported: 'Not supported by this browser', ios: 'Add Blue List to the home screen first', blocked: 'Blocked in the browser',
    number: '+1 514 555 0100', sendCode: 'Send the code', code: 'Code', confirm: 'Confirm', cancel: 'Cancel', codeSent: 'Code sent on Signal',
    errors: {
      failed: 'That did not work. Try again.', declined: 'Google did not give access.', connect: 'The connection failed. Try again.', revoked: 'Gmail access was withdrawn. Switch it on again.',
      bad_number: 'Write the number with its country code, like +1 514 555 0100.', bad_code: 'That is not the code.', code_expired: 'The code has expired. Ask for a new one.',
      too_many_codes: 'Too many codes today. Try again tomorrow.', too_many_tries: 'Too many tries. Ask for a new code.', test_failed: 'The test was not delivered.', daily_limit: 'Too many notifications today.',
      telegram_timeout: 'Telegram did not answer. Press Start in the bot, then try again.'
    }
  } : {
    loading: 'Chargement…', details: 'Détails', copy: 'Copier les détails', copied: 'Copié', channels: 'Canaux', what: 'Quoi envoyer', options: 'Options', test: 'Essai', sent: 'Envoyé. Vérifiez que c’est arrivé.',
    none: 'Aucun canal activé', waiting: 'En attente de Telegram…', openTelegram: 'Ouvrir',
    names: { push: 'Cet appareil', email: 'Courriel', gmail: 'Gmail', telegram: 'Telegram', signal: 'Signal' },
    kinds: { due: 'Échéances', timer: 'Minuteurs', automation: 'Automatisations', digest: 'Résumé du matin' },
    lead: 'Rappel d’échéance', leads: { 0: 'À l’heure', 15: '15 min avant', 60: '1 h avant', 1440: '1 jour avant' },
    digest: 'Résumé du matin à', quiet: 'Ne pas déranger', from: 'De', to: 'à',
    devices: function (n) { return n + (n > 1 ? ' appareils' : ' appareil'); },
    unsupported: 'Non pris en charge par ce navigateur', ios: 'Ajoutez d’abord Blue List à l’écran d’accueil', blocked: 'Bloquées dans le navigateur',
    number: '+1 514 555 0100', sendCode: 'Envoyer le code', code: 'Code', confirm: 'Confirmer', cancel: 'Annuler', codeSent: 'Code envoyé sur Signal',
    errors: {
      failed: 'Ça n’a pas fonctionné. Réessayez.', declined: 'Google n’a pas donné l’accès.', connect: 'La connexion a échoué. Réessayez.', revoked: 'L’accès à Gmail a été retiré. Activez-le de nouveau.',
      bad_number: 'Écrivez le numéro avec l’indicatif du pays, comme +1 514 555 0100.', bad_code: 'Ce n’est pas le bon code.', code_expired: 'Le code est expiré. Demandez-en un nouveau.',
      too_many_codes: 'Trop de codes aujourd’hui. Réessayez demain.', too_many_tries: 'Trop d’essais. Demandez un nouveau code.', test_failed: 'L’essai n’a pas été livré.', daily_limit: 'Trop de notifications aujourd’hui.',
      telegram_timeout: 'Telegram n’a pas répondu. Appuyez sur Démarrer dans le bot, puis réessayez.'
    }
  };
  var ICONS = { push: 'device-mobile', email: 'mail', gmail: 'inbox', telegram: 'brand-telegram', signal: 'message-circle', due: 'calendar-due', timer: 'hourglass', automation: 'bolt', digest: 'sun' };
  var KINDS = ['due', 'timer', 'automation', 'digest'];

  var panel = document.getElementById('notifyPanel');
  var notice = document.getElementById('notifyNotice');
  var state = null;
  var signalStep = '';
  var telegramUrl = '';
  var deviceEndpoint = null;
  var busy = {};

  /** Shows a message; a failure with details from the server also lists them, with what to do about it. */
  function say(code, kind, data) {
    notice.hidden = !code;
    notice.dataset.kind = code && kind !== 'ok' ? 'error' : '';
    notice.textContent = !code ? '' : kind === 'ok' ? code : T.errors[code] || T.errors.failed;
    if (!code || kind === 'ok' || !data || !window.NotifyError) return;
    var info = window.NotifyError.explain(Object.assign({}, data, { channel: data.channel ? T.names[data.channel] || data.channel : '' }), EN ? 'en' : 'fr');
    var box = el('div', 'nt-why');
    box.append(el('p', 'nt-hint', info.hint));
    if (info.text) {
      var copy = el('button', 'nt-link', T.copy);
      copy.type = 'button';
      copy.addEventListener('click', function () {
        var clip = navigator.clipboard;
        if (clip && clip.writeText) clip.writeText(info.text).then(function () { copy.textContent = T.copied; });
      });
      box.append(el('p', 'nt-hint-label', T.details), el('pre', 'nt-detail-box', info.text), copy);
    }
    notice.append(box);
  }

  function call(path, body, method) {
    return fetch(API + path, {
      method: method || (body ? 'POST' : 'GET'), credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var failure = new Error(data.error || 'failed');
          failure.data = data;
          throw failure;
        }
        return data;
      });
    });
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function icon(name) {
    var i = el('i', 'ti ti-' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  function toggle(on, label, onChange, disabled) {
    var b = el('button', 'bk-switch');
    b.type = 'button';
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(!!on));
    b.setAttribute('aria-label', label);
    b.disabled = !!disabled;
    b.addEventListener('click', function () { onChange(b.getAttribute('aria-checked') !== 'true'); });
    return b;
  }

  /** Runs one change: the row is disabled while it runs, then the whole panel is drawn from the server's answer. */
  function run(id, promise) {
    busy[id] = true;
    say('');
    draw();
    return promise.then(function (next) {
      busy[id] = false;
      if (next && next.channels) state = next;
      draw();
    }, function (err) {
      busy[id] = false;
      draw();
      say(err.message, '', err.data);
    });
  }

  /* ── this device (web push) ────────────────────────────────────────────── */

  var pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  var isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function keyBytes(text) {
    var raw = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
  }

  function deviceLabel() {
    var ua = navigator.userAgent;
    var browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navigateur';
    var system = /Android/.test(ua) ? 'Android' : isIos ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
    return system ? browser + ', ' + system : browser;
  }

  function registration() {
    return navigator.serviceWorker.getRegistration('/app/').then(function (reg) {
      return reg || navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' });
    }).then(function () { return navigator.serviceWorker.ready; });
  }

  function readDevice() {
    if (!pushSupported) return Promise.resolve();
    return registration().then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      deviceEndpoint = sub ? sub.endpoint : null;
    }, function () { deviceEndpoint = null; });
  }

  function pushOn() {
    return Notification.requestPermission().then(function (answer) {
      if (answer !== 'granted') throw new Error('failed');
      return registration();
    }).then(function (reg) {
      return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(state.vapidKey) });
    }).then(function (sub) {
      deviceEndpoint = sub.endpoint;
      return call('/push/subscribe', { subscription: sub.toJSON(), label: deviceLabel() });
    });
  }

  function pushOff() {
    var endpoint = deviceEndpoint;
    return registration().then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      return sub ? sub.unsubscribe() : null;
    }).then(function () {
      deviceEndpoint = null;
      return call('/push/unsubscribe', { endpoint: endpoint });
    });
  }

  /* ── Telegram: open the bot, then wait for it to say the conversation is linked ───── */

  function waitForTelegram(until) {
    return new Promise(function (resolve) { setTimeout(resolve, 3000); }).then(function () { return call(''); }).then(function (next) {
      var linked = next.channels.some(function (c) { return c.id === 'telegram' && c.connected; });
      if (linked) return next;
      if (Date.now() > until || !telegramUrl) throw new Error('telegram_timeout');
      return waitForTelegram(until);
    });
  }

  function telegramOn() {
    // Opened at once, inside the click: a window opened after the answer would be blocked.
    var tab = window.open('about:blank', '_blank');
    return call('/telegram/link', {}).then(function (out) {
      telegramUrl = out.url;
      if (tab) tab.location.replace(out.url);
      draw();
      return waitForTelegram(Date.now() + 120000);
    }).then(function (next) { telegramUrl = ''; return next; }, function (err) {
      if (tab && !telegramUrl) tab.close();
      telegramUrl = '';
      throw err;
    });
  }

  /* ── drawing ───────────────────────────────────────────────────────────── */

  function switchChannel(c, on) {
    if (c.id === 'push') return run('push', on ? pushOn() : pushOff());
    if (c.id === 'email') return run('email', call('/email', { on: on }));
    if (c.id === 'gmail') {
      if (!on) return run('gmail', call('/gmail/disconnect', {}));
      busy.gmail = true;
      draw();
      return window.top.location.assign('/app/api/auth/google/gmail');
    }
    if (c.id === 'telegram') return run('telegram', on ? telegramOn() : call('/telegram/disconnect', {}));
    if (on) { signalStep = 'number'; return draw(); }
    signalStep = '';
    return run('signal', call('/signal/disconnect', {}));
  }

  function detailOf(c) {
    if (c.id === 'push') {
      if (!pushSupported) return isIos ? T.ios : T.unsupported;
      if (Notification.permission === 'denied') return T.blocked;
      return c.devices.length ? T.devices(c.devices.length) : '';
    }
    if (c.id === 'email') return c.address;
    if (c.id === 'gmail') return c.address;
    if (c.id === 'telegram') return busy.telegram && telegramUrl ? T.waiting : c.name ? '@' + c.name : '';
    return c.number;
  }

  function isOn(c) {
    if (c.id === 'push') return !!deviceEndpoint && c.devices.some(function (d) { return d.endpoint === deviceEndpoint; });
    return c.connected;
  }

  function signalForm() {
    var form = el('form', 'nt-form');
    var input = el('input', 'bk-input');
    var step = signalStep;
    input.type = step === 'number' ? 'tel' : 'text';
    input.inputMode = step === 'number' ? 'tel' : 'numeric';
    input.autocomplete = step === 'number' ? 'tel' : 'one-time-code';
    input.placeholder = step === 'number' ? T.number : T.code;
    input.setAttribute('aria-label', step === 'number' ? 'Signal' : T.code);
    var go = el('button', 'bk-btn bk-btn--primary', step === 'number' ? T.sendCode : T.confirm);
    go.type = 'submit';
    var cancel = el('button', 'bk-btn', T.cancel);
    cancel.type = 'button';
    cancel.addEventListener('click', function () { signalStep = ''; say(''); draw(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!input.value.trim()) return;
      go.disabled = true;
      var sending = step === 'number' ? call('/signal/start', { number: input.value }) : call('/signal/confirm', { code: input.value });
      run('signal', sending.then(function (next) {
        signalStep = step === 'number' ? 'code' : '';
        return next;
      })).then(function () { if (signalStep === 'code' && notice.hidden) say(T.codeSent, 'ok'); });
    });
    form.append(input, go, cancel);
    setTimeout(function () { input.focus(); }, 0);
    return form;
  }

  function channelRow(c) {
    var row = el('div', 'nt-row');
    var on = isOn(c);
    var blocked = c.id === 'push' && (!pushSupported || Notification.permission === 'denied') && !on;
    var action = el('span', 'nt-action');
    if (c.id === 'telegram' && busy.telegram && telegramUrl) {
      var open = el('a', 'nt-link', T.openTelegram);
      open.href = telegramUrl;
      open.target = '_blank';
      open.rel = 'noopener';
      action.append(open);
    } else if (c.connected && on) {
      var test = el('button', 'nt-link', T.test);
      test.type = 'button';
      test.disabled = !!busy['test-' + c.id];
      test.addEventListener('click', function () {
        run('test-' + c.id, call('/test', { channel: c.id })).then(function () { if (notice.hidden) say(T.sent, 'ok'); });
      });
      action.append(test);
    }
    row.append(icon(ICONS[c.id]), el('span', 'nt-name', T.names[c.id]), el('span', 'nt-detail', detailOf(c)), action,
      toggle(on, T.names[c.id], function (next) { switchChannel(c, next); }, busy[c.id] || blocked));
    if (c.id === 'signal' && signalStep) row.append(signalForm());
    return row;
  }

  function savePrefs() {
    return run('prefs', call('/prefs', { prefs: state.prefs }, 'PUT'));
  }

  function matrix() {
    var live = state.channels.filter(function (c) { return c.connected; });
    if (!live.length) return el('p', 'nt-empty', T.none);
    var grid = el('div', 'nt-grid');
    grid.style.setProperty('--nt-cols', live.length);
    grid.setAttribute('role', 'table');
    var head = el('div', 'nt-grid-row');
    head.setAttribute('role', 'row');
    head.append(el('span'), el('span'));
    live.forEach(function (c) {
      var cell = el('span', 'nt-grid-head');
      cell.setAttribute('role', 'columnheader');
      cell.title = T.names[c.id];
      cell.setAttribute('aria-label', T.names[c.id]);
      cell.append(icon(ICONS[c.id]));
      head.append(cell);
    });
    grid.append(head);
    KINDS.forEach(function (kind) {
      var row = el('div', 'nt-grid-row');
      row.setAttribute('role', 'row');
      row.append(icon(ICONS[kind]), el('span', 'nt-name', T.kinds[kind]));
      live.forEach(function (c) {
        var cell = el('label', 'nt-check');
        var box = el('input');
        box.type = 'checkbox';
        box.checked = !!state.prefs.kinds[kind][c.id];
        box.disabled = !!busy.prefs;
        box.setAttribute('aria-label', T.kinds[kind] + ', ' + T.names[c.id]);
        box.addEventListener('change', function () {
          state.prefs.kinds[kind][c.id] = box.checked;
          savePrefs();
        });
        cell.append(box);
        row.append(cell);
      });
      grid.append(row);
    });
    return grid;
  }

  function timeInput(value, label, onChange) {
    var input = el('input', 'nt-time');
    input.type = 'time';
    input.value = value;
    input.setAttribute('aria-label', label);
    input.addEventListener('change', function () { if (input.value) onChange(input.value); });
    return input;
  }

  function options() {
    var box = el('div', 'bk-files');
    var lead = el('div', 'nt-option');
    var select = el('select', 'nt-select');
    select.setAttribute('aria-label', T.lead);
    [0, 15, 60, 1440].forEach(function (m) { select.append(new Option(T.leads[m], m, false, state.prefs.lead === m)); });
    select.addEventListener('change', function () { state.prefs.lead = Number(select.value); savePrefs(); });
    lead.append(icon('calendar-due'), el('span', 'nt-name', T.lead), select);

    var digest = el('div', 'nt-option');
    digest.append(icon('sun'), el('span', 'nt-name', T.digest), timeInput(state.prefs.digestTime, T.digest, function (v) { state.prefs.digestTime = v; savePrefs(); }));

    var quiet = el('div', 'nt-option');
    var hours = el('span', 'nt-hours');
    hours.append(timeInput(state.prefs.quiet.from, T.from, function (v) { state.prefs.quiet.from = v; savePrefs(); }), el('span', 'nt-to', T.to),
      timeInput(state.prefs.quiet.to, T.to, function (v) { state.prefs.quiet.to = v; savePrefs(); }));
    hours.dataset.off = String(!state.prefs.quiet.on);
    quiet.append(icon('moon'), el('span', 'nt-name', T.quiet), hours, toggle(state.prefs.quiet.on, T.quiet, function (next) { state.prefs.quiet.on = next; savePrefs(); }, busy.prefs));
    box.append(lead, digest, quiet);
    return box;
  }

  function draw() {
    if (!state) return;
    // Keep the caret where it was: only the Signal form holds typed text, and it is rebuilt on purpose at each step.
    panel.textContent = '';
    var list = el('div', 'bk-files');
    state.channels.forEach(function (c) { list.append(channelRow(c)); });
    panel.append(el('h3', 'bk-group', T.channels), list, el('h3', 'bk-group', T.what), matrix(), el('h3', 'bk-group', T.options), options());
  }

  // Back from Google (Gmail): say what happened and clean the address.
  var query = new URLSearchParams(window.location.search);
  var outcome = query.get('error');
  if (query.get('section') === 'notifications') {
    section.open = true;
    if (outcome || query.has('connected')) {
      query.delete('error');
      query.delete('connected');
      history.replaceState(null, '', window.location.pathname + '?' + query);
    }
  }

  panel.textContent = T.loading;
  Promise.all([call(''), readDevice()]).then(function (out) {
    state = out[0];
    draw();
    var gmail = state.channels.filter(function (c) { return c.id === 'gmail'; })[0];
    if (outcome) say(outcome === 'unconfigured' ? 'failed' : outcome);
    else if (gmail && gmail.error) say(gmail.error);
  }, function (err) {
    panel.textContent = '';
    say(err.message);
  });
})();
