/*
 * Role: open one task inside the current view. The rest fades (Isolation) and the task
 * is edited here (CardQuick). Nothing navigates and nothing opens a Trello modal.
 *
 *   TaskFocus.open({ t, cardId, name, onChange, onToast, onGone, isolate, mentions })
 *   TaskFocus.refresh()   // reload the open card (e.g. once mentions are known)
 *   TaskFocus.close()
 *   TaskFocus.dock(hint, fill)  // the panel stays on wide screens; closing a task only empties it.
 *                               // fill() returns the node to show while no task is open (or null for the hint)
 *   TaskFocus.refreshDock()     // rebuilds that empty panel so it shows the latest fill()
 *   TaskFocus.currentId() -> string
 *   TaskFocus.next(currentId, cardId) -> { action: 'noop'|'close'|'open', id }
 *
 * A second click on the same task closes it and leaves isolation.
 * isolate:false keeps the rest of the view as it is (the Table uses it); mentions are the documents
 * that link to the task ([{ title, open() }]), shown by CardQuick under "Mentionné dans".
 */
(function (global) {
  'use strict';

  var panel = null;
  var opener = null; // the control that opened the panel, refocused when it closes
  var back = null;
  var quick = null;
  var ownedId = '';
  var isolated = true;
  var listening = false;
  var dockHint = '';
  var dockFill = null;

  function wideDock() {
    return !!dockHint && (!global.matchMedia || global.matchMedia('(min-width: 900px)').matches);
  }

  function next(currentId, cardId) {
    var id = cardId == null ? '' : String(cardId);
    if (!id) return { action: 'noop', id: '' };
    if (currentId && String(currentId) === id) return { action: 'close', id: id };
    return { action: 'open', id: id };
  }

  function isolate(cardId, name, on) {
    ownedId = String(cardId);
    isolated = on !== false;
    if (!isolated) return;
    var Iso = global.Isolation;
    if (!Iso || typeof Iso.set !== 'function') return;
    Iso.set({ kind: 'task', id: ownedId, label: name || '' });
  }

  function releaseIsolation() {
    var id = ownedId;
    var was = isolated;
    ownedId = '';
    var Iso = global.Isolation;
    if (!was || !id || !Iso || typeof Iso.read !== 'function' || typeof Iso.clear !== 'function') return;
    var cur = Iso.read();
    if (cur && cur.kind === 'task' && cur.id === id) Iso.clear();
  }

  function onIsolation() {
    if (!panel || !ownedId || !isolated) return;
    var Iso = global.Isolation;
    var cur = Iso && typeof Iso.read === 'function' ? Iso.read() : null;
    if (!cur || cur.kind !== 'task' || cur.id !== ownedId) close(false);
  }

  function onKey(e) {
    if (!panel || !e || e.key !== 'Escape' || e.defaultPrevented) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    close(true);
  }

  function ensureListen() {
    if (listening || !global.document || !global.document.addEventListener) return;
    listening = true;
    global.document.addEventListener('tp-isolation', onIsolation);
    global.document.addEventListener('keydown', onKey);
  }

  function close(release) {
    if (ownedId && global.ItemUrl) global.ItemUrl.clear('task', ownedId);
    if (quick && typeof quick.destroy === 'function') quick.destroy();
    quick = null;
    var hadFocus = panel && panel.contains && panel.contains(global.document.activeElement);
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
    if (back && back.parentNode) back.parentNode.removeChild(back);
    back = null;
    if (release && opener && opener.isConnected && (hadFocus || global.document.activeElement === global.document.body) && typeof opener.focus === 'function') opener.focus();
    if (release) opener = null;
    if (release) releaseIsolation();
    else ownedId = '';
    if (dockHint) showEmpty();
  }

  /** The docked panel with no task in it. Narrow screens hide it (task-focus.css). */
  function showEmpty() {
    var doc = global.document;
    if (panel || !doc || !doc.body) return;
    panel = doc.createElement('aside');
    panel.className = 'tf-panel is-docked is-empty';
    panel.setAttribute('aria-label', 'Tâche');
    var content = dockFill ? dockFill() : null;
    if (content) {
      panel.appendChild(content);
    } else {
      var hint = doc.createElement('div');
      hint.className = 'tf-hint';
      hint.textContent = dockHint;
      panel.appendChild(hint);
    }
    doc.body.appendChild(panel);
  }

  function dock(hint, fill) {
    dockHint = String(hint || '');
    dockFill = typeof fill === 'function' ? fill : null;
    ensureListen();
    refreshDock();
    showEmpty();
  }

  /** Rebuilds the empty docked panel so it follows the view; a task that is open stays. */
  function refreshDock() {
    if (!dockHint || (panel && !panel.classList.contains('is-empty'))) return;
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
    showEmpty();
  }

  function open(opts) {
    opts = opts || {};
    var cardId = opts.cardId || (opts.row && opts.row.id) || '';
    var step = next(ownedId, cardId);
    if (step.action === 'noop') return;
    if (step.action === 'close') {
      close(true);
      return;
    }
    var name = opts.name || (opts.row && opts.row.name) || '';
    ensureListen();
    var wasOpen = !!panel && !panel.classList.contains('is-empty');
    var from = global.document && global.document.activeElement;
    close(false);
    if (!wasOpen) opener = from && from !== global.document.body ? from : null;
    isolate(step.id, name, opts.isolate);
    if (global.ItemUrl) global.ItemUrl.set('task', step.id, name);
    var doc = global.document;
    if (!doc || typeof doc.createElement !== 'function' || !doc.body) return;
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
    var el = doc.createElement('aside');
    el.className = dockHint ? 'tf-panel is-docked' : 'tf-panel';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', name || 'Tâche');
    var x = doc.createElement('button');
    x.type = 'button';
    x.className = 'tf-x';
    x.title = 'Fermer';
    x.setAttribute('aria-label', 'Fermer');
    var icon = doc.createElement('i');
    icon.className = 'ti ti-x';
    icon.setAttribute('aria-hidden', 'true');
    x.appendChild(icon);
    x.addEventListener('click', function () { close(true); });
    var body = doc.createElement('div');
    body.className = 'tf-body';
    el.appendChild(x);
    el.appendChild(body);
    // A docked panel sits beside the view, so nothing covers the view behind it.
    if (!wideDock()) {
      back = doc.createElement('div');
      back.className = 'card-back';
      back.addEventListener('click', function () { close(true); });
      doc.body.appendChild(back);
    }
    doc.body.appendChild(el);
    panel = el;
    if (global.CardQuick && typeof global.CardQuick.mount === 'function') {
      quick = global.CardQuick.mount(body, {
        t: opts.t,
        cardId: step.id,
        name: name,
        mentions: opts.mentions,
        onChange: opts.onChange,
        onToast: opts.onToast,
        onGone: function () {
          if (typeof opts.onGone === 'function') opts.onGone();
          close(true);
        },
      });
    }
  }

  global.TaskFocus = {
    open: open,
    dock: dock,
    refreshDock: refreshDock,
    close: function () { close(true); },
    refresh: function () { if (quick && typeof quick.refresh === 'function') quick.refresh(); },
    currentId: function () { return panel ? ownedId : ''; },
    next: next,
  };
})(typeof window !== 'undefined' ? window : this);
