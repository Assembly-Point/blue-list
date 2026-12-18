// Google Agenda: the calls the Calendar view needs. Plain functions (no Durable Object), so tests can pass a fake fetch.

import { GoogleAccessError } from './google.js';

const API = 'https://www.googleapis.com/calendar/v3';
export const CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
];
const DEFAULT_COLOR = '#039be5';
const enc = encodeURIComponent;

async function call(token, path, { method = 'GET', body, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (res.status === 401) throw new GoogleAccessError('Calendar refused the saved access');
  // 410: the event is already gone, which is what a delete wanted.
  if (method === 'DELETE' && (res.ok || res.status === 410)) return null;
  if (!res.ok) throw new Error(res.status === 403 ? 'calendar_forbidden' : res.status === 404 || res.status === 410 ? 'event_missing' : `calendar_${res.status}`);
  return res.json();
}

export async function listCalendars(token, fetchImpl = fetch) {
  const data = await call(token, '/users/me/calendarList?maxResults=250', { fetchImpl });
  return (data.items || []).map((c) => ({
    id: c.id,
    name: c.summaryOverride || c.summary || c.id,
    color: c.backgroundColor || DEFAULT_COLOR,
    primary: Boolean(c.primary),
    selected: Boolean(c.selected || c.primary),
    canEdit: c.accessRole === 'owner' || c.accessRole === 'writer',
  }));
}

const dayShift = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Google's event as the view uses it. All-day ends are inclusive here (Google's are the day after). */
export function toEvent(item, calendar) {
  const allDay = Boolean(item.start && item.start.date);
  return {
    id: item.id,
    calendarId: calendar.id,
    title: item.summary || '',
    allDay,
    start: allDay ? item.start.date : (item.start && item.start.dateTime) || '',
    end: allDay ? dayShift((item.end && item.end.date) || dayShift(item.start.date, 1), -1) : (item.end && item.end.dateTime) || '',
    location: item.location || '',
    description: item.description || '',
    color: calendar.color,
    canEdit: calendar.canEdit,
    link: item.htmlLink || '',
  };
}

/** The view's event as Google expects it. Throws `bad_event` for dates that cannot be saved. */
export function toGoogleEvent(input, { patch = false } = {}) {
  const body = {};
  if (input.title !== undefined) body.summary = String(input.title).slice(0, 1024);
  if (input.location !== undefined) body.location = String(input.location).slice(0, 1024);
  if (input.description !== undefined) body.description = String(input.description).slice(0, 8000);
  if (input.start === undefined && patch) return body;
  const allDay = Boolean(input.allDay);
  const valid = allDay ? (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) : (v) => !Number.isNaN(Date.parse(v));
  const { start, end } = input;
  if (!valid(start) || !valid(end) || Date.parse(end) < Date.parse(start)) throw new Error('bad_event');
  const zone = input.timeZone ? { timeZone: String(input.timeZone) } : {};
  // A PATCH merges: the unused of date / dateTime must be cleared, or an event cannot change between the two.
  body.start = allDay ? { date: start, ...(patch ? { dateTime: null } : {}) } : { dateTime: start, ...zone, ...(patch ? { date: null } : {}) };
  body.end = allDay ? { date: dayShift(end, 1), ...(patch ? { dateTime: null } : {}) } : { dateTime: end, ...zone, ...(patch ? { date: null } : {}) };
  return body;
}

/** Every calendar, and the events of the chosen ones between two instants (ISO). */
export async function readAgenda(token, { from, to, ids }, fetchImpl = fetch) {
  const calendars = await listCalendars(token, fetchImpl);
  const wanted = calendars.filter((c) => (ids ? ids.includes(c.id) : c.selected)).slice(0, 20);
  const query = `singleEvents=true&orderBy=startTime&maxResults=500&timeMin=${enc(from)}&timeMax=${enc(to)}`;
  const lists = await Promise.all(wanted.map(async (calendar) => {
    try {
      const data = await call(token, `/calendars/${enc(calendar.id)}/events?${query}`, { fetchImpl });
      return (data.items || []).filter((i) => i.status !== 'cancelled' && i.start).map((i) => toEvent(i, calendar));
    } catch (err) {
      if (err instanceof GoogleAccessError) throw err;
      return []; // one calendar that cannot be read must not blank the others
    }
  }));
  return { calendars: calendars.map((c) => ({ ...c, shown: wanted.some((w) => w.id === c.id) })), events: lists.flat() };
}

/** Creates, changes or deletes one event. */
export async function writeEvent(token, { op, calendarId, id, event }, fetchImpl = fetch) {
  if (!calendarId || (op !== 'create' && !id)) throw new Error('bad_event');
  const base = `/calendars/${enc(calendarId)}/events`;
  if (op === 'delete') return call(token, `${base}/${enc(id)}`, { method: 'DELETE', fetchImpl });
  if (op === 'create') return call(token, base, { method: 'POST', body: toGoogleEvent(event || {}), fetchImpl });
  if (op === 'update') return call(token, `${base}/${enc(id)}`, { method: 'PATCH', body: toGoogleEvent(event || {}, { patch: true }), fetchImpl });
  throw new Error('bad_event');
}
