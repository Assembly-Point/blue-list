/*
 * Role: Maj+F asks Claude to fix something on screen. The user presses Maj+F, clicks the part of the page that is
 * wrong (or selects some text first), writes the request, and copies a report with the page, the element and the
 * text to paste into Claude Code. Nothing leaves the browser: no key, no network call. The Send step needs a
 * decision (see handoffs/OPEN.md), so only the copy path ships.
 *
 *   UiFixPrompt.shortcutFor(event) -> bool     Maj+F alone
 *   UiFixPrompt.buildReport(ctx) -> string     plain text for Claude Code
 *   UiFixPrompt.clip(text, max) -> string      one line, capped
 */
(function (global) {
  'use strict';

  /** Collapse whitespace and cap a text; longer text ends with an ellipsis. */
  function clip(text, max) {
    var t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    return t.length > max ? t.slice(0, Math.max(0, max - 1)) + '…' : t;
  }

  /** True only for Maj+F with no other modifier (Ctrl+Maj+F and Alt+Maj+F stay with the browser). */
  function shortcutFor(e) {
    return !!(e && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && String(e.key || '').toLowerCase() === 'f');
  }

  /**
   * The text the user copies. ctx: { request, url, viewport, title, element: { tag, selector, label, text, html },
   * selection }. Empty fields are left out, so the report only says what was captured.
   */
  function buildReport(ctx) {
    var c = ctx || {};
    var el = c.element || null;
    var out = ['Correction demandée dans Blue List (Maj+F)', ''];
    out.push('Demande : ' + (clip(c.request, 2000) || '(aucune précision)'));
    if (c.url) out.push('Page : ' + c.url);
    if (c.title) out.push('Titre de la page : ' + clip(c.title, 120));
    if (c.viewport) out.push('Écran : ' + c.viewport);
    if (el) {
      out.push('Élément : <' + (el.tag || '?') + '>' + (el.label ? ' « ' + clip(el.label, 120) + ' »' : ''));
      if (el.selector) out.push('Sélecteur : ' + el.selector);
      if (el.text) out.push('Texte visible : « ' + clip(el.text, 300) + ' »');
    }
    if (c.selection) out.push('Texte sélectionné : « ' + clip(c.selection, 500) + ' »');
    if (el && el.html) out.push('', 'HTML (début) :', '```html', String(el.html).slice(0, 600), '```');
    return out.join('\n');
  }

  var api = { clip: clip, shortcutFor: shortcutFor, buildReport: buildReport };
  var doc = global.document;
  if (!doc) { global.UiFixPrompt = api; return; } // node tests load the pure part only

  var ROOT_ID = 'uifixRoot';
  var OUTLINE_ID = 'uifixOutline';
  var PICK_CLASS = 'uifix-picking';
  var INPUT_TAGS = /^(input|textarea|select)$/i;
  var state = { picking: false, selection: '', hover: null, request: '' };

  function typing() {
    var a = doc.activeElement;
    return !!(a && (INPUT_TAGS.test(a.tagName) || a.isContentEditable));
  }

  function inOwnUi(node) {
    return !!(node && node.closest && node.closest('#' + ROOT_ID + ', #' + OUTLINE_ID));
  }

  /** A short CSS path such as "main > section.card > button", stopping at the first id. */
  function selectorOf(el) {
    var parts = [];
    for (var n = el; n && n.nodeType === 1 && n !== doc.body && parts.length < 6; n = n.parentElement) {
      var part = n.tagName.toLowerCase();
      if (n.id) { parts.unshift(part + '#' + n.id); break; }
      var classes = Array.prototype.filter.call(n.classList || [], function (c) { return c && c.indexOf('uifix') < 0; }).slice(0, 2);
      if (classes.length) part += '.' + classes.join('.');
      parts.unshift(part);
    }
    return parts.join(' > ');
  }

  /** What the element is: its label, its visible text, and an HTML start. Typed values are never read. */
  function describe(el) {
    var tag = el.tagName.toLowerCase();
    var typed = INPUT_TAGS.test(tag);
    return {
      tag: tag,
      selector: selectorOf(el),
      label: el.getAttribute('aria-label') || el.getAttribute('title') || (typed ? el.getAttribute('placeholder') || el.name || '' : ''),
      text: typed ? '' : clip(el.innerText || el.textContent || '', 300),
      html: el.outerHTML ? el.outerHTML.slice(0, 600) : '',
    };
  }

  function pageContext() {
    return {
      url: global.location ? global.location.pathname + global.location.search + global.location.hash : '',
      title: doc.title || '',
      viewport: (global.innerWidth || 0) + ' × ' + (global.innerHeight || 0),
    };
  }

  // ---- pick mode -------------------------------------------------------------------------------------

  function outline() {
    var o = doc.getElementById(OUTLINE_ID);
    if (!o) {
      o = doc.createElement('div');
      o.id = OUTLINE_ID;
      o.setAttribute('aria-hidden', 'true');
      doc.body.appendChild(o);
    }
    return o;
  }

  function moveOutline(el) {
    var o = outline();
    if (!el) { o.hidden = true; return; }
    var r = el.getBoundingClientRect();
    o.hidden = false;
    o.style.left = r.left + 'px';
    o.style.top = r.top + 'px';
    o.style.width = r.width + 'px';
    o.style.height = r.height + 'px';
  }

  function onMove(e) {
    if (inOwnUi(e.target)) return moveOutline(null);
    state.hover = e.target;
    moveOutline(e.target);
  }

  /** Capture phase: a click on the page picks the element and must not also press it. */
  function onPick(e) {
    if (!state.picking || inOwnUi(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.type !== 'click') return;
    var el = e.target;
    stopPick();
    var text = state.request;
    state.request = '';
    openPrompt(el, text);
  }

  function onPickKey(e) {
    if (e.key === 'Escape' && state.picking) { e.preventDefault(); stopPick(); }
  }

  function startPick() {
    if (state.picking) return;
    state.picking = true;
    state.selection = clip(global.getSelection ? global.getSelection().toString() : '', 500);
    doc.documentElement.classList.add(PICK_CLASS);
    doc.addEventListener('mousemove', onMove, true);
    doc.addEventListener('mousedown', onPick, true);
    doc.addEventListener('click', onPick, true);
    doc.addEventListener('keydown', onPickKey, true);
    showHint(true);
  }

  function stopPick() {
    state.picking = false;
    doc.documentElement.classList.remove(PICK_CLASS);
    doc.removeEventListener('mousemove', onMove, true);
    doc.removeEventListener('mousedown', onPick, true);
    doc.removeEventListener('click', onPick, true);
    doc.removeEventListener('keydown', onPickKey, true);
    moveOutline(null);
    showHint(false);
  }

  function showHint(on) {
    var h = doc.getElementById('uifixHint');
    if (!on) { if (h) h.remove(); return; }
    if (h) return;
    h = doc.createElement('div');
    h.id = 'uifixHint';
    h.className = 'uifix-hint';
    h.setAttribute('role', 'status');
    h.textContent = 'Cliquez sur l’élément à corriger · Échap annule';
    doc.body.appendChild(h);
  }

  // ---- prompt card -----------------------------------------------------------------------------------

  function button(cls, icon, label) {
    var b = doc.createElement('button');
    b.type = 'button';
    b.className = cls;
    var i = doc.createElement('i');
    i.className = 'ti ti-' + icon;
    i.setAttribute('aria-hidden', 'true');
    b.appendChild(i);
    b.appendChild(doc.createTextNode(' ' + label));
    return b;
  }

  /** An icon-only button: the label is for screen readers and the title tooltip. */
  function iconButton(icon, label) {
    var b = doc.createElement('button');
    b.type = 'button';
    b.className = 'uifix-icon';
    b.setAttribute('aria-label', label);
    b.title = label;
    var i = doc.createElement('i');
    i.className = 'ti ti-' + icon;
    i.setAttribute('aria-hidden', 'true');
    b.appendChild(i);
    return b;
  }

  function closePrompt() {
    var root = doc.getElementById(ROOT_ID);
    if (root) root.remove();
    doc.removeEventListener('keydown', onPromptKey, true);
  }

  function onPromptKey(e) {
    if (e.key === 'Escape' && doc.getElementById(ROOT_ID)) { e.preventDefault(); closePrompt(); }
  }

  function place(root, anchor) {
    var r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
    var vw = global.innerWidth || 360;
    var vh = global.innerHeight || 640;
    var w = Math.min(360, vw - 16);
    var left = r ? Math.min(Math.max(8, r.left), vw - w - 8) : (vw - w) / 2;
    var top = r ? r.bottom + 8 : vh / 2 - 120;
    if (r && top + 220 > vh) top = Math.max(8, r.top - 228);
    root.style.left = left + 'px';
    root.style.top = Math.max(8, Math.min(top, vh - 240)) + 'px';
    root.style.width = w + 'px';
  }

  function openPrompt(el, initialText) {
    closePrompt();
    var root = doc.createElement('div');
    root.id = ROOT_ID;
    root.className = 'uifix-card';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Demander une correction');

    var head = doc.createElement('div');
    head.className = 'uifix-head';
    var title = doc.createElement('span');
    title.className = 'uifix-title';
    title.textContent = 'Demander une correction';
    var close = iconButton('x', 'Fermer');
    close.addEventListener('click', closePrompt);
    head.appendChild(title);
    head.appendChild(close);

    var element = describe(el);
    var chip = doc.createElement('div');
    chip.className = 'uifix-chip';
    var chipText = doc.createElement('span');
    chipText.className = 'uifix-chip-text';
    chipText.textContent = '<' + element.tag + '> ' + clip(element.label || element.text || element.selector, 60);
    var repick = iconButton('pencil', 'Choisir un autre élément');
    chip.appendChild(chipText);
    chip.appendChild(repick);

    var field = doc.createElement('textarea');
    field.className = 'uifix-field';
    field.rows = 3;
    field.placeholder = 'Que faut-il corriger?';
    field.setAttribute('aria-label', 'Que faut-il corriger?');
    field.value = initialText || '';

    var actions = doc.createElement('div');
    actions.className = 'uifix-actions';
    var cancel = button('uifix-btn', 'x', 'Annuler');
    var copy = button('uifix-btn uifix-primary', 'copy', 'Copier pour Claude');
    copy.disabled = true;
    actions.appendChild(cancel);
    actions.appendChild(copy);

    var status = doc.createElement('div');
    status.className = 'uifix-status';
    status.setAttribute('role', 'status');

    function ctx() {
      var page = pageContext();
      return {
        request: field.value, url: page.url, title: page.title, viewport: page.viewport,
        element: element, selection: state.selection,
      };
    }

    function refresh() { copy.disabled = !field.value.trim(); }
    field.addEventListener('input', refresh);
    field.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !copy.disabled) { e.preventDefault(); copy.click(); }
    });

    copy.addEventListener('click', function () {
      var text = buildReport(ctx());
      copyText(text).then(function (ok) {
        status.textContent = ok ? 'Copié. Collez-le dans Claude Code.' : 'Copie impossible ici. Sélectionnez le texte et copiez-le à la main.';
        status.className = 'uifix-status ' + (ok ? 'uifix-ok' : 'uifix-error');
        if (!ok) field.select();
      });
    });
    cancel.addEventListener('click', closePrompt);
    repick.addEventListener('click', function () {
      state.request = field.value;
      closePrompt();
      startPick();
    });

    root.appendChild(head);
    root.appendChild(chip);
    root.appendChild(field);
    root.appendChild(actions);
    root.appendChild(status);
    doc.body.appendChild(root);
    place(root, el);
    doc.addEventListener('keydown', onPromptKey, true);
    field.focus();
    refresh();
    return root;
  }

  /** Clipboard API first, then a hidden textarea (older browsers, insecure pages). */
  function copyText(text) {
    var nav = global.navigator;
    if (nav && nav.clipboard && nav.clipboard.writeText) {
      return nav.clipboard.writeText(text).then(function () { return true; }, function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    var ta = doc.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    doc.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  doc.addEventListener('keydown', function (e) {
    if (!shortcutFor(e) || e.repeat || state.picking || typing()) return;
    if (doc.getElementById(ROOT_ID)) return;
    e.preventDefault();
    startPick();
  }, true);

  api.open = startPick;
  api.close = function () { stopPick(); closePrompt(); };
  api.selectorOf = selectorOf;
  global.UiFixPrompt = api;
})(typeof window !== 'undefined' ? window : this);
