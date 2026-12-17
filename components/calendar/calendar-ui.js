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
    var scrolled = 0;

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

    function visible() { return M.visibleDays(state.mode, state.day); }

    function say(text) {
      state.notice = text || '';
      notice.textContent = state.notice;
      notice.hidden = !state.notice;
    }

    function items() {
      var hide = global.HideDone ? global.HideDone.get() : true;
      var out = state.agenda.events.map(M.fromEvent);
      if (!state.tasks) return out;
      state.records.forEach(function (rec) {
        var done = global.HideDone ? global.HideDone.isDone(rec) : !!rec.dueComplete;
        if (hide && done) return;
        var item = M.fromRecord(rec, done);
        if (item) out.push(item);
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

    function loadAgenda() {
      var mine = ++seq;
      return D.loadAgenda(visible()).then(function (agenda) {
        if (mine !== seq) return;
        state.agenda = agenda;
        if (agenda.error === 'revoked') say(NOTICES.revoked);
        render();
      }, function () {
        if (mine === seq) say(NOTICES.load);
      });
    }

    function loadCards() {
      return D.loadCards(t).then(function (board) {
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

    /** Runs a write, then reads again what it changed. */
    function write(promise, reload) {
      return promise.then(function () { say(''); return reload(); }, function (err) {
        say(NOTICES.write);
        reload();
        throw err;
      });
    }
    function ignore() { /* the notice already says it */ }

    function saveCard(card, dates) {
      Object.assign(card, dates);
      render();
      return write(D.saveCardDates(t, card.id, dates), loadCards);
    }
    function saveEvent(e, when) {
      Object.assign(e, { allDay: when.allDay, start: when.start, end: when.end });
      render();
      return write(D.writeEvent('update', e.calendarId, e.id, when), loadAgenda);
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
        done = saveCard(raw, dates);
      } else {
        var zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        var was = { allDay: raw.allDay, start: raw.start, end: raw.end, timeZone: zone };
        var iso = function (day, min) { var d = M.dateOf(day); d.setMinutes(min); return d.toISOString(); };
        var allDay = next.startMin === null;
        back = function () { return saveEvent(raw, was); };
        done = saveEvent(raw, {
          allDay: allDay, timeZone: zone,
          start: allDay ? next.startDay : iso(next.startDay, next.startMin),
          end: allDay ? next.endDay : iso(next.endDay, next.endMin),
        });
      }
      offerUndo(item.kind === 'card' ? 'Tâche modifiée' : 'Événement modifié', back);
      done.catch(dropUndo);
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
    function offerUndo(text, back) {
      state.undo = back;
      toast.textContent = '';
      toast.appendChild(el('span', null, text));
      toast.appendChild(button('cal-link', 'Annuler', null, undo));
      toast.hidden = false;
      global.clearTimeout(toastTimer);
      toastTimer = global.setTimeout(function () { toast.hidden = true; }, 8000);
    }

    function removeEvent(item) {
      if (!global.confirm('Supprimer « ' + item.title + ' » de Google Agenda ?')) return;
      write(D.writeEvent('delete', item.raw.calendarId, item.raw.id), loadAgenda).catch(ignore);
    }

    function popup(day, startMin, item, range) {
      var ok = global.CalendarPopup.open({
        day: day, startMin: startMin, item: item, endDay: range && range.endDay, endMin: range && range.endMin,
        calendars: state.agenda.calendars, lists: state.lists,
        onSaveEvent: function (calendarId, id, event) {
          return write(D.writeEvent(id ? 'update' : 'create', calendarId, id, event), loadAgenda);
        },
        onSaveTask: function (listId, name, dates, desc) {
          return write(D.createCard(t, listId, name, dates, desc), loadCards);
        },
        onDelete: removeEvent,
      });
      if (ok === false) say('Ajoutez d’abord une liste, ou connectez Google Agenda.');
    }

    function openItem(item) {
      if (item.kind === 'card') {
        if (global.TaskFocus) global.TaskFocus.open({ t: t, cardId: item.raw.id, name: item.raw.name, onChange: loadCards });
      } else if (item.canEdit) {
        popup(item.startDay, null, item);
      } else if (item.raw.link) {
        global.open(item.raw.link, '_blank', 'noopener');
      }
    }

    function menu(item, point) {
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
          var id = item.raw.id;
          offerUndo('Carte archivée', function () { return write(D.unarchiveCard(t, id), loadCards); });
          write(D.archiveCard(t, id), loadCards).catch(dropUndo);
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
        D.disconnect().then(loadAgenda, function () { say(NOTICES.write); });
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
        maxLanes: Math.max(2, Math.floor((height / (days.length / 7) - 36) / LANE_PX)),
        open: openItem, menu: menu,
        create: function (day, min) { popup(day, min, null); },
        goDay: function (day) { go(day, 'day'); },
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

    function render() {
      renderTop();
      renderSide();
      renderStage();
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
