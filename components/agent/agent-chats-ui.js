/*
 * Role: the list of conversations on the left of the Assistant page (see agent-chats.js for the model).
 * A "Nouvelle conversation" button, the earlier conversations grouped by day, and a folded "Archivées"
 * list. Click a row to open it, the icon on its right (or right-click) archives it. Draws only; the
 * Assistant (agent-ui.js) decides what opening / archiving does to the chat on screen.
 * With the wide side panel (side-nav.js) the list moves under the Assistant tab: "Nouvelle conversation", then a
 * foldable "Conversations" showing the latest ones with "Afficher plus".
 *
 *   AgentChatsUI.mount(host, { getView, onNew, onOpen, onArchive, onRestore, onPin, onSetUnread, onRename, onFork, isLocked })
 *     getView () => AgentChats view ({ currentId, isDraft, persisted, groups, archived })
 *     isLocked () => bool   true while messages wait in line, run in a parallel lane, or an interview is on: opening / new do nothing
 *                          (a single running answer does not lock: it finishes in the background)
 *   → { render, syncLock }
 */
(function (global) {
  'use strict';

  var LOCKED_TITLE = 'L’assistant répond…';
  var FIRST = 5;
  var MORE = 10;
  var FOLD_KEY = 'trello-priority-powerup/chats-folded';

  /** The day groups cut to `limit` chats, never hiding the open one. `hidden` counts what is left. */
  function limitGroups(groups, limit, currentId) {
    var seen = 0;
    var needed = limit;
    groups.forEach(function (g) {
      g.chats.forEach(function (c) {
        seen += 1;
        if (c.id === currentId && seen > needed) needed = seen;
      });
    });
    var left = needed;
    var out = [];
    groups.forEach(function (g) {
      var chats = g.chats.slice(0, Math.max(0, left));
      left -= chats.length;
      if (chats.length) out.push({ label: g.label, chats: chats });
    });
    return { groups: out, hidden: Math.max(0, seen - needed) };
  }

  function el(tag, cls, text) {
    var n = global.document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function icon(name) {
    var i = el('i', 'ti ti-' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  function mount(host, opts) {
    opts = opts || {};
    var showArchived = false;
    var docked = false;
    var limit = FIRST;
    var folded = false;
    try { folded = global.localStorage.getItem(FOLD_KEY) === '1'; } catch (e) {}
    host.classList.add('agent-chats');
    host.setAttribute('aria-label', 'Conversations');

    var newBtn = el('button', 'agent-chats-new');
    newBtn.type = 'button';
    newBtn.appendChild(icon('plus'));
    newBtn.appendChild(el('span', 'agent-chats-new-label', 'Nouvelle conversation'));
    var foldBtn = el('button', 'agent-chats-fold');
    foldBtn.type = 'button';
    var foldChevron = icon('chevron-down');
    foldBtn.appendChild(foldChevron);
    foldBtn.appendChild(el('span', 'agent-chats-fold-label', 'Conversations'));
    var foldCount = el('span', 'agent-chats-fold-count');
    foldBtn.appendChild(foldCount);
    var listEl = el('div', 'agent-chats-list');
    listEl.setAttribute('role', 'list');
    var moreBtn = el('button', 'agent-chats-more', 'Afficher plus');
    moreBtn.type = 'button';
    var archToggle = el('button', 'agent-chats-archived-toggle');
    archToggle.type = 'button';
    var archChevron = icon('chevron-right');
    var archCount = el('span', 'agent-chats-archived-count');
    archToggle.appendChild(archChevron);
    archToggle.appendChild(el('span', 'agent-chats-archived-label', 'Archivées'));
    archToggle.appendChild(archCount);
    var archEl = el('div', 'agent-chats-list agent-chats-list--archived');
    archEl.setAttribute('role', 'list');
    var note = el('div', 'agent-chats-note', 'Historique non enregistré');
    note.title = 'Le navigateur refuse le stockage local : les conversations disparaissent à la fermeture.';
    host.appendChild(newBtn);
    host.appendChild(foldBtn);
    host.appendChild(listEl);
    host.appendChild(moreBtn);
    host.appendChild(archToggle);
    host.appendChild(archEl);
    host.appendChild(note);

    function locked() {
      return typeof opts.isLocked === 'function' && !!opts.isLocked();
    }

    var editing = null; // { id, value } while a title is being renamed in the list
    var editInput = null;
    var rendering = false;

    function endEdit(commit) {
      if (!editing) return;
      var done = editing;
      editing = null;
      editInput = null;
      if (commit) call('onRename', { id: done.id, title: done.value });
      render();
    }

    function copyText(text, flash) {
      var ok = function () { if (flash) flash(); };
      var fallback = function () {
        var ta = el('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0';
        global.document.body.appendChild(ta);
        ta.select();
        try { if (global.document.execCommand('copy')) ok(); } catch (e) {}
        ta.remove();
      };
      try {
        global.navigator.clipboard.writeText(text).then(ok, fallback);
      } catch (e) {
        fallback();
      }
    }

    function call(name, arg) {
      if (typeof opts[name] === 'function') opts[name](arg);
    }

    function buildRow(item, archived, currentId) {
      var row = el('div', 'agent-chats-row' + (item.id === currentId ? ' is-current' : '') + (archived ? ' is-archived' : ''));
      row.setAttribute('role', 'listitem');
      row.setAttribute('data-chat-id', item.id);
      // Left badge: its place is reserved on every row so titles stay aligned.
      var badge = el('span', 'agent-chats-badge' + (item.status ? ' is-' + item.status : ''));
      badge.setAttribute('aria-hidden', 'true');
      if (item.status) {
        var label = item.status === 'working' ? 'L’assistant répond…' : 'Nouvelle réponse';
        badge.title = label;
        row.setAttribute('data-status', item.status);
      }
      row.appendChild(badge);
      var main;
      if (editing && editing.id === item.id) {
        main = el('input', 'agent-chats-item agent-chats-rename');
        main.type = 'text';
        main.value = editing.value;
        main.maxLength = 80;
        main.setAttribute('aria-label', 'Renommer la conversation');
        main.addEventListener('input', function () { editing.value = main.value; });
        main.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') { e.preventDefault(); endEdit(true); }
          else if (e.key === 'Escape') { e.preventDefault(); endEdit(false); }
        });
        main.addEventListener('blur', function () { if (!rendering) endEdit(true); });
        editInput = main;
      } else {
        main = el('button', 'agent-chats-item', item.title);
        main.type = 'button';
        main.addEventListener('dblclick', function () {
          editing = { id: item.id, value: item.title };
          render();
        });
      }
      if (item.id === currentId) main.setAttribute('aria-current', 'true');
      main.addEventListener('click', function () {
        if (editing && editing.id === item.id) return;
        if (archived) return call('onRestore', { id: item.id, open: true });
        if (locked()) return;
        call('onOpen', item.id);
      });
      var act = el('button', 'agent-chats-act');
      act.type = 'button';
      act.appendChild(icon(archived ? 'archive-off' : 'archive'));
      act.title = archived ? 'Restaurer' : 'Archiver';
      act.setAttribute('aria-label', (archived ? 'Restaurer « ' : 'Archiver « ') + item.title + ' »');
      act.addEventListener('click', function (e) {
        e.stopPropagation();
        call(archived ? 'onRestore' : 'onArchive', archived ? { id: item.id, open: false } : item.id);
      });
      row.appendChild(main);
      row.appendChild(act);
      if (item.status) main.setAttribute('aria-description', item.status === 'working' ? 'L’assistant répond…' : 'Nouvelle réponse');
      var CM = global.ContextMenu;
      if (CM && typeof CM.bind === 'function' && typeof CM.buildAgentChatItems === 'function') {
        CM.bind(row, function () {
          return CM.buildAgentChatItems({
            archived: archived,
            pinned: !!item.pinned,
            unread: item.status === 'unread',
            onPin: function () { call('onPin', { id: item.id, on: !item.pinned }); },
            onToggleUnread: function () { call('onSetUnread', { id: item.id, on: item.status !== 'unread' }); },
            onRename: function () {
              // After the menu has closed and given the focus back.
              global.setTimeout(function () {
                editing = { id: item.id, value: item.title };
                render();
              }, 0);
            },
            onFork: function () { call('onFork', item.id); },
            onCopyId: function () {
              copyText(item.id, function () {
                var i = act.firstChild;
                if (!i) return;
                i.className = 'ti ti-check';
                global.setTimeout(function () { i.className = 'ti ti-' + (archived ? 'archive-off' : 'archive'); }, 1200);
              });
            },
            onOpen: function () {
              if (archived) call('onRestore', { id: item.id, open: true });
              else if (!locked()) call('onOpen', item.id);
            },
            onArchive: function () { call('onArchive', item.id); },
            onRestore: function () { call('onRestore', { id: item.id, open: false }); },
          });
        });
      }
      return row;
    }

    function render() {
      var view = typeof opts.getView === 'function' ? opts.getView() : null;
      if (!view) return;
      rendering = true;
      editInput = null;
      newBtn.classList.toggle('is-current', !!view.isDraft);
      listEl.textContent = '';
      var shown = docked ? limitGroups(view.groups, limit, view.currentId) : { groups: view.groups, hidden: 0 };
      var closed = docked && folded;
      foldBtn.hidden = !docked;
      var waiting = 0;
      view.groups.forEach(function (g) { g.chats.forEach(function (c) { if (c.status) waiting += 1; }); });
      foldCount.textContent = waiting && folded ? String(waiting) : '';
      foldBtn.setAttribute('aria-expanded', closed ? 'false' : 'true');
      foldChevron.className = 'ti ti-chevron-' + (closed ? 'right' : 'down');
      listEl.hidden = closed;
      moreBtn.hidden = closed || !shown.hidden;
      shown.groups.forEach(function (group) {
        var box = el('div', 'agent-chats-group');
        box.appendChild(el('div', 'agent-chats-group-title', group.label));
        group.chats.forEach(function (c) { box.appendChild(buildRow(c, false, view.currentId)); });
        listEl.appendChild(box);
      });
      archEl.textContent = '';
      view.archived.forEach(function (c) { archEl.appendChild(buildRow(c, true, view.currentId)); });
      // The toggle keeps its place when the list is empty (quieter, not gone): nothing next to it moves.
      archToggle.classList.toggle('is-empty', !view.archived.length);
      archToggle.disabled = !view.archived.length;
      archCount.textContent = view.archived.length ? String(view.archived.length) : '';
      var open = !closed && showArchived && view.archived.length > 0;
      archToggle.hidden = closed || (docked && !view.archived.length);
      archEl.hidden = !open;
      archToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      archChevron.className = 'ti ti-chevron-' + (open ? 'down' : 'right');
      note.hidden = closed || view.persisted !== false;
      syncLock();
      rendering = false;
      if (editInput && editInput.isConnected) {
        editInput.focus();
        if (!editing.selected) { editing.selected = true; editInput.select(); }
      }
    }

    function syncLock() {
      var on = locked();
      host.classList.toggle('is-locked', on);
      if (on) host.setAttribute('title', LOCKED_TITLE);
      else host.removeAttribute('title');
    }

    newBtn.addEventListener('click', function () {
      if (locked()) return;
      call('onNew');
    });
    archToggle.addEventListener('click', function () {
      showArchived = !showArchived;
      render();
    });

    foldBtn.addEventListener('click', function () {
      folded = !folded;
      try { global.localStorage.setItem(FOLD_KEY, folded ? '1' : '0'); } catch (e) {}
      render();
    });
    moreBtn.addEventListener('click', function () {
      limit += MORE;
      render();
    });

    // Wide screens: the list is a child of the Assistant tab; narrow ones give it back to the page.
    var doc = global.document;
    var home = host.parentNode;
    var tab = doc.body && doc.body.classList.contains('has-side-nav') && doc.querySelector('.vt-tabs > .vt-tab.is-on');
    if (tab && home && global.matchMedia) {
      var wide = global.matchMedia('(min-width: 761px)');
      var place = function () {
        docked = wide.matches;
        if (docked) tab.parentNode.insertBefore(host, tab.nextSibling);
        else home.insertBefore(host, home.firstChild);
        host.classList.toggle('is-docked', docked);
        doc.body.classList.toggle('has-docked-chats', docked);
        render();
      };
      wide.addEventListener('change', place);
      place();
    } else {
      render();
    }
    return { render: render, syncLock: syncLock };
  }

  global.AgentChatsUI = { mount: mount, limitGroups: limitGroups };
  if (typeof module === 'object' && module.exports) module.exports = global.AgentChatsUI;
})(typeof window !== 'undefined' ? window : this);
