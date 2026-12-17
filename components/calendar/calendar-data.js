/*
 * Role: what the Calendar view reads and writes: Google events through /app/api/calendar (only in the open app,
 * where the Worker keeps the Google access) and the board's cards. Exposes window.CalendarData.
 */
(function (global) {
  'use strict';

  var PICK_KEY = 'tp-calendar-picked';
  var MODEL = global.CalendarModel;

  /** Google Agenda exists in the app itself, not inside Trello nor on the private boards. */
  function available() {
    return !!(global.__CALENDAR_API__ || (global.__WORK__ && global.__WORK__.app === 'app'));
  }

  function picked() {
    try {
      var v = JSON.parse(global.localStorage.getItem(PICK_KEY));
      return Array.isArray(v) ? v : null;
    } catch (e) {
      return null;
    }
  }
  function setPicked(ids) {
    try { global.localStorage.setItem(PICK_KEY, JSON.stringify(ids)); } catch (e) { /* storage off */ }
  }

  function api(path, body) {
    if (global.__CALENDAR_API__) return global.__CALENDAR_API__(path, body);
    var user = global.__WORK__ && global.__WORK__.user;
    var headers = user ? { 'x-account': encodeURIComponent(user.email) } : {};
    if (body) headers['content-type'] = 'application/json';
    return global.fetch('/app/api' + path, { method: body ? 'POST' : 'GET', headers: headers, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) throw new Error(data.error || 'http_' + res.status);
          return data;
        });
      });
  }

  function loadAgenda(days) {
    var off = { connected: false, configured: false, calendars: [], events: [] };
    if (!available()) return Promise.resolve(off);
    var q = '/calendar?from=' + encodeURIComponent(MODEL.dateOf(days[0]).toISOString())
      + '&to=' + encodeURIComponent(MODEL.dateOf(MODEL.addDays(days[days.length - 1], 1)).toISOString());
    var ids = picked();
    if (ids) q += '&calendars=' + encodeURIComponent(ids.join(','));
    return api(q);
  }

  function writeEvent(op, calendarId, id, event) {
    return api('/calendar/events', { op: op, calendarId: calendarId, id: id, event: event });
  }
  function disconnect() { return api('/calendar/disconnect', {}); }

  function loadCards(t) {
    return global.GanttTrello.loadBoard(t).then(function (board) {
      return { records: board.cards || [], lists: board.lists || [], settings: board.settings };
    });
  }

  function need(res) {
    if (res && res.ok === false) throw new Error(res.reason || 'trello_write');
    return res;
  }

  function saveCardDates(t, cardId, dates) {
    return global.GanttTrello.saveCardDates(t, cardId, dates).then(need);
  }

  function createCard(t, listId, name, dates, desc) {
    return global.TableTrello.createRow(t, name, listId).then(function (res) {
      var id = need(res).cardId;
      var more = desc ? global.PriorityTrello.restPutCard(t, id, { desc: desc }) : Promise.resolve();
      return more.then(function () { return saveCardDates(t, id, dates); }).catch(function (err) {
        err.created = true; // sending it all again would make a second card
        throw err;
      });
    });
  }

  function archiveCard(t, cardId) { return global.TableTrello.archiveCard(t, cardId); }
  function unarchiveCard(t, cardId) { return global.TableTrello.unarchiveCard(t, cardId); }

  global.CalendarData = {
    available: available, picked: picked, setPicked: setPicked,
    loadAgenda: loadAgenda, writeEvent: writeEvent, disconnect: disconnect,
    loadCards: loadCards, saveCardDates: saveCardDates, createCard: createCard,
    archiveCard: archiveCard, unarchiveCard: unarchiveCard,
  };
})(typeof window !== 'undefined' ? window : this);
