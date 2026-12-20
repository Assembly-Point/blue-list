/*
 * Role: hands-free conversation with the assistant, ported from Orville (vvd-photo-metadata, orville-converse.js).
 * One button in the message box opens the microphone and it stays open: each sentence is sent when the user stops
 * talking, the answer is read aloud, and listening goes on. Its own voice coming back through the speakers is
 * ignored; talking over it pauses it and three words or a second more stop it; "chut" only silences it;
 * "au revoir" ends the conversation. Typing, Escape, the button or leaving the page end it too.
 * Recognition and voice are the browser's own (Web Speech API); no button where the browser has no recognition.
 *
 *   VoiceTalk.attach({ bar, before, input, submit(text), busy(), note(message) }) -> { answered(text), end(), on() } | null
 *     bar     the message box's button row; the button goes before `before` (or at the end)
 *     input   the textarea: shows what is being heard, its placeholder says the state
 *     submit  sends one sentence as a message
 *     busy    optional: true while a reply is in flight (the sentence then waits for answered())
 *     note    optional: shows a short message when the microphone cannot be used
 *   answered(text) is called with each finished reply ('' after an error) so it is read and listening resumes.
 */
(function (global) {
  'use strict';

  var MAX_FAILS = 5;
  var Model = function () { return global.VoiceTalkModel; };

  function Recognition() { return global.SpeechRecognition || global.webkitSpeechRecognition || null; }
  function synth() { return global.speechSynthesis || null; }
  function english() { return (document.documentElement.lang || '').indexOf('en') === 0; }
  function lang() { return english() ? 'en-CA' : 'fr-CA'; }

  // A Québec voice first, then any French one (or the English equivalent).
  function pickVoice() {
    var s = synth();
    var list = s && s.getVoices ? s.getVoices() : [];
    var want = lang().toLowerCase();
    var base = want.slice(0, 2);
    var exact = list.filter(function (v) { return String(v.lang).toLowerCase().replace('_', '-') === want; });
    var near = list.filter(function (v) { return String(v.lang).toLowerCase().indexOf(base) === 0; });
    var pool = exact.length ? exact : near;
    return pool.filter(function (v) { return v.localService; })[0] || pool[0] || null;
  }

  var LABELS = {
    starting: 'Ouverture du micro…',
    listening: 'Je t’écoute…',
    thinking: 'Je réfléchis…',
    speaking: 'Je parle (parle pour m’interrompre)'
  };

  function attach(opts) {
    var Ctor = Recognition();
    if (!Ctor || !opts || !opts.bar || !opts.input || !Model()) return null;
    var M = Model();
    var input = opts.input;
    var placeholder = null; // the box's own, put back when the conversation ends

    var on = false, rec = null, state = '', fails = 0, turn = 0, watch = null;
    // speech: which answer is being read. own: its words, kept a moment after it ends because the echo lags.
    var speech = 0, own = '', forget = null, barge = 0, calm = null, spokeAt = 0, utterances = [];
    var queued = '';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ad-dock-btn ad-dock-talk';
    btn.setAttribute('aria-pressed', 'false');
    var ico = document.createElement('i');
    ico.className = 'ti ti-microphone';
    ico.setAttribute('aria-hidden', 'true');
    btn.appendChild(ico);
    if (opts.before && opts.before.parentNode === opts.bar) opts.bar.insertBefore(btn, opts.before);
    else opts.bar.appendChild(btn);

    function paint() {
      var label = on ? 'Terminer la conversation (Échap)' : 'Parler à l’assistant';
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.setAttribute('data-state', on ? state : '');
      input.classList.toggle('is-talking', on);
      if (on && placeholder === null) placeholder = input.placeholder;
      if (on && LABELS[state]) input.placeholder = LABELS[state];
      else if (!on && placeholder !== null) { input.placeholder = placeholder; placeholder = null; }
    }
    function set(next) { state = next; paint(); }

    function deafen() {
      if (!rec) return;
      var old = rec;
      rec = null;
      old.onaudiostart = old.onresult = old.onerror = old.onend = null;
      try { old.abort(); } catch (e) { /* already stopped */ }
    }

    function silence() {
      speech++;
      utterances = [];
      clearTimeout(calm);
      barge = 0;
      var s = synth();
      // Chrome keeps the engine paused for every later answer when a paused one is cancelled: resume first.
      if (s) { try { s.resume(); s.cancel(); } catch (e) { /* nothing playing */ } }
    }

    function off(message) {
      if (!on) return;
      on = false;
      turn++;
      queued = '';
      deafen();
      silence();
      own = '';
      clearInterval(watch);
      set('');
      if (message && opts.note) opts.note(message);
    }

    function goodbye() {
      off();
      input.value = '';
      say('À bientôt!', function () {});
    }

    // Someone talks over it: paused at once, stopped if they go on, resumed if it was a cough.
    function interrupt(count) {
      var s = synth();
      if (!barge) {
        barge = Date.now();
        if (s) { try { s.pause(); } catch (e) { /* not supported */ } }
      }
      clearTimeout(calm);
      if (count >= 3 || Date.now() - barge > 1200) { cut(); return; }
      calm = setTimeout(function () {
        barge = 0;
        if (s) { try { s.resume(); } catch (e2) { /* not supported */ } }
      }, 1800);
    }

    function cut() {
      silence();
      set('listening');
    }

    // Reads text sentence by sentence; done() runs once, after the last one or when it is cut.
    function say(text, done) {
      var s = synth();
      var parts = M.chunks(M.clean(text));
      if (!s || !parts.length) { done(); return; }
      var mine = ++speech;
      var voice = pickVoice();
      var left = parts.length;
      var finish = function () { if (mine === speech) done(); };
      utterances = parts.map(function (part) {
        var u = new global.SpeechSynthesisUtterance(part);
        u.lang = voice ? voice.lang : lang();
        if (voice) u.voice = voice;
        u.onend = u.onerror = function () { if (--left <= 0) finish(); };
        return u; // kept in `utterances`: Chrome drops the end event of an utterance it garbage-collects
      });
      spokeAt = Date.now();
      utterances.forEach(function (u) { s.speak(u); });
    }

    function listen() {
      if (!on) return;
      deafen();
      var heard = '', mine = turn;
      var current = rec = new Ctor();
      current.lang = lang();
      current.interimResults = true;
      current.continuous = false;
      // start() returns before audio flows, and Chrome sometimes never gets there nor ends: start over.
      var live = false;
      var stuck = setTimeout(function () {
        if (live || !on || mine !== turn || rec !== current) return;
        if (++fails >= MAX_FAILS) { off('La dictée ne répond pas : vérifie le micro et la connexion.'); return; }
        listen();
      }, 4000);
      var hearing = function () {
        live = true;
        if (state !== 'thinking' && state !== 'speaking') set('listening');
      };
      current.onaudiostart = hearing;
      current.onresult = function (e) {
        if (!live) hearing();
        var text = '';
        for (var i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
        fails = 0;
        text = M.strip(text, own);
        heard = text;
        if (!text) return;
        if (state === 'speaking') interrupt(text.trim().split(/\s+/).length);
        input.value = text;
      };
      current.onerror = function (e) {
        var why = e && e.error;
        if (why === 'not-allowed' || why === 'service-not-allowed') {
          off(global.top !== global.self
            ? 'Le micro est bloqué dans ce cadre. Ouvre Blue List dans son propre onglet pour lui parler.'
            : 'Le micro est bloqué. Autorise-le dans les réglages du site (le cadenas à gauche de l’adresse), puis réessaie.');
        } else if (why === 'audio-capture') {
          off('Aucun micro trouvé.');
        } else if (why === 'network' && ++fails >= MAX_FAILS) {
          off('La dictée ne répond pas : vérifie la connexion.');
        }
      };
      current.onend = function () {
        clearTimeout(stuck);
        if (!on || mine !== turn || rec !== current) return;
        rec = null;
        var said = heard.trim();
        if (state === 'speaking' && M.isQuiet(said)) { cut(); input.value = ''; listen(); return; }
        if (!said) {
          setTimeout(function () { if (on && mine === turn && !rec) listen(); }, 30 + fails * 2000);
          return;
        }
        if (M.isEnd(said)) { goodbye(); return; }
        if (state === 'speaking') cut();
        send(said);
        listen();
      };
      try {
        if (!state) set('starting');
        current.start();
      } catch (err) {
        off('La dictée n’a pas démarré, réessaie.');
      }
    }

    function send(said) {
      silence();
      if (opts.busy && opts.busy()) {
        queued = queued ? queued + ' ' + said : said; // sent as soon as the reply in flight is in
        input.value = queued;
        set('thinking');
        return;
      }
      set('thinking');
      input.value = said;
      opts.submit(said);
    }

    function start() {
      if (on) return;
      on = true;
      fails = 0;
      state = '';
      var mine = ++turn;
      // An empty utterance in the click unlocks speech on Safari and iOS for the later answers.
      var s = synth();
      if (s) { try { s.cancel(); s.speak(new global.SpeechSynthesisUtterance('')); } catch (e) { /* no voice */ } }
      watch = setInterval(function () {
        if (!on || mine !== turn) return;
        // Leaving the tab or the page ends it: nobody expects a microphone open elsewhere.
        if (document.hidden || !btn.isConnected) { off(); return; }
        // Some browsers never send the last end event: a silent engine means the answer is over.
        if (state === 'speaking' && Date.now() - spokeAt > 1500 && s && !s.speaking && !s.pending) {
          speech++;
          set('listening');
        }
      }, 700);
      listen();
    }

    function answered(text) {
      if (!on) return;
      if (queued) {
        var next = queued;
        var mine = turn;
        queued = '';
        // After the box has finished with the reply (it is still busy while this runs).
        setTimeout(function () {
          if (!on || mine !== turn) return;
          input.value = next;
          opts.submit(next);
        }, 0);
        return;
      }
      if (!rec) listen();
      clearTimeout(forget);
      silence();
      var spoken = M.clean(text);
      if (!spoken) { set('listening'); return; }
      own = spoken;
      set('speaking');
      say(spoken, function () {
        if (!on) return;
        barge = 0;
        set('listening');
        forget = setTimeout(function () { own = ''; }, 2500);
      });
    }

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      if (on) { off(); return; }
      start();
      input.value = '';
    });
    // Typing takes over from talking (programmatic changes send no input event).
    input.addEventListener('input', function () { off(); });
    document.addEventListener('keydown', function (e) { if (on && e.key === 'Escape') off(); }, true);
    paint();

    return {
      answered: answered,
      end: function () { off(); },
      on: function () { return on; },
      button: btn
    };
  }

  global.VoiceTalk = { attach: attach, supported: function () { return !!Recognition(); } };
})(typeof window !== 'undefined' ? window : this);
