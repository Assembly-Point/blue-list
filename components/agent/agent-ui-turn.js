/**
 * agent-ui: composer and turn comforts (recall and edit with the arrows, kept draft, stop, retry).
 * Defines only; agent-ui-lane.js wires the events. Must load before agent-ui-lane.js.
 */
(function (global) {
  'use strict';

  var S = (global.AgentUiParts = global.AgentUiParts || {});
  var P = (global.AgentUiPartsMountMount = global.AgentUiPartsMountMount || { list: [] });
  var SLOW_MS = 25000;

  function button(icon, label, onClick) {
    var b = S.el('button', 'agent-turn-btn', { type: 'button' });
    var i = S.el('i', 'ti ' + icon);
    i.setAttribute('aria-hidden', 'true');
    b.appendChild(i);
    b.appendChild(S.el('span', null, { text: label }));
    b.addEventListener('click', onClick);
    return b;
  }

  P.list.push({
    define: function (M) {
      function draftKey() {
        return 'bluelist.agentDraft.' + (M.assistantScope || 'card') + '.' + global.location.pathname;
      }
      M.saveDraft = function saveDraft() {
        try {
          if (M.input.value && !M.editing) global.sessionStorage.setItem(draftKey(), M.input.value);
          else global.sessionStorage.removeItem(draftKey());
        } catch (e) { /* storage blocked */ }
      };
      M.restoreDraft = function restoreDraft() {
        try {
          if (!M.input.value) M.input.value = global.sessionStorage.getItem(draftKey()) || '';
        } catch (e) { /* storage blocked */ }
      };

      M.dequeueRow = function dequeueRow(row) {
        M.messageQueue = M.messageQueue.filter(function (q) { return q.row !== row; });
        if (row.parentNode) row.parentNode.removeChild(row);
        M.notifyLayout();
      };

      function userRows() {
        return Array.prototype.slice.call(M.messagesEl.querySelectorAll('.agent-msg--user'));
      }
      function setInput(text) {
        M.input.value = text;
        M.input.setSelectionRange(text.length, text.length);
        if (M.tabComplete) M.tabComplete.refresh();
        M.notifyLayout();
      }
      M.stopEditing = function stopEditing() {
        if (!M.editing) return;
        M.editing.row.classList.remove('is-editing');
        M.editing = null;
        if (M.editNote) M.editNote.hidden = true;
      };
      function cancelEditing() {
        M.stopEditing();
        setInput('');
      }
      function edit(row) {
        M.stopEditing();
        var bubble = row.querySelector('.agent-msg-bubble');
        M.editing = { row: row, text: bubble ? String(bubble.textContent || '') : '' };
        row.classList.add('is-editing');
        row.scrollIntoView({ block: 'nearest' });
        if (!M.editNote) {
          M.editNote = S.el('div', 'agent-edit-note');
          M.editNote.appendChild(S.el('span', null, { text: 'Modification d’un message' }));
          M.editNote.appendChild(button('ti-x', 'Annuler', cancelEditing));
          M.composer.insertBefore(M.editNote, M.composer.firstChild);
        }
        M.editNote.hidden = false;
        setInput(M.editing.text);
      }
      /** ArrowUp/Down walk the sent messages, Escape cancels the edit or stops the running answer. */
      M.onRecallKey = function onRecallKey(e) {
        if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false;
        if (M.editing && !M.editing.row.isConnected) M.stopEditing();
        var value = M.input.value;
        if (e.key === 'Escape') {
          if (M.editing) cancelEditing();
          else if (M.pending && M.stopTurn && !value) M.stopTurn();
          else return false;
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          // Only from an empty box or an untouched recalled message, so the arrows still move the caret.
          if (value && !(M.editing && value === M.editing.text)) return false;
          var rows = userRows();
          var at = M.editing ? rows.indexOf(M.editing.row) : rows.length;
          var next = at + (e.key === 'ArrowUp' ? -1 : 1);
          if (next >= 0 && next < rows.length) edit(rows[next]);
          else if (M.editing && next >= rows.length) cancelEditing();
          else return false;
        } else {
          return false;
        }
        e.preventDefault();
        e.stopPropagation();
        return true;
      };
      /** Sends the edited text in place of the old message; everything after it is replaced. */
      M.submitEdit = function submitEdit(msg) {
        var row = M.editing.row;
        M.stopEditing();
        if (!row.isConnected) return false;
        if (row.classList.contains('is-queued')) {
          M.messageQueue.forEach(function (q) { if (q.row === row) q.text = msg; });
          M.setQueuedRowText(row, msg);
          setInput('');
          return true;
        }
        M.resumeFromUserMessage(row);
        setInput('');
        M.sendUserMessage(msg, { fromComposer: true });
        return true;
      };

      /** Sends `text` again, reusing its bubble when it is still the last thing in the conversation. */
      function retry(userRow, text) {
        var last = M.history[M.history.length - 1];
        var reuse = !M.pending && userRow && userRow.isConnected &&
          last && last.role === 'user' && last.content === text;
        if (reuse) M.history.pop();
        M.sendUserMessage(text, reuse ? { queuedRow: userRow } : {});
      }
      function addActions(row, userRow, text) {
        if (!text) return;
        var bar = S.el('div', 'agent-turn-actions');
        bar.appendChild(button('ti-refresh', 'Réessayer', function () {
          if (row.parentNode) row.parentNode.removeChild(row);
          retry(userRow, text);
        }));
        row.appendChild(bar);
      }
      M.appendTurnError = function appendTurnError(errText, userRow, text) {
        M.appendChatError(errText, text ? function () { retry(userRow, text); } : null);
        if (M.voiceTalk) M.voiceTalk.answered(''); // a voice conversation listens again
        M.scrollMessagesToBottom();
        M.notifyLayout();
      };

      /** Stop button and slow-answer note on the waiting row. */
      M.decorateWait = function decorateWait(row, userRow, text) {
        var bar = S.el('div', 'agent-turn-actions');
        var note = S.el('span', 'agent-turn-slow', {
          text: 'C’est plus long que d’habitude, je travaille encore.'
        });
        note.hidden = true;
        var timer = setTimeout(function () { note.hidden = false; }, SLOW_MS);
        M.stopTurn = function stopTurn() {
          clearTimeout(timer);
          M.stopTurn = null;
          if (!row.isConnected || !M.pending) return;
          M.chatTurnGen += 1; // the late answer is ignored
          M.stopThinkingMotions();
          M.endTurnStatus(row);
          row.parentNode.removeChild(row);
          var stopped = M.appendMessage('assistant', 'Arrêté.', { noFeedback: true, silent: true });
          addActions(stopped, userRow, text);
          M.releasePendingAndDrain();
        };
        bar.appendChild(button('ti-x', 'Arrêter', function () {
          if (M.stopTurn) M.stopTurn();
        }));
        bar.appendChild(note);
        (row.querySelector('.agent-turn-status') || row).appendChild(bar);
        row._turnBar = bar;
        row._turnBarTimer = timer;
        if (M.syncStop) M.syncStop();
      };
    },
    run: function () {}
  });
})(typeof window !== 'undefined' ? window : this);
