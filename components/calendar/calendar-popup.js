/*
 * Role: the Google Agenda style box to create an event or a task, and to edit an event.
 * Exposes window.CalendarPopup.open({ day, startMin, item, calendars, lists, onSaveEvent, onSaveTask, onDelete }).
 */
(function (global) {
  'use strict';

  var M = global.CalendarModel;
  var current = null;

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
  function row(iconName, content) {
    var r = el('div', 'cal-pop-row');
    r.appendChild(icon(iconName));
    var body = el('div', 'cal-pop-body');
    content.forEach(function (c) { body.appendChild(c); });
    r.appendChild(body);
    return r;
  }
  function input(type, value, placeholder, label) {
    var i = el(type === 'textarea' ? 'textarea' : 'input', 'cal-field');
    if (type !== 'textarea') i.type = type;
    i.value = value || '';
    if (placeholder) i.placeholder = placeholder;
    i.setAttribute('aria-label', label || placeholder);
    return i;
  }
  function select(options, value, label) {
    var s = el('select', 'cal-field');
    s.setAttribute('aria-label', label);
    options.forEach(function (o) {
      var opt = el('option', null, o.name);
      opt.value = o.id;
      s.appendChild(opt);
    });
    if (value) s.value = value;
    return s;
  }

  function close() {
    if (!current) return;
    document.removeEventListener('keydown', current.onKey, true);
    current.root.remove();
    clearInterval(current.tick);
    if (current.focus && current.focus.focus) current.focus.focus();
    current = null;
  }

  function open(o) {
    close();
    var item = o.item || null;
    var event = item && item.raw;
    var writable = (o.calendars || []).filter(function (c) { return c.canEdit; });
    var lists = o.lists || [];
    var kind = item || writable.length ? 'event' : 'task';
    if (!item && !writable.length && !lists.length) return false;

    var startDay = item ? item.startDay : o.day;
    var startMin = item ? item.startMin : o.startMin == null ? null : o.startMin;
    var endDay = item ? item.endDay : o.endDay || o.day;
    var endMin = item ? item.endMin : startMin == null ? null : Math.min(1439, o.endMin || startMin + 60);
    if (endMin === 1440) endMin = 1439;

    var root = el('div', 'cal-scrim');
    var box = el('form', 'cal-pop');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', item ? 'Modifier l’événement' : 'Nouvel événement');
    root.appendChild(box);

    var x = el('button', 'cal-icon-btn cal-pop-close');
    x.type = 'button';
    x.title = 'Fermer';
    x.appendChild(icon('x'));
    x.onclick = close;
    box.appendChild(x);

    var title = input('text', event ? event.title : '', 'Ajouter un titre');
    title.className = 'cal-pop-title';
    title.autocomplete = 'off';
    box.appendChild(title);

    var from = input('date', startDay, '', 'Date de début');
    var to = input('date', endDay, '', 'Date de fin');
    var fromTime = input('time', startMin == null ? '' : M.timeOf(startMin), '', 'Heure de début');
    var toTime = input('time', endMin == null ? '' : M.timeOf(endMin), '', 'Heure de fin');
    var addTime = el('button', 'cal-pill', 'Ajouter une heure');
    addTime.type = 'button';
    var dates = el('div', 'cal-pop-dates');
    var R = global.CalendarRelative;
    var relative = [
      R.wrap(from, function () { return R.dayText(from.value, new Date()); }),
      R.wrap(fromTime, function () { return R.timeText(from.value, fromTime.value, new Date()); }),
      R.wrap(to, function () { return R.dayText(to.value, new Date()); }),
      R.wrap(toTime, function () { return R.timeText(to.value, toTime.value, new Date()); }),
    ];
    function repaint() { relative.forEach(function (r) { r.paint(); }); }
    [relative[0].el, relative[1].el, el('span', null, '–'), relative[2].el, relative[3].el, addTime].forEach(function (n) { dates.appendChild(n); });
    var sep = dates.children[2];
    var where = input('text', event ? event.location : '', 'Ajouter un lieu');
    var desc = input('textarea', event ? event.description : '', 'Ajouter une description');
    var calendar = select(writable, event ? event.calendarId : (writable.filter(function (c) { return c.primary; })[0] || writable[0] || {}).id, 'Agenda');
    calendar.disabled = !!item;
    var list = select(lists, lists[0] && lists[0].id, 'Liste');

    var whereRow = row('map-pin', [where]);
    var calendarRow = row('calendar', [calendar]);
    var listRow = row('layout-kanban', [list]);
    var timed = startMin != null;

    function paint() {
      var task = kind === 'task';
      fromTime.hidden = !timed;
      toTime.hidden = !timed || task;
      addTime.hidden = timed;
      to.hidden = task;
      sep.hidden = task;
      whereRow.hidden = task;
      calendarRow.hidden = task;
      listRow.hidden = !task;
      repaint();
      tabs.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.kind === kind)); });
    }

    var tabs = [];
    if (!item && writable.length && lists.length) {
      var bar = el('div', 'cal-pop-tabs');
      [['event', 'Événement'], ['task', 'Tâche']].forEach(function (k) {
        var b = el('button', 'cal-tab', k[1]);
        b.type = 'button';
        b.dataset.kind = k[0];
        b.onclick = function () { kind = k[0]; paint(); };
        tabs.push(b);
        bar.appendChild(b);
      });
      box.appendChild(bar);
    }

    addTime.onclick = function () {
      timed = true;
      fromTime.value = fromTime.value || '09:00';
      toTime.value = toTime.value || '10:00';
      paint();
      fromTime.focus();
    };
    from.onchange = function () { if (to.value < from.value) to.value = from.value; };
    dates.addEventListener('change', repaint);
    var tick = setInterval(repaint, 15000);

    box.appendChild(row('clock', [dates]));
    box.appendChild(whereRow);
    box.appendChild(row('align-left', [desc]));
    box.appendChild(calendarRow);
    box.appendChild(listRow);

    var error = el('div', 'cal-pop-error');
    error.setAttribute('role', 'alert');
    box.appendChild(error);

    var foot = el('div', 'cal-pop-foot');
    if (item) {
      var del = el('button', 'cal-pill cal-pill--danger', 'Supprimer');
      del.type = 'button';
      del.onclick = function () { close(); o.onDelete(item); };
      foot.appendChild(del);
    }
    var save = el('button', 'cal-save', 'Enregistrer');
    save.type = 'submit';
    foot.appendChild(save);
    box.appendChild(foot);

    box.onsubmit = function (ev) {
      ev.preventDefault();
      var name = title.value.trim();
      var last = kind === 'task' ? from.value : to.value;
      var withTime = timed && !!fromTime.value;
      var start = withTime ? new Date(from.value + 'T' + fromTime.value) : null;
      var end = withTime ? new Date(last + 'T' + (toTime.value || fromTime.value)) : null;
      if (!from.value || !last || last < from.value || (withTime && kind === 'event' && end < start)) {
        error.textContent = 'La fin doit suivre le début.';
        return;
      }
      var done;
      save.disabled = true;
      error.textContent = '';
      if (kind === 'task') {
        if (!name) {
          save.disabled = false;
          title.focus();
          return;
        }
        done = o.onSaveTask(list.value, name, { dueDate: from.value, dueTime: withTime ? fromTime.value : '' }, desc.value.trim());
      } else {
        done = o.onSaveEvent(calendar.value, item && event.id, {
          title: name, location: where.value.trim(), description: desc.value,
          allDay: !withTime,
          start: withTime ? start.toISOString() : from.value,
          end: withTime ? end.toISOString() : last,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
      }
      done.then(close, function () {
        save.disabled = false;
        error.textContent = 'L’enregistrement a échoué. Réessayez.';
      });
    };

    root.addEventListener('pointerdown', function (ev) { if (ev.target === root) close(); });
    function onKey(ev) {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        close();
      }
    }
    current = { root: root, onKey: onKey, focus: document.activeElement, tick: tick };
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(root);
    paint();
    title.focus();
    return true;
  }

  global.CalendarPopup = { open: open, close: close };
})(typeof window !== 'undefined' ? window : this);
