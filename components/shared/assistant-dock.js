/*
 * Role: the Assistant box docked at the bottom of every view (Table, Gantt, Kanban, Mindmap, Dashboard,
 * Documents, Entités). Folded, it is the message box plus the last reply on one line. The top edge
 * opens it the way Triage opens a row or its split: drag anywhere on that edge to reveal more or less
 * of the conversation, click to fold, double-click to come back to the usual height. The AI
 * (KanbanAI.run, with the board's cards and lists) decides what to create or change; files are
 * attached to the cards it creates.
 *
 *   AssistantDock.mount({ t, after: mountEl, onRefresh, isBusy })
 *     after     element the dock is inserted after (the view's mount node, inside a flex-column body)
 *     onRefresh () => any   called after the AI wrote something, to reload the view
 *     isBusy    () => bool  unused here (kept so the views' calls stay valid)
 *   → { root, focus, toggle }   toggle() focuses the box
 */
(function (global) {
  'use strict';

  var live = null; // the dock on this page, so Ctrl+F can ask without opening a second chat
  var LOG_KEEP = 50; // lines kept for the session; folded, only the last one is shown
  var LOG_MIN_H = 160; // smaller than this, an answer is unreadable
  var LOG_DEFAULT_H = 360;
  var LOG_MAX_H = 640;
  var COLLAPSE_UNDER = 28; // a drag below this folds the conversation
  var GRIP_KEY = 'tp.assistantDock.history';

  /** Open height of the conversation. Under COLLAPSE_UNDER it folds; the caller keeps the previous open height. */
  function clampLog(h, max) {
    var cap = typeof max === 'number' && max > 0 ? max : LOG_MAX_H;
    if (cap < LOG_MIN_H) cap = LOG_MIN_H;
    var n = Number(h);
    if (!(n > COLLAPSE_UNDER)) return { open: false, h: LOG_DEFAULT_H };
    if (n < LOG_MIN_H) n = LOG_MIN_H;
    if (n > cap) n = cap;
    return { open: true, h: Math.round(n) };
  }

  function logMax() {
    var view = global.innerHeight || 800;
    return Math.max(LOG_MIN_H, Math.min(LOG_MAX_H, Math.round(view * 0.6) - 80));
  }
  var MAX_CARDS = 4; // task panels kept open above the box; the oldest closes first
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /** The assistant's blob, still (no blink, no glow). */
  function avatar() {
    var face = el('span', 'ad-dock-avatar');
    face.setAttribute('aria-hidden', 'true');
    face.innerHTML = global.UserProfile.berryAvatarSvg('blue', { size: 28 });
    return face;
  }

  function icon(name) {
    var i = el('i', 'ti ti-' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  function stamp() {
    var d = new Date();
    return ('0' + d.getHours()).slice(-2) + 'h' + ('0' + d.getMinutes()).slice(-2);
  }

  /**
   * What the box says about an AI result. A task that was just created is not repeated as a line: it opens as a
   * task panel (`created`, one per new card) when the page can show one (`rich`); otherwise it stays a line.
   * -> { text, kind: 'ai' | 'error', created: [{ id, title, list, text }] }
   */
  function outcome(res, rich) {
    res = res || {};
    var applied = res.applied || [];
    var failed = res.failed || [];
    var made = rich ? (res.created || []).filter(function (c) { return c && c.id; }) : [];
    var madeText = made.map(function (c) { return c.text; });
    var rest = applied.filter(function (s) { return madeText.indexOf(s) < 0; });
    var parts = [];
    if (rest.length) parts.push(rest.join(', '));
    else if (!made.length) parts.push(res.message || 'Rien à faire.');
    if (failed.length) parts.push('Échec : ' + failed.join(' ; '));
    return { text: parts.join(', '), kind: failed.length && !applied.length ? 'error' : 'ai', created: made };
  }

  /** Thrown before a message is sent when no model is connected; the text stays in the box for later. */
  function notConnected() {
    var err = new Error('Connectez une IA pour écrire à l’assistant.');
    err.reason = 'not-connected';
    return err;
  }

  function mount(opts) {
    opts = opts || {};
    var t = opts.t;
    var busy = false;
    var log = []; // { who: 'me' | 'ai' | 'error', text, at, action? }
    var cards = []; // task panels: { destroy }

    var root = el('div', 'ad-dock');
    if (opts.after && opts.after.parentNode) opts.after.parentNode.insertBefore(root, opts.after.nextSibling);
    else document.body.appendChild(root);

    var logEl = el('div', 'ad-dock-log');
    logEl.setAttribute('role', 'log');
    logEl.setAttribute('aria-live', 'polite');
    var composer = el('div', 'ad-dock-composer');
    var input = el('textarea', 'ad-dock-input');
    input.setAttribute('data-ai', 'off');
    input.rows = 1;
    input.placeholder = 'Une tâche, une idée, une image…';
    input.setAttribute('aria-label', 'Message à l\'assistant');
    var send = el('button', 'ad-dock-btn ad-dock-send');
    send.type = 'button';
    send.title = 'Envoyer (Entrée)';
    send.setAttribute('aria-label', 'Envoyer');
    send.appendChild(icon('arrow-up'));
    var stop = el('button', 'ad-dock-btn ad-dock-stop');
    stop.type = 'button';
    stop.hidden = true;
    stop.title = 'Arrêter (Échap)';
    stop.setAttribute('aria-label', 'Arrêter');
    var stopTurn = null; // set while a reply can still be stopped
    composer.appendChild(input);
    // Appended to the dock below; attach() needs the composer to have a parent.
    root.appendChild(composer);
    var box = global.AssistantComposer.attach({
      root: root, host: composer, input: input, t: t,
      onChange: function () { refreshSend(); },
      onError: function (message) { addLog('error', message); }
    });
    var bar = box.bar;
    var schedTasks = [];
    var schedTimer = null;
    var schedBtn = el('button', 'ad-dock-btn ad-dock-sched');
    schedBtn.type = 'button';
    schedBtn.hidden = true;
    schedBtn.title = 'Rappels';
    schedBtn.setAttribute('aria-label', 'Rappels');
    schedBtn.setAttribute('aria-expanded', 'false');
    schedBtn.appendChild(icon('alarm'));
    var schedCount = el('span', 'ad-dock-sched-count');
    schedCount.setAttribute('aria-hidden', 'true');
    schedBtn.appendChild(schedCount);
    var schedPop = el('div', 'agent-sched-pop');
    schedPop.hidden = true;
    bar.appendChild(schedBtn);
    composer.appendChild(schedPop);
    // Phones: the box rests as one line (text, "…", send); "…" opens the files and settings under it (assistant-dock.css).
    var more = el('button', 'ad-dock-btn ad-dock-more');
    more.type = 'button';
    more.title = 'Plus d’options';
    more.setAttribute('aria-label', 'Plus d’options');
    more.setAttribute('aria-expanded', 'false');
    more.appendChild(icon('dots'));
    function setMore(on) {
      root.classList.toggle('is-more', on);
      more.setAttribute('aria-expanded', on ? 'true' : 'false');
    }
    more.addEventListener('click', function () { setMore(!root.classList.contains('is-more')); });
    bar.appendChild(stop);
    bar.appendChild(more);
    bar.appendChild(send);
    // Hands-free conversation (voice-talk.js): a sentence heard is sent like a typed one, the reply is read aloud.
    var talk = global.VoiceTalk ? global.VoiceTalk.attach({
      bar: bar,
      before: stop,
      input: input,
      submit: function () { submit(); },
      busy: function () { return busy; },
      note: function (message) { addLog('notice', message); }
    }) : null;
    var loadHost = el('div', 'ad-dock-load');
    loadHost.hidden = true;
    var cardsEl = el('div', 'ad-dock-cards'); // task panels float above the box, so the view behind does not move
    cardsEl.hidden = true;
    // Top edge, like the Triage split: drag anywhere to reveal more or less, click to fold,
    // double-click to come back to the usual height. A folded line also opens on click.
    var grip = el('div', 'ad-dock-grip');
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-orientation', 'horizontal');
    grip.tabIndex = 0;
    var gripIcon = icon('chevron-up');
    grip.appendChild(gripIcon);
    var open = false;
    var logH = LOG_DEFAULT_H;
    try {
      var saved = JSON.parse(global.localStorage.getItem(GRIP_KEY) || 'null');
      if (saved) {
        open = !!saved.open;
        var restored = clampLog(saved.h, LOG_MAX_H);
        if (restored.open && saved.h >= LOG_MIN_H) logH = restored.h; // a saved sliver gets the default
      }
    } catch (e) { /* storage unavailable: defaults */ }
    function persist() {
      try { global.localStorage.setItem(GRIP_KEY, JSON.stringify({ open: open, h: logH })); } catch (e2) { /* ignore */ }
    }
    function paintSize() {
      root.classList.toggle('is-open', open);
      grip.setAttribute('aria-expanded', open ? 'true' : 'false');
      var label = open ? 'Replier' : 'Déplier';
      grip.setAttribute('aria-label', label);
      grip.title = label;
      gripIcon.className = 'ti ti-chevron-' + (open ? 'down' : 'up');
      if (open) {
        logEl.hidden = false;
        // A cap, not a height: a short conversation never leaves a tall empty box.
        logEl.style.height = '';
        logEl.style.maxHeight = Math.min(logH, logMax()) + 'px';
      } else {
        logEl.style.height = '';
        logEl.style.maxHeight = '';
        logEl.hidden = !log.length;
      }
    }
    function applyOpen() {
      renderLog();
      persist();
    }
    function setFromHeight(next) {
      var was = open;
      var c = clampLog(next, logMax());
      open = c.open;
      if (c.open) logH = c.h;
      if (was !== open) renderLog();
      else paintSize();
    }
    grip.addEventListener('pointerdown', function (ev) {
      if (ev.button) return;
      var y0 = ev.clientY;
      var h0 = logEl.hidden ? 0 : logEl.getBoundingClientRect().height;
      var moved = false;
      grip.classList.add('is-drag');
      document.documentElement.classList.add('ad-resizing');
      function move(e) {
        if (!moved && Math.abs(e.clientY - y0) < 4) return;
        moved = true;
        setFromHeight(h0 + (y0 - e.clientY));
      }
      function end() {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', end);
        document.removeEventListener('pointercancel', end);
        grip.classList.remove('is-drag');
        document.documentElement.classList.remove('ad-resizing');
        if (!moved) { open = !open; renderLog(); }
        persist();
      }
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', end);
      document.addEventListener('pointercancel', end);
      ev.preventDefault();
      ev.stopPropagation();
    });
    grip.addEventListener('dblclick', function () {
      open = true;
      logH = Math.min(LOG_DEFAULT_H, logMax());
      applyOpen();
    });
    grip.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        setFromHeight((open ? logH : 0) + (e.key === 'ArrowUp' ? 32 : -32));
        persist();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open = !open;
        applyOpen();
      }
    });
    logEl.addEventListener('click', function (e) {
      if (open) return;
      if (e.target.closest && e.target.closest('button')) return;
      open = true;
      applyOpen();
    });
    var guideHost = el('div', 'ag-guide-host ad-dock-guide');
    guideHost.hidden = true;
    root.appendChild(grip);
    root.appendChild(cardsEl);
    root.appendChild(logEl);
    root.appendChild(loadHost);
    root.appendChild(guideHost);
    root.appendChild(box.atts);
    root.appendChild(composer);
    applyOpen();

    function addLog(who, text, action, err) {
      log.push({ who: who, text: text, at: Date.now(), action: action || null, err: err || null });
      if (log.length > LOG_KEEP) log.shift();
      renderLog();
    }

    function renderLog() {
      paintSize();
      logEl.innerHTML = '';
      // Folded: one line, the latest reply. Open: the whole conversation, at the height that was dragged.
      var shown = open ? log : (log.length ? [log[log.length - 1]] : []);
      if (!open) logEl.hidden = !shown.length;
      shown.forEach(function (m) {
        var row = el('div', 'ad-dock-msg is-' + m.who);
        if (m.who !== 'me') row.appendChild(avatar());
        if (open && m.who === 'error' && m.err && global.TpErrors && global.TpErrors.card) {
          // Open: the shared error panel (cause, fix, copy, ignore). The draft is back in the box to send again.
          row.appendChild(global.TpErrors.card(m.text, {
            err: { message: m.text, reply: m.err.reply },
            scope: 'assistant',
            ctx: { source: 'assistant' },
            onIgnore: function () {
              log = log.filter(function (x) { return x !== m; });
              renderLog();
            }
          }));
          logEl.appendChild(row);
          return;
        }
        row.appendChild(el('span', 'ad-dock-msg-text', m.text));
        if (m.who === 'error' && m.err && global.TpErrors) {
          // The message, the AI's unreadable reply and recent console lines, ready to paste.
          row.appendChild(global.TpErrors.copyButton({ message: m.text, reply: m.err && m.err.reply }, { source: 'assistant' }));
        }
        if (m.action) {
          var act = el('button', 'ad-dock-msg-act', m.action.label);
          act.type = 'button';
          // Keep focus in the box: on a phone it folds when it loses focus, which moves the button away before the tap lands.
          act.addEventListener('mousedown', function (e) { e.preventDefault(); });
          act.addEventListener('click', function () {
            log = log.filter(function (x) { return x !== m; });
            renderLog();
            try { m.action.run(); } catch (e) { /* the host reports its own errors */ }
          });
          row.appendChild(act);
        }
        logEl.appendChild(row);
      });
      if (open) logEl.scrollTop = logEl.scrollHeight;
    }

    function refreshView() {
      if (typeof opts.onRefresh === 'function') try { opts.onRefresh(); } catch (e) { /* view gone */ }
    }

    /** A task the assistant just created, open as the shared task panel (status, progress, priority, date, people, description). */
    function addCard(made) {
      var CQ = global.CardQuick;
      var entry = el('div', 'ad-dock-card');
      var panel = el('div', 'ad-dock-card-panel');
      var col = el('div', 'ad-dock-card-col');
      col.appendChild(panel);
      entry.appendChild(avatar());
      entry.appendChild(col);
      cardsEl.appendChild(entry);
      var quick = null;
      var asking = null; // the follow-up question under the panel, if any
      var item = {
        destroy: function () {
          if (quick) quick.destroy();
          quick = null;
          if (entry.parentNode) entry.parentNode.removeChild(entry);
          cards = cards.filter(function (c) { return c !== item; });
          cardsEl.hidden = !cards.length;
          input.focus();
        },
      };
      cards.push(item);
      quick = CQ.mount(panel, {
        t: t,
        cardId: made.id,
        name: made.title,
        waitForCard: true,
        onChange: refreshView,
        onClose: item.destroy,
        onToast: function (message, kind, action) {
          if (kind === 'error') addLog('error', message);
          else if (action) addLog('ai', message, action);
        },
        onGone: function () {
          item.destroy();
          refreshView();
        },
      });
      /** One question from the assistant under the card; the answer goes back to the AI about this card only. */
      function showQuestion(fu, round) {
        if (asking && asking.parentNode) asking.parentNode.removeChild(asking);
        asking = null;
        if (!fu || !fu.question) return;
        var node = el('div', 'ad-dock-ask');
        node.appendChild(el('div', 'ad-dock-ask-q', fu.question));
        var choices = el('div', 'ad-dock-ask-choices');
        (fu.choices || []).forEach(function (c) {
          var b = el('button', 'ad-dock-ask-choice', c);
          b.type = 'button';
          b.addEventListener('click', function () { answer(c); });
          choices.appendChild(b);
        });
        if (choices.childNodes.length) node.appendChild(choices);
        var row = el('div', 'ad-dock-ask-row');
        var field = el('input', 'ad-dock-ask-input');
        field.type = 'text';
        field.placeholder = 'Une autre réponse';
        field.setAttribute('data-ai', 'off');
        field.setAttribute('aria-label', fu.question);
        field.addEventListener('keydown', function (e) {
          e.stopPropagation();
          if (e.key === 'Enter' && !e.isComposing && field.value.trim()) { e.preventDefault(); answer(field.value.trim()); }
          else if (e.key === 'Escape') { skip(); }
        });
        var skipBtn = el('button', 'ad-dock-ask-skip', 'Passer');
        skipBtn.type = 'button';
        skipBtn.addEventListener('click', skip);
        row.appendChild(field);
        row.appendChild(skipBtn);
        node.appendChild(row);
        function skip() { showQuestion(null); } // the card stays as it is
        function answer(text) {
          if (busy) return;
          node.classList.add('is-busy');
          answerFollowUp(made, fu, text, round, function (next) {
            if (!entry.isConnected) return;
            if (quick && quick.refresh) quick.refresh();
            showQuestion(next, round + 1);
          }, function () { node.classList.remove('is-busy'); });
        }
        col.appendChild(node);
        asking = node;
        if (entry.scrollIntoView) entry.scrollIntoView({ block: 'nearest' });
      }
      if (made.followUp) showQuestion(made.followUp, 1);
      while (cards.length > MAX_CARDS) cards[0].destroy();
      cardsEl.hidden = false;
      return entry;
    }

    var FOLLOW_UP_ROUNDS = 2; // questions asked about one card, then the assistant stops asking

    /** Sends the answer to a follow-up question to the AI as a message about that card. next(followUp|null) when it answered. */
    function answerFollowUp(made, fu, text, round, next, done) {
      var AI = global.KanbanAI;
      var TT = global.TableTrello;
      var PA = global.PriorityAgent;
      if (!AI || !TT) { addLog('error', 'Assistant indisponible sur cette page.'); return done(); }
      busy = true;
      refreshSend();
      addLog('me', text);
      startLoad();
      var providerP = PA && PA.getProvider ? PA.getProvider(t).catch(function () { return null; }) : Promise.resolve(null);
      Promise.all([TT.load(t), providerP]).then(function (pair) {
        var board = pair[0];
        if (PA && PA.isConfigured && !PA.isConfigured(pair[1])) throw notConnected();
        var row = (board.rows || []).filter(function (r) { return r.id === made.id; })[0];
        if (!row) throw new Error('La carte n’est plus sur le tableau.');
        var chosen = box.runOptions(pair[1]);
        return AI.run(t, {
          llm: chosen.llm,
          allow: chosen.allow,
          access: chosen.access,
          contextCards: chosen.contextCards,
          text: 'Tu m’as demandé « ' + fu.question + ' ». Ma réponse : ' + text,
          target: row,
          rows: board.rows,
          lists: board.lists,
          onStatus: function (phase) { if (loadCtl) loadCtl.setPhase(phase); }
        });
      }).then(function (res) {
        var out = outcome(res, false);
        if (out.text) addLog(out.kind, out.text);
        if (talk) talk.answered(out.text);
        var CQ = global.CardQuick;
        if (CQ && CQ.invalidate) CQ.invalidate();
        if ((res.applied || []).length) refreshView();
        var more = res.followUp && round < FOLLOW_UP_ROUNDS ? res.followUp : null;
        next(more);
      }, function (err) {
        if (talk) talk.answered('');
        addLog('error', (err && (err.message || err.reason)) || 'Erreur de l’assistant.', null, err);
      }).then(function () {
        stopLoad();
        busy = false;
        refreshSend();
        done();
      });
    }

    var loadCtl = null;
    var turnEstimate = 8000;

    function stopLoad() {
      if (loadCtl) {
        var waited = loadCtl.elapsed();
        if (waited > 400) turnEstimate = Math.round(turnEstimate * 0.35 + waited * 0.65);
        loadCtl.stop();
        loadCtl = null;
      }
      loadHost.hidden = true;
      loadHost.textContent = '';
    }

    function startLoad() {
      stopLoad();
      var UI = global.AgentUI;
      if (!UI || typeof UI.mountLoading !== 'function') return;
      loadHost.hidden = false;
      loadHost.appendChild(avatar());
      loadCtl = UI.mountLoading(loadHost, {
        estimateMs: turnEstimate,
        phases: ['prepare', 'send', 'read', 'write'],
        phase: 'prepare'
      });
    }

    function refreshSend() {
      send.disabled = busy || (!input.value.trim() && !box.list().length);
      input.disabled = busy;
      root.classList.toggle('is-busy', busy);
    }

    function grow() {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight + input.offsetHeight - input.clientHeight, 140) + 'px';
    }

    function openDockGuide(spec) {
      if (!global.AgentGuides || typeof AgentGuides.mount !== 'function') return;
      AgentGuides.mount(guideHost, spec);
    }

    function paintSched() {
      var n = schedTasks.length;
      schedBtn.hidden = n === 0;
      schedCount.textContent = n ? String(n) : '';
      if (!n) {
        schedPop.hidden = true;
        schedBtn.setAttribute('aria-expanded', 'false');
        return;
      }
      if (schedPop.hidden) return;
      schedPop.replaceChildren();
      var now = Date.now();
      schedTasks.forEach(function (task) {
        var row = el('div', 'agent-sched-row');
        var label = el('span', 'agent-sched-text', task.message);
        var time = el('span', 'agent-sched-time', AgentGuides ? AgentGuides.formatRemain(task.at - now) : '');
        var cancel = el('button', 'agent-sched-x', '\u00d7');
        cancel.type = 'button';
        cancel.setAttribute('aria-label', 'Annuler');
        cancel.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          schedTasks = schedTasks.filter(function (item) { return item.id !== task.id; });
          paintSched();
        });
        row.appendChild(label);
        row.appendChild(time);
        row.appendChild(cancel);
        schedPop.appendChild(row);
      });
      var rect = schedBtn.getBoundingClientRect();
      schedPop.style.left = Math.max(8, rect.right - 240) + 'px';
      schedPop.style.bottom = (window.innerHeight - rect.top + 6) + 'px';
    }

    function ensureSched() {
      if (schedTimer) return;
      schedTimer = setInterval(function () {
        if (!global.AgentGuides) return;
        var split = AgentGuides.dueTasks(schedTasks, Date.now());
        split.due.forEach(function (task) { addLog('ai', task.message); });
        schedTasks = split.pending;
        paintSched();
        if (!schedTasks.length) {
          clearInterval(schedTimer);
          schedTimer = null;
        }
      }, 1000);
    }

    function addDockSchedule(check) {
      if (!check || !check.message) return;
      var now = Date.now();
      schedTasks.push({
        id: 'c' + now + '-' + schedTasks.length,
        message: check.message,
        at: now + check.seconds * 1000
      });
      ensureSched();
      paintSched();
    }

    schedBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (!schedTasks.length) return;
      var openPop = schedPop.hidden;
      schedPop.hidden = !openPop;
      schedBtn.setAttribute('aria-expanded', openPop ? 'true' : 'false');
      paintSched();
    });
    document.addEventListener('pointerdown', function (e) { // iOS sends no mousedown for a tap on a plain area
      if (schedPop.hidden) return;
      if (schedBtn.contains(e.target) || schedPop.contains(e.target)) return;
      schedPop.hidden = true;
      schedBtn.setAttribute('aria-expanded', 'false');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !global.AgentGuides || guideHost.hidden) return;
      AgentGuides.close(guideHost);
    });

    function submit() {
      var text = input.value.trim();
      var sending = box.list();
      if (busy || (!text && !sending.length)) return;
      setMore(false);
      if (text && global.AgentGuides && typeof AgentGuides.matchIntent === 'function') {
        var guideIntent = AgentGuides.matchIntent(text);
        if (guideIntent) openDockGuide(guideIntent);
      }
      var AI = global.KanbanAI;
      var TT = global.TableTrello;
      if (!AI || !TT) return addLog('error', 'Assistant indisponible sur cette page.');
      busy = true;
      var stopped = false;
      stopTurn = function () {
        stopped = true;
        stopTurn = null;
        stop.hidden = true;
        stopLoad();
        busy = false;
        input.value = text;
        grow();
        refreshSend();
        addLog('ai', 'Arrêté.');
        input.focus();
      };
      addLog('me', (text || '') + (sending.length ? (text ? ' ' : '') + '+ ' + sending.length + (sending.length > 1 ? ' fichiers' : ' fichier') : ''));
      input.value = '';
      grow();
      refreshSend();
      var instant = !sending.length && ((AI.socialReply && AI.socialReply(text)) || (AI.arithmeticReply && AI.arithmeticReply(text)));
      if (!instant) startLoad();
      stop.hidden = !!instant;
      box.attachments(sending).then(function (attachments) {
        var PA = global.PriorityAgent;
        var providerP = box.prefs() && PA && PA.getProvider ? PA.getProvider(t).catch(function () { return null; }) : Promise.resolve(null);
        return Promise.all([TT.load(t), providerP]).then(function (pair) {
          var board = pair[0];
          // No model connected: the submit handler restores the typed text and shows the connect state.
          if (PA && PA.isConfigured && !PA.isConfigured(pair[1])) throw notConnected();
          if (loadCtl) loadCtl.setPhase('send');
          var chosen = box.runOptions(pair[1]);
          return AI.run(t, {
            llm: chosen.llm,
            allow: chosen.allow,
            access: chosen.access,
            contextCards: chosen.contextCards,
            text: text,
            rows: board.rows,
            lists: board.lists,
            attachments: attachments,
            files: sending.map(function (a) { return a.file; }),
            isStopped: function () { return stopped; },
            onStatus: function (phase) {
              if (stopped) return;
              if (phase === 'write') stop.hidden = true; // the board is being changed: too late to stop
              if (loadCtl) loadCtl.setPhase(phase);
            }
          });
        });
      }).then(function (res) {
        if (stopped) return;
        var CQ = global.CardQuick;
        var out = outcome(res, !!(CQ && typeof CQ.mount === 'function'));
        if (out.text) addLog(out.kind, out.text);
        if (talk) talk.answered(out.text);
        (res.guides || []).forEach(openDockGuide);
        (res.checks || []).forEach(addDockSchedule);
        if (res.followUp) out.created.forEach(function (c) { if (c.id === res.followUp.cardId) c.followUp = res.followUp; });
        if (out.created.length) {
          CQ.invalidate(); // the snapshot taken before the creation does not hold these cards
          var entries = out.created.map(addCard);
          if (entries[0].scrollIntoView) entries[0].scrollIntoView({ block: 'start' }); // earlier panels scroll away
        }
        if (res.applied.length) {
          box.discard(sending);
          refreshView();
        } else if (!res.failed.length && AI.keepsDraft && AI.keepsDraft(text, res.message)) {
          input.value = text; // a real question came back: keep the draft so it can be edited
          grow();
        }
      }, function (err) {
        if (stopped) return;
        if (talk) { if (err && err.reason === 'not-connected') talk.end(); else talk.answered(''); }
        input.value = text;
        grow();
        // The connect state is expected, not a bug: no copy-for-support button on it.
        if (err && err.reason === 'not-connected') {
          // Expected state, not a failure: say what to do and offer the one button that does it.
          addLog('notice', err.message, { label: 'Connecter', run: function () { global.location.assign('./assistant.html'); } });
          return;
        }
        addLog('error', (err && (err.message || err.reason)) || 'Erreur de l’assistant.', null, err);
      }).then(function () {
        if (stopped) return;
        stopTurn = null;
        stop.hidden = true;
        stopLoad();
        busy = false;
        refreshSend();
        input.focus();
      });
    }

    input.addEventListener('input', function () { grow(); refreshSend(); });
    input.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
      else if (e.key === 'Escape') input.blur();
    });
    send.addEventListener('click', submit);
    function halt() { if (stopTurn) stopTurn(); }
    stop.addEventListener('click', halt);
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape') halt(); }, true);
    renderLog();
    refreshSend();
    function focus() { try { input.focus(); } catch (e) { /* ignore */ } }
    /** Send one search question. The board is not edited; the model only answers. */
    function ask(text) {
      var q = String(text || '').trim();
      if (!q || busy) return false;
      input.value = 'Cherche dans le tableau, sans rien modifier : ' + q;
      grow();
      refreshSend();
      focus();
      submit();
      return true;
    }
    // Publish the dock's height so floating things near the bottom (task panel, toasts, "+") stay clear of it
    // when it is expanded; 0 once it is gone from the page.
    function publishHeight() {
      var h = root.isConnected ? Math.round(root.getBoundingClientRect().height) : 0;
      try { document.documentElement.style.setProperty('--ad-dock-h', h + 'px'); } catch (e) { /* style unavailable */ }
    }
    if (global.ResizeObserver) new global.ResizeObserver(publishHeight).observe(root);
    if (typeof global.addEventListener === 'function') global.addEventListener('resize', publishHeight);
    publishHeight();
    live = { ask: ask };
    return { root: root, focus: focus, toggle: focus, ask: ask };
  }

  function ask(text) {
    return !!(live && live.ask(text));
  }

  // toDataUrl / named are shared with the Triage document (images pasted there are read the same way).
  var C = global.AssistantComposer || {};
  global.AssistantDock = { mount: mount, ask: ask, toDataUrl: C.toDataUrl, named: C.named, IMG_RE: C.IMG_RE, outcome: outcome, clampLog: clampLog };
})(typeof window !== 'undefined' ? window : this);
