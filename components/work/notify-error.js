/*
 * Role: turns a failed notification call into details a person can act on. The server answers a failed trial with
 * { error: 'test_failed', channel, detail: 'Gmail a répondu 403', why: '<what the service said>' }; this reads them
 * into the HTTP status, the service's own reason (Google and SendGrid answer with JSON) and one hint on what to do.
 *
 *   NotifyError.explain(data, lang) -> { status: number|0, reason: string, hint: string, text: string }
 *     data: the JSON the server sent (or {}); lang: 'fr' (default) | 'en'
 *     text: every detail on lines, ready to copy into a bug report
 *
 * Pure, no DOM. Exposes window.NotifyError.
 */
(function (global) {
  'use strict';

  var HINTS = {
    fr: {
      auth: 'L’accès a été refusé. Désactivez le canal puis réactivez-le pour l’autoriser de nouveau.',
      bad: 'Le service a refusé le message. Vérifiez l’adresse ou le compte du canal.',
      gone: 'Le destinataire est introuvable ou n’est plus enregistré. Désactivez le canal puis réactivez-le.',
      rate: 'Trop de demandes pour le moment. Réessayez dans quelques minutes.',
      server: 'Le service est indisponible pour le moment. Réessayez plus tard.',
      offline: 'Le serveur n’a pas répondu. Vérifiez votre connexion, puis réessayez.',
      other: 'Réessayez. Si cela continue, copiez les détails et écrivez-nous.',
    },
    en: {
      auth: 'Access was refused. Switch the channel off and on again to allow it once more.',
      bad: 'The service refused the message. Check the address or the account of the channel.',
      gone: 'The recipient was not found or is no longer registered. Switch the channel off and on again.',
      rate: 'Too many requests right now. Try again in a few minutes.',
      server: 'The service is not available right now. Try again later.',
      offline: 'The server did not answer. Check your connection, then try again.',
      other: 'Try again. If it keeps failing, copy the details and write to us.',
    },
  };

  /** The readable part of what a service answered: Google and SendGrid send JSON, Telegram too, the rest plain text. */
  function reasonOf(why) {
    var text = String(why == null ? '' : why).trim();
    if (!text) return '';
    try {
      var j = JSON.parse(text);
      var e = j && (j.error || j.errors || j.description || j.message);
      if (Array.isArray(e)) e = e[0];
      if (e && typeof e === 'object') e = e.message || e.error_description || e.reason || '';
      if (typeof e === 'string' && e) return e.slice(0, 200);
      if (j && typeof j.error_description === 'string') return j.error_description.slice(0, 200);
    } catch (err) { /* plain text */ }
    return text.replace(/\s+/g, ' ').slice(0, 200);
  }

  function hintKey(status, detail) {
    if (status === 401 || status === 403) return 'auth';
    if (status === 404 || status === 410) return 'gone';
    if (status === 429) return 'rate';
    if (status >= 500) return 'server';
    if (status >= 400) return 'bad';
    if (/fetch|network|failed to/i.test(detail || '')) return 'offline';
    return 'other';
  }

  function explain(data, lang) {
    var d = data && typeof data === 'object' ? data : {};
    var H = HINTS[lang === 'en' ? 'en' : 'fr'];
    var detail = String(d.detail || '');
    var m = detail.match(/\b([1-5]\d\d)\b/);
    var status = m ? Number(m[1]) : 0;
    var reason = reasonOf(d.why);
    var hint = H[hintKey(status, detail)];
    var lines = [];
    if (d.channel) lines.push(d.channel);
    if (detail) lines.push(detail);
    if (reason) lines.push(reason);
    return { status: status, reason: reason, hint: hint, text: lines.join('\n') };
  }

  var api = { explain: explain, reasonOf: reasonOf };
  global.NotifyError = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
