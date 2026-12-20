/*
 * Role: the Assistant page's chat uses the same message box as the other pages (assistant-composer.js):
 * files, images, tools access, power, context size and model. A message with files goes to the same engine
 * as the dock (KanbanAI), which can turn them into tasks and attach them; a text message stays a chat turn.
 *
 *   AssistantChatComposer.mount(M)  M is the agent UI state; sets M.dockComposer
 */
(function (global) {
  'use strict';

  /** Tools the chat may still run when the box is on "Lecture": nothing that writes to the board. */
  var READ_SAFE = /^(?:set_agent_|trigger_effect|point_at)|timer|remind/;

  /** Drop the chat actions the chosen tools access does not allow. */
  function allowedActions(access, actions) {
    var list = actions || [];
    if (access === 'read') return list.filter(function (a) { return a && READ_SAFE.test(a.tool); });
    if (access === 'write') return list.filter(function (a) { return a && !/^remove_/.test(a.tool); });
    return list;
  }

  function mount(M) {
    if (!global.AssistantComposer || !M.composer) return;
    var box;

    M.composer.classList.add('ad-dock-composer', 'agent-composer--dock');
    M.input.classList.add('ad-dock-input');
    M.input.rows = 1;
    M.sendBtn.classList.remove('tp-button');
    M.sendBtn.classList.add('ad-dock-btn', 'ad-dock-send');
    M.sendBtn.title = 'Envoyer (Entrée)';
    M.sendBtnIcon.className = 'ti ti-arrow-up agent-send-btn-icon';

    box = global.AssistantComposer.attach({
      root: M.composer,
      host: M.composer,
      input: M.input,
      t: M.t,
      onError: function (message) { M.setError(message); }
    });
    var stop = document.createElement('button');
    stop.type = 'button';
    stop.className = 'ad-dock-btn ad-dock-stop';
    stop.title = 'Arrêter (Échap)';
    stop.setAttribute('aria-label', 'Arrêter');
    stop.hidden = true;
    stop.addEventListener('click', function () { if (M.stopTurn) M.stopTurn(); });
    M.syncStop = function () { stop.hidden = !(M.pending && M.stopTurn); };
    box.bar.appendChild(stop);
    box.bar.appendChild(M.sendBtn);
    // Hands-free conversation (voice-talk.js); finalizeAssistantRow and appendTurnError hand it each reply.
    M.voiceTalk = global.VoiceTalk ? global.VoiceTalk.attach({
      bar: box.bar,
      before: stop,
      input: M.input,
      submit: function () { M.onSend(); },
      note: function (message) { M.setError(message); }
    }) : null;

    function engine() {
      if (global.KanbanAI && global.TableTrello) return Promise.resolve();
      var boot = global.AssistantDockBoot;
      return boot && boot.load ? boot.load() : Promise.resolve();
    }

    /** Settings for a chat turn. "Normal" keeps the chat's own reply budget. */
    function turnOptions() {
      var prefs = box.prefs();
      if (!prefs) return {};
      var chosen = box.runOptions(M.provider);
      var llm = prefs.power === 'balanced' ? (chosen.llm.model ? { model: chosen.llm.model } : {}) : chosen.llm;
      return { llm: llm, access: chosen.access, contextCards: chosen.contextCards };
    }

    function reply(row, text) {
      var bubble = row.querySelector('.agent-msg-bubble');
      M.revealPendingBubble(bubble, text, []);
      M.endTurnStatus(row);
      row.classList.remove('is-pending', 'is-streaming');
      row.removeAttribute('aria-busy');
      row.removeAttribute('aria-label');
      M.finalizeAssistantRow(row, text, {});
      M.attachMessageCopyControl(row);
    }

    /** true when the box holds files: they are sent here instead of the plain chat turn. */
    function submitFiles() {
      var sending = box.list();
      if (!sending.length) return false;
      if (M.pending) return true; // the files stay in the box until the reply in flight is done
      var text = (M.input.value || '').trim();
      M.pending = true;
      var gen = ++M.chatTurnGen;
      M.input.value = '';
      box.take();
      M.updateComposerEnabled();
      M.setError('');
      M.clearSuggestions();
      var label = (text ? text + ' ' : '') + '+ ' + sending.length + (sending.length > 1 ? ' fichiers' : ' fichier') +
        ' (' + sending.map(function (a) { return a.file.name; }).join(', ') + ')';
      var userRow = M.appendMessage('user', label);
      var row = M.appendPendingMessage();
      var chosen = box.runOptions(M.provider);
      M.stopTurn = function () {
        M.stopTurn = null;
        M.chatTurnGen += 1; // the late answer is ignored
        M.stopThinkingMotions();
        if (row.parentNode) row.remove();
        M.input.value = text;
        M.appendMessage('assistant', 'Arrêté.', { noFeedback: true, silent: true });
        M.releasePendingAndDrain();
      };
      M.syncStop();
      function stale() { return gen !== M.chatTurnGen; }
      engine().then(function () {
        if (!global.KanbanAI || !global.TableTrello) throw new Error('Envoi de fichiers indisponible sur cette page.');
        return Promise.all([global.TableTrello.load(M.t), box.attachments(sending)]);
      }).then(function (got) {
        return global.KanbanAI.run(M.t, {
          llm: chosen.llm,
          allow: chosen.allow,
          access: chosen.access,
          contextCards: chosen.contextCards,
          text: text,
          isStopped: stale,
          onStatus: function (phase) {
            if (phase !== 'write' || stale()) return;
            M.stopTurn = null; // the board is being changed: too late to stop
            M.syncStop();
          },
          rows: got[0].rows,
          lists: got[0].lists,
          attachments: got[1],
          files: sending.map(function (a) { return a.file; })
        });
      }).then(function (res) {
        if (stale()) return;
        var out = global.AssistantDock.outcome(res, false);
        reply(row, out.text);
        M.history.push({ role: 'user', content: label });
        M.history.push({ role: 'assistant', content: out.text });
        M.schedulePersistChatHistory();
      }).catch(function (err) {
        if (stale()) return;
        if (row.parentNode) row.remove();
        M.input.value = text;
        M.appendTurnError((err && (err.message || err.reason)) || 'Erreur de l’assistant.', userRow, label);
      }).then(function () {
        if (stale()) return;
        M.stopTurn = null;
        M.pending = false;
        M.updateComposerEnabled();
        M.scrollMessagesToBottom();
        M.notifyLayout();
        M.drainMessageQueue();
      });
      return true;
    }

    M.dockComposer = { submitFiles: submitFiles, turnOptions: turnOptions, allowedActions: allowedActions };
  }

  global.AssistantChatComposer = { mount: mount, allowedActions: allowedActions };
})(typeof window !== 'undefined' ? window : this);
