/**
 * Notification bell (window.TpNotices), loaded by debug-log.js on every page.
 * One list for the whole app (kept in the top window): fatal errors and new versions add a notice,
 * the header of the open app shows them behind a bell. Pages without that header have no bell and
 * keep their own top-right fallback.
 */
(function (global) {
  'use strict';

  var TOP = global;
  try { if (global.top && global.top.document) TOP = global.top; } catch (e) { /* cross-origin (Trello) */ }

  if (TOP !== global && TOP.TpNotices) {
    global.TpNotices = TOP.TpNotices;
    if (global.document) global.TpNotices.fill(global.document);
    return;
  }

  var list = [];
  var bells = [];

  var CSS =
    '.tp-bell{display:inline-flex;position:relative;margin-right:4px}' +
    '.tp-bell-btn{display:inline-flex;align-items:center;justify-content:center;width:var(--vt-btn,32px);height:var(--vt-btn,32px);padding:0;border:0;border-radius:50%;background:#e4e6eb;color:#050505;font-size:18px;line-height:1;cursor:pointer}' +
    '.tp-bell-btn:hover{background:#d8dadf}.tp-bell-btn[aria-expanded="true"]{background:#e7f3ff;color:#0866ff}' +
    '.tp-bell.is-empty{display:none}' +
    '.tp-bell-count{position:absolute;top:-4px;right:-4px;min-width:17px;height:17px;padding:0 4px;box-sizing:border-box;border-radius:9px;background:#e41e3f;color:#fff;font:700 11px/17px system-ui,sans-serif;text-align:center;pointer-events:none}' +
    '.tp-bell-count[hidden],.tp-bell-menu[hidden]{display:none}' +
    '.tp-bell-menu{position:fixed;z-index:2147482500;box-sizing:border-box;width:min(360px,calc(100vw - 16px));max-height:calc(100vh - 80px);overflow:auto;padding:8px;border-radius:8px;background:#fff;color:#050505;box-shadow:0 12px 28px rgba(0,0,0,.2),0 2px 4px rgba(0,0,0,.1);font:13px/1.4 var(--tp-font,Lexend,system-ui,sans-serif);text-align:left}' +
    '.tp-bell-menu h2{margin:4px 8px 8px;font-size:20px;line-height:1.2}' +
    '.tp-bell-empty{margin:0;padding:8px;opacity:.6}' +
    '.tp-note{display:flex;gap:12px;align-items:flex-start;padding:8px;border-radius:8px}.tp-note:hover{background:rgba(128,128,128,.12)}' +
    '.tp-note-ic{display:flex;flex:none;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;background:#0866ff;color:#fff;font-size:20px}' +
    '.tp-note[data-kind="error"] .tp-note-ic{background:#e41e3f}' +
    '.tp-note-body{flex:1;min-width:0;overflow-wrap:anywhere}.tp-note-body b{display:block;font-size:14px}' +
    '.tp-note-text{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;white-space:pre-line;opacity:.75}' +
    '.tp-note-go{margin-top:6px;padding:6px 14px;border:0;border-radius:6px;background:#0866ff;color:#fff;font:600 13px var(--tp-font,Lexend,system-ui,sans-serif);cursor:pointer}.tp-note-go:hover{background:#0757d6}' +
    '.tp-note-x{flex:none;width:28px;height:28px;padding:0;border:0;border-radius:50%;background:none;color:inherit;font-size:16px;cursor:pointer;opacity:.6}.tp-note-x:hover{background:rgba(128,128,128,.2);opacity:1}' +
    'html[data-color-mode="dark"] .tp-bell-btn{background:#3a3b3c;color:#e4e6eb}html[data-color-mode="dark"] .tp-bell-btn:hover{background:#4e4f50}' +
    'html[data-color-mode="dark"] .tp-bell-btn[aria-expanded="true"]{background:#263951;color:#4599ff}' +
    'html[data-color-mode="dark"] .tp-bell-menu{background:#242526;color:#e4e6eb}';

  function mk(doc, tag, cls, text) {
    var el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }
  function icon(doc, name) {
    var i = mk(doc, 'i', 'ti ti-' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  function row(doc, note) {
    var el = mk(doc, 'div', 'tp-note');
    el.setAttribute('data-kind', note.kind || 'info');
    var badge = mk(doc, 'span', 'tp-note-ic');
    badge.appendChild(icon(doc, note.icon || 'bell'));
    var body = mk(doc, 'div', 'tp-note-body');
    body.appendChild(mk(doc, 'b', '', note.title));
    if (note.text) body.appendChild(mk(doc, 'span', 'tp-note-text', note.text));
    if (note.run) {
      var go = mk(doc, 'button', 'tp-note-go', note.action);
      go.type = 'button';
      go.addEventListener('click', function () { setAll(false); note.run(doc); });
      body.appendChild(go);
    }
    var x = mk(doc, 'button', 'tp-note-x');
    x.type = 'button';
    x.title = 'Fermer';
    x.setAttribute('aria-label', 'Fermer');
    x.appendChild(icon(doc, 'x'));
    x.addEventListener('click', function () {
      remove(note.id);
      if (note.dismiss) note.dismiss();
    });
    [badge, body, x].forEach(function (part) { el.appendChild(part); });
    return el;
  }

  function draw(bell) {
    var doc = bell.doc;
    bell.box.classList.toggle('is-empty', !list.length);
    if (!list.length) setOpen(bell, false);
    bell.count.hidden = !list.length;
    bell.count.textContent = list.length > 9 ? '9+' : String(list.length);
    bell.button.setAttribute('aria-label', list.length ? 'Notifications (' + list.length + ')' : 'Notifications');
    bell.menu.textContent = '';
    bell.menu.appendChild(mk(doc, 'h2', '', 'Notifications'));
    if (!list.length) bell.menu.appendChild(mk(doc, 'p', 'tp-bell-empty', 'Aucune notification'));
    list.forEach(function (note) { bell.menu.appendChild(row(doc, note)); });
  }
  function live() {
    bells = bells.filter(function (b) { return b.box.isConnected; });
    return bells;
  }
  function redraw() { live().forEach(draw); }

  function setOpen(bell, open) {
    if (open) {
      var doc = bell.doc;
      if (!bell.menu.isConnected) doc.body.appendChild(bell.menu);
      var rect = bell.button.getBoundingClientRect();
      bell.menu.style.top = rect.bottom + 6 + 'px';
      // Under the button, but never past the left edge (phones).
      bell.menu.hidden = false;
      var width = doc.documentElement.clientWidth;
      bell.menu.style.right = Math.max(8, Math.min(width - rect.right, width - bell.menu.offsetWidth - 8)) + 'px';
    }
    bell.menu.hidden = !open;
    bell.button.setAttribute('aria-expanded', String(open));
  }
  function setAll(open) { live().forEach(function (b) { setOpen(b, open); }); }

  function build(slot) {
    var doc = slot.ownerDocument;
    if (!doc.getElementById('tp-bell-css')) {
      var style = mk(doc, 'style', '', CSS);
      style.id = 'tp-bell-css';
      doc.head.appendChild(style);
    }
    var box = mk(doc, 'span', 'tp-bell');
    var button = mk(doc, 'button', 'tp-bell-btn');
    button.type = 'button';
    button.title = 'Notifications';
    button.appendChild(icon(doc, 'bell'));
    var count = mk(doc, 'span', 'tp-bell-count');
    var menu = mk(doc, 'div', 'tp-bell-menu');
    menu.hidden = true;
    var bell = { doc: doc, box: box, button: button, count: count, menu: menu };
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = menu.hidden;
      doc.body.click(); // closes the other header menus, which listen on the document
      setOpen(bell, open);
    });
    menu.addEventListener('click', function (e) { e.stopPropagation(); });
    doc.addEventListener('click', function () { setOpen(bell, false); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(bell, false); });
    box.appendChild(button);
    box.appendChild(count);
    slot.appendChild(box);
    bells.push(bell);
    draw(bell);
    // Errors that happened before the header existed were shown floating: the bell has them now.
    list.forEach(dropFallback);
  }

  function dropFallback(note) {
    if (note.fallback) note.fallback.remove();
    note.fallback = null;
  }

  /** Put the bell in every empty slot of a document (the account header leaves one). */
  function fill(doc) {
    Array.prototype.forEach.call(doc.querySelectorAll('.tp-bell-slot:empty'), build);
  }

  function hasBell() { return live().length > 0; }

  function add(note) {
    list = [note].concat(list.filter(function (n) { return n.id !== note.id; }));
    redraw();
    if (hasBell()) dropFallback(note);
  }

  function remove(id) {
    list = list.filter(function (n) { return n.id !== id; });
    redraw();
  }

  global.TpNotices = { add: add, remove: remove, fill: fill, mount: build, hasBell: hasBell, list: function () { return list.slice(); } };
  if (global.document && global.document.querySelectorAll) fill(global.document);
})(typeof window !== 'undefined' ? window : this);
