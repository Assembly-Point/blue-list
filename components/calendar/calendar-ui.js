/*
 * Role: the Calendar view, laid out like Google Agenda: top bar (today, arrows, period, view), a left column
 * (create, small month, calendars) and the grid. The period and view live in the URL (?mode=&date=).
 * Exposes window.CalendarUI.mount(el, t).
 */
(function (global) {
  'use strict';

  var M = global.CalendarModel;
  var D = global.CalendarData;
  var MODES = [['month', 'Mois'], ['week', 'Semaine'], ['day', 'Jour']];
  var TASKS_KEY = 'tp-calendar-tasks';
  var LANE_PX = 22;
  var CONNECT_URL = '/app/api/auth/google/calendar';
  var NOTICES = {
    declined: 'La permission pour Google Agenda n’a pas été accordée.',
    connect: 'La connexion à Google Agenda a échoué.',
    unconfigured: 'La connexion Google n’est pas configurée.',
    revoked: 'L’accès à Google Agenda a été retiré. Reconnectez-le.',
    load: 'Google Agenda ne répond pas. Réessayez.',
    write: 'La modification a échoué.',
  };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function icon(name) {
    var i = el('i', 'ti ti-' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }
  function button(cls, label, iconName, onclick) {
    var b = el('button', cls);
    b.type = 'button';
    if (iconName) b.appendChild(icon(iconName));
    if (label) b.appendChild(el('span', null, label));
    if (onclick) b.onclick = onclick;
    return b;
  }
  function fmt(day, opts) { return new Intl.DateTimeFormat('fr-CA', opts).format(M.dateOf(day)); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function mount(root, t) {
    var params = new URLSearchParams(global.location.search);
    var today = M.isoOf(new Date());
    var state = {
      mode: MODES.some(function (m) { return m[0] === params.get('mode'); }) ? params.get('mode') : 'month',
      day: /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '') ? params.get('date') : today,
      mini: null,
      agenda: { connected: false, calendars: [], events: [] },
      records: [],
      lists: [],
      notice: NOTICES[params.get('error')] || '',
      side: global.innerWidth > 800,
      tasks: true,
    };
    try { state.tasks = global.localStorage.getItem(TASKS_KEY) !== '0'; } catch (e) { /* storage off */ }
    var seq = 0;
    var cardSeq = 0;
    var temp = 0;
    var pending = global.CalendarPending.create();
    var scrolled = 0;
    var dockScroll = 0;

    root.textContent = '';
    var view = el('div', 'cal');
    var top = el('header', 'cal-top');
    var main = el('div', 'cal-main');
    var side = el('aside', 'cal-side');
    var stage = el('div', 'cal-stage');
    var notice = el('div', 'cal-notice');
    notice.setAttribute('role', 'status');
    main.appendChild(side);
    main.appendChild(stage);
    view.appendChild(top);
    view.appendChild(notice);
    view.appendChild(main);
    root.appendChild(view);
    if (global.TaskFocus) global.TaskFocus.dock('Cliquer une tâche', dayPanel);

    function visible() { return M.visibleDays(state.mode, state.day); }

    function say(text) {
      state.notice = text || '';
      notice.textContent = state.notice;
      notice.hidden = !state.notice;
    }

    /** Created here and not yet known to the server. */
    function isTemp(id) { return String(id).indexOf('tmp-') === 0; }

    function items() {
      var hide = global.HideDone ? global.HideDone.get() : true;
      var out = pending.view('events', state.agenda.events).map(function (e) {
        var item = M.fromEvent(e);
        item.pending = !!e.pending;
        if (isTemp(e.id)) item.canEdit = false;
        return item;
      });
      if (!state.tasks) return out;
      pending.view('records', state.records).forEach(function (rec) {
        var done = global.HideDone ? global.HideDone.isDone(rec) : !!rec.dueComplete;
        if (hide && done) return;
        var item = M.fromRecord(rec, done);
        if (!item) return;
        item.pending = !!rec.pending;
        if (isTemp(rec.id)) item.canEdit = false;
        out.push(item);
      });
      return out;
    }

    function syncUrl() {
      var url = new URL(global.location.href);
      url.searchParams.set('mode', state.mode);
      url.searchParams.set('date', state.day);
      url.searchParams.delete('error');
      url.searchParams.delete('connected');
      global.history.replaceState(global.history.state, '', url);
    }

    function go(day, mode) {
      state.day = day;
      state.mini = null;
      if (mode) state.mode = mode;
      syncUrl();
      render();
      loadAgenda();
    }

    /**
     * A click on a month cell: the day's hours show in the right panel (a task opened there gives way).
     * Narrow screens have no panel, so the day opens in the day view instead.
     */
    function selectDay(day) {
      var wide = !global.matchMedia || global.matchMedia('(min-width: 900px)').matches;
      go(day, wide ? undefined : 'day');
      if (global.TaskFocus && global.TaskFocus.currentId()) global.TaskFocus.close();
    }

    function loadAgenda() {
      var mine = ++seq;
      return D.loadAgenda(visible()).then(function (agenda) {
        if (mine !== seq) return;
        state.agenda = agenda;
        if (agenda.error === 'revoked') say(NOTICES.revoked);
        render();
      }, function () {
        if (mine !== seq) return;
        if (global.TpErrors) global.TpErrors.notify(NOTICES.load, { onRetry: loadAgenda });
        else say(NOTICES.load);
      });
    }

    function loadCards() {
      var mine = ++cardSeq;
      return D.loadCards(t).then(function (board) {
        if (mine !== cardSeq) return;
        state.records = board.records;
        state.lists = board.lists;
        render();
        if (global.ItemUrl && global.TaskFocus) global.ItemUrl.restore('task', function (id) {
          var rec = state.records.filter(function (r) { return r.id === id; })[0];
          if (!rec) return false;
          global.TaskFocus.open({ t: t, cardId: id, name: rec.name, onChange: loadCards });
        });
      }, function (err) { console.error('calendar cards', err); });
    }

    /**
     * Shows `op` at once, sends it, then reads again what it changed. A failure puts things back
     * and offers to send the same write again.
     */
    function write(op, send, retry) {
      var cards = op.coll === 'records';
      var done = pending.run(op, send, function (ok) {
        if (ok) {
          // Kept as the data until the next read; reads started before the write are stale.
          if (cards) { state.records = global.CalendarPending.apply(state.records, op, false); cardSeq++; }
          else { state.agenda.events = global.CalendarPending.apply(state.agenda.events, op, false); seq++; }
          say('');
        } else if (!global.TpErrors) say(NOTICES.write); // else the failed write raises the error panel below
        render();
        (cards ? loadCards : loadAgenda)();
      });
      render();
      return done.catch(function (err) {
        dropUndo();
        var again = !retry || (err && err.created) ? null : function () { dropUndo(); retry(); };
        if (global.TpErrors) global.TpErrors.notify(NOTICES.write, { err: err, onRetry: again });
        else offer(NOTICES.write, again ? 'R\u00e9essayer' : null, again);
        throw err;
      });
    }
    function ignore() { /* the notice and the toast already say it */ }

    function saveCard(card, dates) {
      return write({ coll: 'records', type: 'patch', id: card.id, value: dates },
        function () { return D.saveCardDates(t, card.id, dates); },
        function () { saveCard(card, dates).catch(ignore); });
    }
    function saveEvent(e, when) {
      return write({ coll: 'events', type: 'patch', id: e.id, calendarId: e.calendarId, value: { allDay: when.allDay, start: when.start, end: when.end } },
        function () { return D.writeEvent('update', e.calendarId, e.id, when); },
        function () { saveEvent(e, when).catch(ignore); });
    }
    /** A new or edited event from the popup, shown before Google answers. */
    function putEvent(calendarId, id, event) {
      var cal = state.agenda.calendars.filter(function (c) { return c.id === calendarId; })[0] || {};
      var value = { title: event.title, location: event.location, description: event.description, allDay: event.allDay, start: event.start, end: event.end };
      if (!id) Object.assign(value, { color: cal.color, canEdit: true });
      return write({ coll: 'events', type: id ? 'patch' : 'add', id: id || 'tmp-' + ++temp, calendarId: calendarId, value: value },
        function () { return D.writeEvent(id ? 'update' : 'create', calendarId, id, event); },
        function () { putEvent(calendarId, id, event).catch(ignore); });
    }
    function addCard(listId, name, dates, desc) {
      return write({ coll: 'records', type: 'add', id: 'tmp-' + ++temp, value: Object.assign({ name: name, idList: listId }, dates) },
        function () { return D.createCard(t, listId, name, dates, desc); },
        function () { addCard(listId, name, dates, desc).catch(ignore); });
    }
    function archive(card) {
      return write({ coll: 'records', type: 'remove', id: card.id },
        function () { return D.archiveCard(t, card.id); },
        function () { archive(card).catch(ignore); });
    }
    function unarchive(card) {
      return write({ coll: 'records', type: 'add', id: card.id, value: card },
        function () { return D.unarchiveCard(t, card.id); },
        function () { unarchive(card).catch(ignore); });
    }

    /** Puts an item where `next` = { startDay, endDay, startMin, endMin } says, and remembers how to go back. */
    function change(item, next) {
      var raw = item.raw;
      var back;
      var done;
      if (item.kind === 'card') {
        var dates = M.cardDates(item, next);
        var old = {};
        Object.keys(dates).forEach(function (k) { old[k] = raw[k] || ''; });
        back = function () { return saveCard(raw, old); };
        offerUndo('T\u00e2che modifi\u00e9e', back);
        done = saveCard(raw, dates);
      } else {
        var zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        var was = { allDay: raw.allDay, start: raw.start, end: raw.end, timeZone: zone };
        var iso = function (day, min) { var d = M.dateOf(day); d.setMinutes(min); return d.toISOString(); };
        var allDay = next.startMin === null;
        back = function () { return saveEvent(raw, was); };
        offerUndo('\u00c9v\u00e9nement modifi\u00e9', back);
        done = saveEvent(raw, {
          allDay: allDay, timeZone: zone,
          start: allDay ? next.startDay : iso(next.startDay, next.startMin),
          end: allDay ? next.endDay : iso(next.endDay, next.endMin),
        });
      }
      done.catch(ignore);
    }

    var toast = el('div', 'cal-toast');
    toast.setAttribute('role', 'status');
    toast.hidden = true;
    var toastTimer = 0;
    function dropUndo() {
      state.undo = null;
      toast.hidden = true;
    }
    function undo() {
      var back = state.undo;
      dropUndo();
      if (back) back().catch(ignore);
    }
    function offer(text, label, action) {
      toast.textContent = '';
      toast.appendChild(el('span', null, text));
      if (action) toast.appendChild(button('cal-link', label, null, function () { dropUndo(); action(); }));
      toast.hidden = false;
      global.clearTimeout(toastTimer);
      toastTimer = global.setTimeout(function () { toast.hidden = true; }, 8000);
    }
    function offerUndo(text, back) {
      offer(text, 'Annuler', function () { back().catch(ignore); });
      state.undo = back;
    }

    function removeEvent(item) {
      if (!global.confirm('Supprimer \u00ab ' + item.title + ' \u00bb de Google Agenda ?')) return;
      var e = item.raw;
      (function send() {
        write({ coll: 'events', type: 'remove', id: e.id, calendarId: e.calendarId },
          function () { return D.writeEvent('delete', e.calendarId, e.id); }, send).catch(ignore);
      })();
    }

    function popup(day, startMin, item, range) {
      var ok = global.CalendarPopup.open({
        day: day, startMin: startMin, item: item, endDay: range && range.endDay, endMin: range && range.endMin,
        calendars: state.agenda.calendars, lists: state.lists,
        // The popup closes at once; the toast offers a retry if the write fails.
        onSaveEvent: function (calendarId, id, event) {
          putEvent(calendarId, id, event).catch(ignore);
          return Promise.resolve();
        },
        onSaveTask: function (listId, name, dates, desc) {
          addCard(listId, name, dates, desc).catch(ignore);
          return Promise.resolve();
        },
        onDelete: removeEvent,
      });
      if (ok === false) say('Ajoutez d’abord une liste, ou connectez Google Agenda.');
    }

    function openItem(item) {
      if (isTemp(item.raw.id)) return;
      if (item.kind === 'card') {
        if (global.TaskFocus) global.TaskFocus.open({ t: t, cardId: item.raw.id, name: item.raw.name, onChange: loadCards });
      } else if (item.canEdit) {
        popup(item.startDay, null, item);
      } else if (item.raw.link) {
        global.open(item.raw.link, '_blank', 'noopener');
      }
    }

    function menu(item, point) {
      if (isTemp(item.raw.id)) return;
      var list = [];
      list.push({ id: 'open', label: item.kind === 'card' ? 'Ouvrir la carte' : item.canEdit ? 'Modifier' : 'Ouvrir', icon: item.canEdit && item.kind === 'event' ? 'pencil' : 'external-link', action: function () { openItem(item); } });
      if (item.canEdit) {
        var length = M.diffDays(item.startDay, item.endDay);
        list.push({ id: 'due', label: 'Déplacer', icon: 'calendar-event', children: [['Aujourd’hui', 0], ['Demain', 1], ['Dans une semaine', 7]].map(function (c) {
          var day = M.addDays(today, c[1]);
          return { id: 'd' + c[1], label: c[0], icon: 'calendar', action: function () { change(item, { startDay: day, endDay: M.addDays(day, length), startMin: item.startMin, endMin: item.endMin }); } };
        }) });
      }
      if (item.kind === 'card') {
        list.push({ sep: true });
        list.push({ id: 'archive', label: 'Archiver', icon: 'archive', danger: true, action: function () {
          var card = item.raw;
          offerUndo('Carte archivée', function () { return unarchive(card); });
          archive(card).catch(ignore);
        } });
      } else {
        if (item.raw.link) list.push({ id: 'google', label: 'Ouvrir dans Google Agenda', icon: 'external-link', action: function () { global.open(item.raw.link, '_blank', 'noopener'); } });
        if (item.canEdit) {
          list.push({ sep: true });
          list.push({ id: 'delete', label: 'Supprimer', icon: 'trash', danger: true, action: function () { removeEvent(item); } });
        }
      }
      global.ContextMenu.show(point, list);
    }

    function title() {
      if (state.mode === 'day') return fmt(state.day, { day: 'numeric', month: 'long', year: 'numeric' });
      if (state.mode === 'month') return cap(fmt(state.day, { month: 'long', year: 'numeric' }));
      var days = visible();
      var a = days[0];
      var b = days[6];
      if (a.slice(0, 7) === b.slice(0, 7)) return cap(fmt(a, { month: 'long', year: 'numeric' }));
      return cap(fmt(a, { month: 'short' })) + ' – ' + fmt(b, { month: 'short', year: 'numeric' });
    }

    function renderTop() {
      top.textContent = '';
      var toggle = button('cal-icon-btn', '', 'menu-2', function () { state.side = !state.side; render(); });
      toggle.title = 'Afficher ou masquer le panneau';
      top.appendChild(toggle);
      top.appendChild(button('cal-pill', 'Aujourd’hui', null, function () { go(today); }));
      var prev = button('cal-icon-btn', '', 'chevron-left', function () { go(M.step(state.mode, state.day, -1)); });
      var next = button('cal-icon-btn', '', 'chevron-right', function () { go(M.step(state.mode, state.day, 1)); });
      prev.title = 'Précédent';
      next.title = 'Suivant';
      top.appendChild(prev);
      top.appendChild(next);
      top.appendChild(el('h1', 'cal-title', title()));
      if (pending.count()) {
        var busy = el('i', 'ti ti-loader-2 tp-spin cal-busy');
        busy.setAttribute('role', 'status');
        busy.setAttribute('aria-label', 'Enregistrement\u2026');
        top.appendChild(busy);
      }
      if (global.HideDone) {
        var hide = global.HideDone.get();
        var done = state.records.filter(function (r) { return r.dueDate && global.HideDone.isDone(r); }).length;
        var eye = button('cal-icon-btn', '', null, function () { global.HideDone.set(!global.HideDone.get()); render(); });
        global.HideDone.decorate(eye, hide, done);
        top.appendChild(eye);
      }
      var mode = el('select', 'cal-pill cal-mode');
      mode.setAttribute('aria-label', 'Vue');
      MODES.forEach(function (m) {
        var o = el('option', null, m[1]);
        o.value = m[0];
        mode.appendChild(o);
      });
      mode.value = state.mode;
      mode.onchange = function () { go(state.day, mode.value); };
      top.appendChild(mode);
    }

    function miniMonth() {
      var box = el('div', 'cal-mini');
      var shown = state.mini || state.day;
      var head = el('div', 'cal-mini-head');
      head.appendChild(el('strong', null, cap(fmt(shown, { month: 'long', year: 'numeric' }))));
      [['chevron-left', -1, 'Mois précédent'], ['chevron-right', 1, 'Mois suivant']].forEach(function (a) {
        var b = button('cal-icon-btn', '', a[0], function () { state.mini = M.addMonths(shown, a[1]); renderSide(); });
        b.title = a[2];
        head.appendChild(b);
      });
      box.appendChild(head);
      var grid = el('div', 'cal-mini-grid');
      var days = M.visibleDays('month', shown);
      days.slice(0, 7).forEach(function (d) { grid.appendChild(el('span', 'cal-mini-dow', fmt(d, { weekday: 'narrow' }))); });
      days.forEach(function (d) {
        var cls = 'cal-mini-day' + (d.slice(0, 7) !== shown.slice(0, 7) ? ' is-out' : '') + (d === today ? ' is-today' : '') + (d === state.day && d !== today ? ' is-on' : '');
        grid.appendChild(button(cls, String(M.dateOf(d).getDate()), null, function () { go(d); }));
      });
      box.appendChild(grid);
      return box;
    }

    function check(label, color, on, onchange) {
      var row = el('label', 'cal-check');
      var box = el('input');
      box.type = 'checkbox';
      box.checked = on;
      if (color) row.style.setProperty('--cal-c', color);
      box.onchange = function () { onchange(box.checked); };
      row.appendChild(box);
      row.appendChild(el('span', null, label));
      return row;
    }

    function renderSide() {
      side.textContent = '';
      side.hidden = !state.side;
      side.appendChild(button('cal-create', 'Créer', 'plus', function () { popup(state.day, null, null); }));
      side.appendChild(miniMonth());
      side.appendChild(el('div', 'cal-side-title', 'Mes agendas'));
      side.appendChild(check('Tâches Blue List', '', state.tasks, function (on) {
        state.tasks = on;
        try { global.localStorage.setItem(TASKS_KEY, on ? '1' : '0'); } catch (e) { /* storage off */ }
        render();
      }));
      var calendars = state.agenda.calendars;
      calendars.forEach(function (c) {
        side.appendChild(check(c.name, c.color, c.shown, function (on) {
          c.shown = on;
          D.setPicked(calendars.filter(function (x) { return x.shown; }).map(function (x) { return x.id; }));
          loadAgenda();
        }));
      });
      if (!D.available()) return;
      if (!state.agenda.connected) {
        var link = el('a', 'cal-pill cal-connect', 'Connecter Google Agenda');
        link.href = CONNECT_URL;
        link.target = '_top';
        side.appendChild(link);
        return;
      }
      var account = el('div', 'cal-account');
      account.appendChild(el('span', null, state.agenda.email));
      account.appendChild(button('cal-link', 'Déconnecter', null, function () {
        D.disconnect().then(loadAgenda, function (err) {
          if (global.TpErrors) global.TpErrors.notify(NOTICES.write, { err: err });
          else say(NOTICES.write);
        });
      }));
      side.appendChild(account);
    }

    function renderStage() {
      // A refresh must not pull the grid from under a drag; settled() draws it after.
      if (global.CalendarDrag.active()) return;
      var old = stage.querySelector('.cal-hours');
      if (old) scrolled = old.scrollTop;
      var days = visible();
      var height = stage.clientHeight || 600;
      var ctx = {
        days: days, items: items(), today: today, month: state.day.slice(0, 7),
        selected: state.day,
        maxLanes: Math.max(2, Math.floor((height / (days.length / 7) - 36) / LANE_PX)),
        open: openItem, menu: menu,
        create: function (day, min) { popup(day, min, null); },
        goDay: function (day) { go(day, 'day'); },
        select: selectDay,
        createRange: function (range) { popup(range.startDay, range.startMin, null, range); },
        change: change,
        settled: renderStage,
      };
      stage.textContent = '';
      var grid = state.mode === 'month' ? global.CalendarGrid.month(ctx) : global.CalendarGrid.time(ctx);
      global.CalendarDrag.attach(grid, ctx);
      stage.appendChild(grid);
      var hours = stage.querySelector('.cal-hours');
      if (hours) hours.scrollTop = scrolled || 7 * global.CalendarGrid.HOUR_PX;
    }

    /**
     * The right panel shows the selected day's hours (month view) until a task is opened in it.
     * Other views keep the task hint there.
     */
    function dayPanel() {
      if (state.mode !== 'month') return null;
      var box = el('div', 'cal cal-dock');
      box.appendChild(el('div', 'cal-dock-head', cap(fmt(state.day, { weekday: 'long', day: 'numeric', month: 'long' }))));
      var ctx = {
        days: [state.day], items: items(), today: today, month: state.day.slice(0, 7),
        selected: state.day,
        open: openItem, menu: menu,
        create: function (day, min) { popup(day, min, null); },
        goDay: function (day) { go(day, 'day'); },
        select: selectDay,
        createRange: function (range) { popup(range.startDay, range.startMin, null, range); },
        change: change,
        settled: renderDock,
      };
      var grid = global.CalendarGrid.time(ctx);
      global.CalendarDrag.attach(grid, ctx);
      box.appendChild(grid);
      // The box is still detached here and a detached element ignores scrollTop: scroll once it is in the page.
      global.requestAnimationFrame(function () {
        var live = global.document.querySelector('.tf-panel.is-empty .cal-hours');
        if (live) live.scrollTop = dockScroll || 7 * global.CalendarGrid.HOUR_PX;
      });
      return box;
    }

    function renderDock() {
      if (!global.TaskFocus || global.CalendarDrag.active()) return;
      var old = global.document.querySelector('.tf-panel.is-empty .cal-hours');
      if (old) dockScroll = old.scrollTop;
      global.TaskFocus.refreshDock();
    }

    function render() {
      // Week and day have nothing to show in the empty dock, so it gives its width back to the grid.
      global.document.body.classList.toggle('cal-no-dock', state.mode !== 'month');
      renderTop();
      renderSide();
      renderStage();
      renderDock();
      say(state.notice);
    }

    render();
    loadAgenda();
    loadCards();
    view.appendChild(toast);
    // Ctrl+Z undoes the last move, resize or archive made here.
    document.addEventListener('keydown', function (e) {
      if (!state.undo || !(e.ctrlKey || e.metaKey) || e.shiftKey || String(e.key).toLowerCase() !== 'z') return;
      if (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      undo();
    });
    if (global.HideDone) global.HideDone.subscribe(render);
    global.addEventListener('beforeunload', function (e) {
      if (pending.count()) { e.preventDefault(); e.returnValue = ''; }
    });
    // The rows that fit depend on the stage, which shrinks when the assistant bar mounts.
    var frame = 0;
    var last = '';
    new global.ResizeObserver(function () {
      var size = stage.clientWidth + 'x' + stage.clientHeight;
      if (size === last) return;
      last = size;
      global.cancelAnimationFrame(frame);
      frame = global.requestAnimationFrame(renderStage);
    }).observe(stage);
    // Back to the tab: Google Agenda or another view may have changed things.
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { loadAgenda(); loadCards(); }
    });
    global.setInterval(function () { if (!document.hidden) loadAgenda(); }, 60000);
  }

  global.CalendarUI = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
