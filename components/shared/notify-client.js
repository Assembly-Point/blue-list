/*
 * Role: the one door every feature uses to tell the user something outside the page (STUB).
 * The real delivery (web push, email, Telegram, Signal...) will replace the body of `send`; callers keep the same call.
 *
 *   BlueNotify.send({ kind: 'timer', title, body, url, key, cardId }) -> Promise<{ delivered: string[] }>
 *     kind    what it is about ('timer' today); the real system routes on it
 *     key     stable id of the event (the timer id): the same key is never delivered twice
 *     url     where a tap should land (the card), may be ''
 *     cardId  the card concerned, may be ''
 *
 * The stub only shows the browser Notification when permission is granted, and logs the call through TpDebug.
 */
(function (global) {
  'use strict';

  var seen = {};

  function normalize(note) {
    note = note || {};
    return {
      kind: String(note.kind || 'info'),
      title: String(note.title || ''),
      body: String(note.body || ''),
      url: String(note.url || ''),
      key: String(note.key || ''),
      cardId: String(note.cardId || ''),
    };
  }

  function send(raw) {
    var note = normalize(raw);
    if (note.key && seen[note.kind + ':' + note.key]) return Promise.resolve({ delivered: [] });
    if (note.key) seen[note.kind + ':' + note.key] = true;
    if (global.TpDebug && typeof global.TpDebug.log === 'function') global.TpDebug.log('notify', 'send', { kind: note.kind, key: note.key, cardId: note.cardId });
    var delivered = [];
    try {
      if (global.Notification && global.Notification.permission === 'granted') {
        var n = new global.Notification(note.title, { body: note.body, tag: note.key || undefined });
        if (note.url && n) n.onclick = function () { try { global.focus(); } catch (e) { /* ignore */ } };
        delivered.push('browser');
      }
    } catch (err) { /* blocked */ }
    return Promise.resolve({ delivered: delivered });
  }

  global.BlueNotify = { send: send, normalize: normalize };
})(typeof window !== 'undefined' ? window : this);
