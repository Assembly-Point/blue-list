/**
 * Global error surface (window.TpErrors), loaded by debug-log.js on every page.
 * Any uncaught error or rejected promise is logged to the console and shown as a
 * toast; a fatal one (page failed to start, a script failed to load, or
 * TpErrors.fatal(err)) fills the screen with a panel and a "Copier les détails" button.
 */
(function (global) {
  'use strict';

  var doc = global.document;
  var seen = {};
  var fatalShown = false;
  var loaded = false;

  var DISMISSED = 'tp-err-dismissed';

  /** Errors the user closed stay silent (screen only, the console still logs them). */
  function dismissedList() {
    try { return JSON.parse(global.localStorage.getItem(DISMISSED)) || []; } catch (e) { return []; }
  }

  function isDismissed(err) { return dismissedList().indexOf(messageOf(err)) !== -1; }

  function dismiss(err) {
    if (isDismissed(err)) return;
    try { global.localStorage.setItem(DISMISSED, JSON.stringify(dismissedList().concat(messageOf(err)).slice(-50))); }
    catch (e) { /* storage blocked: it just shows again next time */ }
  }

  function messageOf(err) {
    if (!err) return 'Erreur inconnue';
    if (typeof err === 'string') return err;
    return (err.name && err.name !== 'Error' ? err.name + ': ' : '') + (err.message || String(err));
  }

  /** Plain text meant to be pasted to an AI: what, where, when, and the last console lines. */
  function buildDetails(err, ctx) {
    ctx = ctx || {};
    var loc = global.location ? global.location.href : '';
    var lines = [
      'Blue List error report',
      'Message: ' + messageOf(err),
      'Source: ' + (ctx.source || 'runtime'),
      'Page: ' + loc,
      'Time: ' + new Date().toISOString(),
      'Browser: ' + (global.navigator ? global.navigator.userAgent : '')
    ];
    if (ctx.where) lines.push('Where: ' + ctx.where);
    if (err && err.reply) lines.push('', 'AI reply:', String(err.reply));
    var stack = err && err.stack ? String(err.stack) : '';
    if (stack) lines.push('', 'Stack:', stack);
    try {
      var recent = global.TpDebug && global.TpDebug.consoleLines ? global.TpDebug.consoleLines().slice(-15) : [];
      if (recent.length) {
        lines.push('', 'Recent console:');
        recent.forEach(function (r) { lines.push('[' + r.l + '] ' + r.p + ': ' + String(r.m).split('\n')[0]); });
      }
    } catch (e) { /* diagnostics only */ }
    return lines.join('\n');
  }

  /** Only our own scripts and Trello's library break the page. Injected third-party ones
   *  (Cloudflare analytics) are often blocked by ad blockers and must stay silent. */
  function isCriticalScript(src) {
    var base = global.location && global.location.href;
    if (!base) return true;
    try {
      var url = new URL(src, base);
      return url.origin === new URL(base).origin || url.hostname === 'p.trellocdn.com';
    } catch (e) { return true; }
  }

  function copy(text, btn) {
    function done(ok) {
      if (!btn) return;
      btn.textContent = ok ? 'Copié ✓' : 'Copie impossible, sélectionnez le texte';
      setTimeout(function () { btn.textContent = btn.getAttribute('data-label'); }, 2500);
    }
    function fallback() {
      try {
        var ta = doc.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        doc.body.appendChild(ta); ta.select();
        var ok = doc.execCommand('copy');
        doc.body.removeChild(ta); done(ok);
      } catch (e) { done(false); }
    }
    if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
      global.navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
    } else fallback();
  }

  function ensureStyle() {
    if (doc.getElementById('tp-err-style')) return;
    var s = doc.createElement('style');
    s.id = 'tp-err-style';
    s.textContent =
      '.tp-err-icon{position:fixed;right:16px;top:12px;z-index:2147483646;width:36px;height:36px;border-radius:50%;border:0;background:#dc2626;color:#fff;font:700 18px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.3)}' +
      '.tp-err-icon:hover{background:#b91c1c}' +
      '.tp-err-veil{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,.55);font:14px/1.45 system-ui,sans-serif}' +
      '.tp-err-inline-copy{margin:4px 0 0 40px;align-self:flex-start}' +
      '.tp-err-toast{position:fixed;right:16px;bottom:16px;z-index:2147483645;width:min(420px,calc(100vw - 32px));box-shadow:0 8px 24px rgba(0,0,0,.25)}' +
      '.tp-err-veil .tp-err-card{flex:none;width:min(560px,100%);max-height:90vh;overflow:auto;padding:18px 20px;box-shadow:0 20px 60px rgba(0,0,0,.35)}' +
      '.tp-err-card{box-sizing:border-box;flex:1 1 0;min-width:0;max-width:660px;display:flex;flex-direction:column;gap:6px;padding:12px 14px;border-radius:12px;font-size:13px;line-height:1.45;color:var(--tp-text,#172b4d);background:color-mix(in srgb,var(--tp-danger-text,#ae2e24) 8%,var(--tp-surface,#fff));border:1px solid color-mix(in srgb,var(--tp-danger-text,#ae2e24) 30%,transparent)}' +
      '.tp-err-card--block{flex:none;margin:24px auto;text-align:left}' +
      '.tp-err-card-head{display:flex;align-items:center;gap:8px;font-weight:600;font-size:14px;color:var(--tp-danger-text,#ae2e24)}' +
      '.tp-err-card-head svg{flex:none}' +
      '.tp-err-card p{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}' +
      '.tp-err-card-raw{font-size:12px;opacity:.6}' +
      '.tp-err-card-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}' +
      '.tp-err-act{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;margin:0;border-radius:8px;border:1px solid color-mix(in srgb,var(--tp-text,#172b4d) 20%,transparent);background:transparent;color:var(--tp-text,#172b4d);font:inherit;font-size:13px;font-weight:500;line-height:1;white-space:nowrap;cursor:pointer}' +
      '.tp-err-act svg{flex:none}' +
      '.tp-err-act:hover{background:color-mix(in srgb,var(--tp-text,#172b4d) 10%,transparent)}' +
      '.tp-err-act.primary{background:var(--tp-primary,#0c66e4);border-color:var(--tp-primary,#0c66e4);color:#fff}' +
      '.tp-err-act.primary:hover{background:color-mix(in srgb,var(--tp-primary,#0c66e4) 86%,#000)}' +
      '.tp-err-act:focus-visible{outline:2px solid var(--tp-primary,#0c66e4);outline-offset:2px}';
    (doc.head || doc.documentElement).appendChild(s);
  }

  function mk(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  var RELOAD = { label: 'Recharger la page', icon: 'refresh', run: function () { global.location.reload(); } };

  function showToast(err, details) {
    var t = card(messageOf(err), {
      details: details,
      fixText: 'Rechargez la page si quelque chose ne répond plus.',
      fix: RELOAD,
      onIgnore: function () { dismiss(err); t.remove(); }
    });
    t.classList.add('tp-err-toast');
    doc.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.remove(); }, 12000);
  }

  /** A fatal error goes to the notification bell, or shows an icon top right where there is none;
   *  the panel opens on click. */
  function showFatal(err, details) {
    if (fatalShown) return;
    fatalShown = true;
    var icon = mk('button', 'tp-err-icon', '!');
    icon.type = 'button';
    icon.title = 'Une erreur grave est survenue';
    icon.setAttribute('aria-label', icon.title);
    icon.addEventListener('click', function () { icon.remove(); openPanel(err, details); });
    var notices = global.TpNotices;
    if (!notices || !notices.hasBell()) doc.body.appendChild(icon);
    if (!notices) return;
    notices.add({
      id: 'fatal', kind: 'error', icon: 'alert-triangle',
      title: 'Une erreur grave est survenue', text: messageOf(err),
      action: 'Voir les détails', run: function () { icon.remove(); openPanel(err, details); },
      dismiss: function () { dismiss(err); icon.remove(); fatalShown = false; },
      fallback: icon
    });
  }

  function openPanel(err, details) {
    var veil = mk('div', 'tp-err-veil');
    veil.setAttribute('role', 'alertdialog');
    veil.setAttribute('aria-modal', 'true');
    veil.appendChild(card(messageOf(err), {
      details: details,
      title: 'Une erreur grave est survenue',
      fixText: 'Rechargez la page. Si l’erreur revient, copiez les détails pour les transmettre.',
      fix: RELOAD,
      onIgnore: function () {
        dismiss(err); veil.remove(); fatalShown = false;
        if (global.TpNotices) global.TpNotices.remove('fatal');
      }
    }));
    doc.body.appendChild(veil);
  }

  /** Report an error: console always, toast or fatal panel when a page exists. */
  function report(err, ctx) {
    // Browser notice, not a failure: an observer callback changed sizes and the rest is delivered next frame.
    if (/^ResizeObserver loop/.test(messageOf(err))) return '';
    ctx = ctx || {};
    var details = buildDetails(err, ctx);
    var key = messageOf(err) + '|' + (ctx.fatal ? 'f' : 'n');
    var now = Date.now();
    if (seen[key] && now - seen[key] < 5000) return details; // same error in a loop: show once
    seen[key] = now;
    try { console.error('[Blue List] ' + (ctx.fatal ? 'FATAL ' : '') + details); } catch (e) { /* ignore */ }
    if (!doc || !doc.body || isDismissed(err)) return details;
    try {
      ensureStyle();
      if (ctx.fatal) showFatal(err, details); else showToast(err, details);
    } catch (e) { /* the error surface must never throw */ }
    return details;
  }

  function fatal(err, ctx) {
    ctx = ctx || {};
    ctx.fatal = true;
    return report(err, ctx);
  }

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('load', function () { loaded = true; });
    global.addEventListener('error', function (e) {
      var t = e.target;
      if (t && t !== global && t.tagName) { // a script or stylesheet failed to load
        if (t.tagName !== 'SCRIPT') return;
        if (isCriticalScript(t.src || '')) fatal(new Error('Fichier introuvable : ' + (t.src || '')), { source: 'resource' });
        // Content blockers stop the analytics beacon on every page: nothing is broken, so say nothing.
        else if ((t.src || '').indexOf('cloudflareinsights.com') === -1) console.warn('[Blue List] script externe non chargé : ' + t.src);
        return;
      }
      var err = e.error || e.message;
      report(err, { source: 'uncaught', fatal: !loaded, where: e.filename ? e.filename + ':' + e.lineno + ':' + e.colno : '' });
    }, true);
    global.addEventListener('unhandledrejection', function (e) {
      report(e.reason, { source: 'promise', fatal: false });
    });
  }

  /** A "copy details" button for a one-line error, same size and copy logic as the panel's. */
  function copyButton(err, ctx) {
    ensureStyle();
    var details = buildDetails(err, ctx);
    var b = act('copy', 'Copier les détails', false, function (span) { copy(details, span); });
    b.classList.add('tp-err-inline-copy');
    return b;
  }

  var RETRY = { action: 'retry', actionLabel: 'Réessayer' };
  /** Causes any part of the app can hit. */
  var KINDS = [
    { kind: 'network', re: /impossible de joindre|failed to fetch|networkerror|load failed|\bcors\b|hors ligne|offline|timed? ?out|d[ée]lai d[ée]pass[ée]/i,
      title: 'Connexion impossible',
      why: 'Je n’ai pas réussi à joindre le serveur.',
      fix: 'Vérifiez la connexion ou un bloqueur de publicité, puis réessayez.' },
    { kind: 'busy', re: /rate.?limit|too many|overloaded|surcharg|\b(429|502|503|504|529)\b/i,
      title: 'Service surchargé',
      why: 'Le service reçoit trop de demandes en ce moment.',
      fix: 'Attendez quelques secondes, puis réessayez.', raw: true }
  ];
  /** Causes of an assistant answer that failed: they come first when scope is "assistant". */
  var AI_KINDS = [
    { kind: 'credits', re: /cr[ée]dit|quota|insufficient|payment required|\b402\b/i,
      title: 'Crédits épuisés',
      why: 'Le fournisseur d’IA n’a plus de crédits pour répondre.',
      fix: 'Ajoutez des crédits chez le fournisseur, ou passez à un autre.',
      action: 'provider', actionLabel: 'Changer de fournisseur' },
    { kind: 'auth', re: /api.?key|unauthorized|user not found|invalid.{0,12}(key|token)|\b40[13]\b/i,
      title: 'Clé refusée',
      why: 'Le fournisseur d’IA a refusé la clé enregistrée.',
      fix: 'Vérifiez la clé, ou connectez un autre fournisseur.',
      action: 'provider', actionLabel: 'Vérifier le fournisseur', raw: true },
    { kind: 'network', re: KINDS[0].re,
      title: 'Fournisseur injoignable',
      why: 'Je n’ai pas réussi à joindre le fournisseur d’IA.',
      fix: KINDS[0].fix },
    { kind: 'busy', re: KINDS[1].re,
      title: 'Fournisseur surchargé',
      why: 'Le fournisseur d’IA reçoit trop de demandes en ce moment.',
      fix: KINDS[1].fix, raw: true }
  ];

  var SERVER = { kind: 'server', re: /\b500\b|internal server|bad gateway|gateway time|<html|<!doctype/i,
    title: 'Fournisseur indisponible',
    why: 'Le fournisseur d’IA a un problème de son côté.',
    fix: 'Réessayez dans un moment. Si ça persiste, changez de fournisseur.' };
  AI_KINDS.splice(AI_KINDS.length - 1, 0, SERVER);

  /** HTML or JSON from a service is never shown: the page says what happened, the raw text stays in "Copier les détails". */
  function isBlob(msg) {
    return /^\s*[<{\[]/.test(msg) || /<\/?[a-z][^>]*>/i.test(msg);
  }
  function plain(msg) {
    var t = String(msg || '').replace(/\s+/g, ' ').trim();
    return t.length > 200 ? t.slice(0, 197) + '...' : t;
  }

  /** What went wrong and how to fix it, from an error message. scope "assistant" reads it as a failed
   *  AI answer. `raw` is the service's own wording, kept only where it adds to the explanation. */
  function explain(text, scope) {
    var msg = String(text || '').trim();
    var assistant = scope === 'assistant';
    var list = assistant ? AI_KINDS : KINDS;
    for (var i = 0; i < list.length; i++) {
      var k = list[i];
      if (k.re.test(msg)) {
        return { kind: k.kind, title: k.title, why: k.why, fix: k.fix, action: k.action || RETRY.action, actionLabel: k.actionLabel || RETRY.actionLabel, raw: k.raw && !isBlob(msg) ? plain(msg) : '' };
      }
    }
    return {
      kind: 'unknown', title: assistant ? 'Je n’ai pas pu répondre' : 'Une erreur est survenue',
      why: !msg ? 'Une erreur inconnue est survenue.' : isBlob(msg) ? 'Le service a répondu dans un format que je ne peux pas lire.' : plain(msg),
      fix: 'Réessayez. Si l’erreur revient, copiez les détails pour les transmettre.',
      action: RETRY.action, actionLabel: RETRY.actionLabel, raw: ''
    };
  }

  function act(icon, label, primary, onClick) {
    var b = mk('button', 'tp-err-act' + (primary ? ' primary' : ''));
    b.type = 'button';
    if (global.VvdIcons && global.VvdIcons.svg) b.innerHTML = global.VvdIcons.svg(icon, '', 16) || '';
    var span = mk('span', '', label);
    span.setAttribute('data-label', label);
    b.appendChild(span);
    b.addEventListener('click', function () { onClick(span); });
    return b;
  }

  /**
   * One panel for any error: what went wrong, how to fix it with a single primary button,
   * then retry, copy details and ignore, all the same size. A missing handler hides its button.
   * opts: scope ("assistant"), title / why / fixText (override the wording), fix ({ label, icon, run }:
   * the caller's own remedy, e.g. reconnect), err, ctx, details, onProvider, onRetry, onIgnore.
   */
  function card(text, opts) {
    opts = opts || {};
    ensureStyle();
    var info = explain(text, opts.scope);
    var details = opts.details || buildDetails(opts.err || { message: String(text || '') }, opts.ctx);
    var el = mk('div', 'tp-err-card');
    el.setAttribute('role', 'alert');
    el.setAttribute('data-kind', info.kind);
    var head = mk('div', 'tp-err-card-head');
    if (global.VvdIcons && global.VvdIcons.svg) head.innerHTML = global.VvdIcons.svg('alert-triangle', '', 18) || '';
    head.appendChild(mk('span', '', opts.title || info.title));
    el.appendChild(head);
    el.appendChild(mk('p', 'tp-err-card-why', opts.why || info.why));
    if (info.raw && !opts.why) el.appendChild(mk('p', 'tp-err-card-raw', info.raw));
    var own = opts.fix && opts.fix.run ? opts.fix : null;
    var provider = !own && info.action === 'provider' && opts.onProvider;
    // Never tell someone to retry where there is no retry button.
    var fixText = opts.fixText || (provider || opts.onRetry ? info.fix : 'Si l’erreur revient, copiez les détails pour les transmettre.');
    el.appendChild(mk('p', 'tp-err-card-fix', fixText));
    var row = mk('div', 'tp-err-card-acts');
    // Handlers are called bare: a caller's reload must not receive the button as its options.
    if (own) row.appendChild(act(own.icon || 'pencil', own.label, true, function () { own.run(); }));
    if (provider) row.appendChild(act('pencil', info.actionLabel, true, function () { opts.onProvider(); }));
    if (opts.onRetry) row.appendChild(act('refresh', 'Réessayer', !own && !provider, function () { opts.onRetry(); }));
    row.appendChild(act('copy', 'Copier les détails', false, function (span) { copy(details, span); }));
    if (opts.onIgnore) row.appendChild(act('x', 'Ignorer', false, function () { opts.onIgnore(); }));
    el.appendChild(row);
    return el;
  }

  /** The panel for content that failed to load: `title` says what, the error says why, `onRetry` loads again. */
  function block(title, err, onRetry) {
    var el = card(messageOf(err), { title: title, err: err, ctx: { source: 'load' }, onRetry: onRetry || null });
    el.classList.add('tp-err-card--block');
    return el;
  }

  /** The panel as a toast, for an action that failed (save, move, create). opts as card(), plus `title`. */
  function notify(text, opts) {
    if (!doc || !doc.body) return null;
    opts = opts || {};
    var old = doc.querySelector('.tp-err-toast');
    if (old) old.remove(); // one at a time: the newest failure is the one to read
    var t = card(text, {
      title: opts.title, why: opts.why, fixText: opts.fixText, fix: opts.fix, scope: opts.scope,
      err: opts.err, ctx: opts.ctx || { source: 'action' },
      onRetry: opts.onRetry ? function () { t.remove(); opts.onRetry(); } : null,
      onIgnore: function () { t.remove(); }
    });
    t.classList.add('tp-err-toast');
    doc.body.appendChild(t);
    // With a retry it waits for an answer; a plain report leaves by itself.
    if (!opts.onRetry) setTimeout(function () { if (t.parentNode) t.remove(); }, 12000);
    return t;
  }

  global.TpErrors = { explain: explain, card: card, block: block, notify: notify, report: report, fatal: fatal, buildDetails: buildDetails, messageOf: messageOf, copyButton: copyButton, isCriticalScript: isCriticalScript, isDismissed: isDismissed };
})(typeof window !== 'undefined' ? window : this);
