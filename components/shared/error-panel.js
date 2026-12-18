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
      '.tp-err-panel{box-sizing:border-box;width:min(640px,100%);max-height:90vh;overflow:auto;background:#fff;color:#1f2937;border-radius:14px;border-top:5px solid #dc2626;padding:22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.35)}' +
      '.tp-err-panel h2{margin:0 0 6px;font-size:18px;color:#b91c1c}' +
      '.tp-err-panel p{margin:0 0 12px;overflow-wrap:anywhere}' +
      '.tp-err-panel pre{margin:0 0 14px;max-height:220px;overflow:auto;padding:10px;border-radius:8px;background:#f3f4f6;font:12px/1.4 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}' +
      '.tp-err-row{display:flex;flex-wrap:wrap;gap:8px}' +
      '.tp-err-btn{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #d1d5db;background:#fff;color:#1f2937;cursor:pointer}' +
      '.tp-err-btn:hover{background:#f3f4f6}' +
      '.tp-err-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}.tp-err-btn.primary:hover{background:#1d4ed8}' +
      '.tp-err-inline-copy{margin:4px 0 0 40px;font-size:12px;padding:4px 10px;align-self:flex-start}' +
      '.tp-err-toast{position:fixed;right:16px;bottom:16px;z-index:2147483645;max-width:min(380px,calc(100vw - 32px));display:flex;gap:10px;align-items:center;background:#fef2f2;color:#7f1d1d;border:1px solid #fca5a5;border-radius:10px;padding:10px 12px;box-shadow:0 8px 24px rgba(0,0,0,.2);font:13px/1.4 system-ui,sans-serif}' +
      '.tp-err-toast span{overflow-wrap:anywhere;flex:1}' +
      '.tp-err-card{box-sizing:border-box;flex:1 1 0;min-width:0;max-width:660px;display:flex;flex-direction:column;gap:6px;padding:12px 14px;border-radius:12px;font-size:13px;line-height:1.45;color:var(--tp-text,#172b4d);background:color-mix(in srgb,var(--tp-danger-text,#ae2e24) 8%,var(--tp-surface,#fff));border:1px solid color-mix(in srgb,var(--tp-danger-text,#ae2e24) 30%,transparent)}' +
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
      '.tp-err-act:focus-visible{outline:2px solid var(--tp-primary,#0c66e4);outline-offset:2px}' +
      '@media (prefers-color-scheme:dark){.tp-err-panel{background:#1f2937;color:#f3f4f6}.tp-err-panel h2{color:#fca5a5}.tp-err-panel pre{background:#111827}.tp-err-btn{background:#374151;border-color:#4b5563;color:#f3f4f6}.tp-err-btn:hover{background:#4b5563}}';
    (doc.head || doc.documentElement).appendChild(s);
  }

  function mk(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  function button(label, primary, onClick) {
    var b = mk('button', 'tp-err-btn' + (primary ? ' primary' : ''), label);
    b.type = 'button';
    b.setAttribute('data-label', label);
    b.addEventListener('click', function () { onClick(b); });
    return b;
  }

  function showToast(err, details) {
    var t = mk('div', 'tp-err-toast');
    t.setAttribute('role', 'alert');
    t.appendChild(mk('span', '', 'Une erreur est survenue : ' + messageOf(err)));
    t.appendChild(button('Copier les détails', false, function (b) { copy(details, b); }));
    var x = button('×', false, function () { dismiss(err); t.remove(); });
    x.setAttribute('aria-label', 'Fermer');
    t.appendChild(x);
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
    var p = mk('div', 'tp-err-panel');
    p.appendChild(mk('h2', '', 'Une erreur grave est survenue'));
    p.appendChild(mk('p', '', messageOf(err)));
    p.appendChild(mk('pre', '', details));
    var row = mk('div', 'tp-err-row');
    row.appendChild(button('Copier les détails de l’erreur', true, function (b) { copy(details, b); }));
    row.appendChild(button('Recharger la page', false, function () { global.location.reload(); }));
    row.appendChild(button('Fermer', false, function () {
      dismiss(err); veil.remove(); fatalShown = false;
      if (global.TpNotices) global.TpNotices.remove('fatal');
    }));
    p.appendChild(row);
    veil.appendChild(p);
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

  /** A "copy details" button for any inline error (e.g. an assistant message), same copy logic as the panel. */
  function copyButton(err, ctx) {
    ensureStyle();
    var details = buildDetails(err, ctx);
    var b = button('Copier les détails', false, function (el) { copy(details, el); });
    b.classList.add('tp-err-inline-copy');
    return b;
  }

  var KINDS = [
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
    { kind: 'network', re: /impossible de joindre|failed to fetch|networkerror|load failed|\bcors\b|hors ligne|offline/i,
      title: 'Fournisseur injoignable',
      why: 'Je n’ai pas réussi à joindre le fournisseur d’IA.',
      fix: 'Vérifiez la connexion ou un bloqueur de publicité, puis réessayez.',
      action: 'retry', actionLabel: 'Réessayer' },
    { kind: 'busy', re: /rate.?limit|too many|overloaded|surcharg|\b(429|503|529)\b/i,
      title: 'Fournisseur surchargé',
      why: 'Le fournisseur d’IA reçoit trop de demandes en ce moment.',
      fix: 'Attendez quelques secondes, puis réessayez.',
      action: 'retry', actionLabel: 'Réessayer', raw: true }
  ];

  /** What went wrong and how to fix it, from an assistant error message. `raw` is the provider's
   *  own wording, kept only where it adds something to the explanation. */
  function explain(text) {
    var msg = String(text || '').trim();
    for (var i = 0; i < KINDS.length; i++) {
      var k = KINDS[i];
      if (k.re.test(msg)) {
        return { kind: k.kind, title: k.title, why: k.why, fix: k.fix, action: k.action, actionLabel: k.actionLabel, raw: k.raw ? msg : '' };
      }
    }
    return {
      kind: 'unknown', title: 'Je n’ai pas pu répondre',
      why: msg || 'Une erreur inconnue est survenue.',
      fix: 'Réessayez. Si l’erreur revient, copiez les détails pour les transmettre.',
      action: 'retry', actionLabel: 'Réessayer', raw: ''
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
   * One panel for an inline error: what went wrong, how to fix it with a single primary button,
   * then retry, copy details and ignore, all the same size.
   * opts: { err, ctx, onProvider, onRetry, onIgnore }; a missing handler hides its button.
   */
  function card(text, opts) {
    opts = opts || {};
    ensureStyle();
    var info = explain(text);
    var details = buildDetails(opts.err || { message: String(text || '') }, opts.ctx);
    var el = mk('div', 'tp-err-card');
    el.setAttribute('role', 'alert');
    el.setAttribute('data-kind', info.kind);
    var head = mk('div', 'tp-err-card-head');
    if (global.VvdIcons && global.VvdIcons.svg) head.innerHTML = global.VvdIcons.svg('alert-triangle', '', 18) || '';
    head.appendChild(mk('span', '', info.title));
    el.appendChild(head);
    el.appendChild(mk('p', 'tp-err-card-why', info.why));
    if (info.raw) el.appendChild(mk('p', 'tp-err-card-raw', info.raw));
    // Never tell someone to retry where there is no retry button.
    var canFix = info.action !== 'retry' || !!opts.onRetry;
    el.appendChild(mk('p', 'tp-err-card-fix', canFix ? info.fix : 'Si l’erreur revient, copiez les détails pour les transmettre.'));
    var row = mk('div', 'tp-err-card-acts');
    var fixIsRetry = info.action === 'retry';
    if (info.action === 'provider' && opts.onProvider) row.appendChild(act('pencil', info.actionLabel, true, opts.onProvider));
    if (opts.onRetry) row.appendChild(act('refresh', 'Réessayer', fixIsRetry, opts.onRetry));
    row.appendChild(act('copy', 'Copier les détails', false, function (span) { copy(details, span); }));
    if (opts.onIgnore) row.appendChild(act('x', 'Ignorer', false, opts.onIgnore));
    el.appendChild(row);
    return el;
  }

  global.TpErrors = { explain: explain, card: card, report: report, fatal: fatal, buildDetails: buildDetails, messageOf: messageOf, copyButton: copyButton, isCriticalScript: isCriticalScript, isDismissed: isDismissed };
})(typeof window !== 'undefined' ? window : this);
