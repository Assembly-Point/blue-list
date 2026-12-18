/*
 * Role: the one door every feature uses to tell the user something outside the page.
 *
 *   BlueNotify.send({ kind, title, body, url, key, cardId }) -> Promise<{ delivered: string[] }>
 *   BlueNotify.schedule(note, at)  -> Promise<boolean>   announce at a time (ms), even with every tab closed
 *   BlueNotify.cancel(key)         -> Promise<boolean>   take a planned note back
 *   BlueNotify.remote              true when the server delivers (the open app)
 *
 *     kind    'timer', 'due', 'automation' or 'digest': Settings > Notifications routes on it
 *     key     stable id of the event: the same key is never delivered twice, and names a planned note
 *     url     where a tap should land; the server only keeps addresses under /app/
 *     cardId  the card concerned, may be ''
 *
 * In the open app (bluelist.io/app) the note goes to /app/api/notifications (workers/.../work/notify), which sends it
 * on the person's channels: push, email, Gmail, Telegram, Signal, and the bell. Inside Trello there is no such
 * server: the note is a browser Notification when permission is granted, and nothing can be planned.
 */
(function (global) {
  'use strict';

  var API = '/app/api/notifications';
  var REMOTE = !!(global.__WORK__ && global.__WORK__.app === 'app' && typeof global.fetch === 'function');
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

  function post(path, body) {
    return global.fetch(API + path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (res) { if (!res.ok) throw new Error('http-' + res.status); return res.json(); });
  }

  function log(what, note) {
    if (global.TpDebug && typeof global.TpDebug.log === 'function') global.TpDebug.log('notify', what, { kind: note.kind, key: note.key, cardId: note.cardId });
  }

  /** What the page can do alone. */
  function local(note) {
    try {
      if (global.Notification && global.Notification.permission === 'granted') {
        var n = new global.Notification(note.title, { body: note.body, tag: note.key || undefined });
        if (note.url && n) n.onclick = function () { try { global.focus(); } catch (e) { /* ignore */ } };
        return ['browser'];
      }
    } catch (err) { /* blocked */ }
    return [];
  }

  function send(raw) {
    var note = normalize(raw);
    if (note.key && seen[note.kind + ':' + note.key]) return Promise.resolve({ delivered: [] });
    if (note.key) seen[note.kind + ':' + note.key] = true;
    log('send', note);
    if (!REMOTE) return Promise.resolve({ delivered: local(note) });
    // The server could not be reached: the page still says it.
    return post('/send', { note: note }).then(function () { return { delivered: ['server'] }; }, function () { return { delivered: local(note) }; });
  }

  function schedule(raw, at) {
    var note = normalize(raw);
    if (!REMOTE || !note.key) return Promise.resolve(false);
    log('schedule', note);
    return post('/schedule', { note: note, at: Number(at) }).then(function () { return true; }, function () { return false; });
  }

  function cancel(key) {
    if (!REMOTE || !key) return Promise.resolve(false);
    return post('/cancel', { key: String(key) }).then(function () { return true; }, function () { return false; });
  }

  global.BlueNotify = { send: send, schedule: schedule, cancel: cancel, normalize: normalize, remote: REMOTE };
})(typeof window !== 'undefined' ? window : this);
