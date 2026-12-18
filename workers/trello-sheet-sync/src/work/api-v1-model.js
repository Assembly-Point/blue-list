// Pure logic of the public API (/<app>/api/v1, see api-v1.js): how a card is shown to an outside client such as a
// ChatGPT Action, how a client's change is turned into a Trello-shaped card update, and the API key format.
// No network and no Durable Object here, so it is unit tested directly (test/work-api-v1.test.js).

import { statutLabelForList } from '../statut.js';

/** A description longer than this is cut in task lists (the full text is in GET /tasks/{id}). */
export const LIST_DESC_CHARS = 280;
/** The most tasks one list call returns. */
export const MAX_LIMIT = 200;

const KEY_PREFIX = 'bl';

/**
 * A key is `bl_<app>_<account>_<secret>`. The account part says which store to open (the open app keeps one per
 * Google account), so no global index is needed; only a hash of the secret is stored.
 */
export function formatKey(app, account, secret) {
  return `${KEY_PREFIX}_${app}_${account}_${secret}`;
}

/** Splits a key into its parts, or null when it is not one of ours. */
export function parseKey(raw) {
  const match = /^bl_(work|life|app)_([A-Za-z0-9-]{1,64})_([A-Za-z0-9]{32,128})$/.exec(String(raw || '').trim());
  if (!match) return null;
  return { app: match[1], account: match[2], secret: match[3] };
}

/** The account part of a key: the Google id for the open app (letters and digits only), a fixed word otherwise. */
export function accountPart(app, user) {
  if (app !== 'app') return 'main';
  return String((user && user.sub) || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 64);
}

/** The bearer token of a request, from `Authorization: Bearer <key>` (or `x-api-key`, for clients without Bearer). */
export function bearerOf(request) {
  const auth = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (match) return match[1].trim();
  return (request.headers.get('x-api-key') || '').trim();
}

const clip = (text, max) => {
  const s = String(text || '');
  return s.length > max ? `${s.slice(0, max)}…` : s;
};

/** Done means the card's due is ticked, or it sits in a list whose status is Terminé or Annulé. */
function isDone(card, listName) {
  if (card.dueComplete) return true;
  const status = statutLabelForList(listName || '');
  return /Terminé|Annulé/.test(status);
}

/**
 * One task as the API shows it. `full` adds the whole description and the Blue List data of the card
 * (priority inputs, completion, project...), which only GET /tasks/{id} returns.
 */
export function taskView(snap, card, { full = false, pluginData = null } = {}) {
  const list = snap.lists.find((l) => l.id === card.idList) || null;
  const labels = snap.labels.filter((l) => (card.idLabels || []).includes(l.id)).map((l) => l.name || l.color || '');
  const members = snap.members.filter((m) => (card.idMembers || []).includes(m.id)).map((m) => m.fullName || m.username || '');
  const view = {
    id: card.id,
    name: String(card.name || ''),
    description: full ? String(card.desc || '') : clip(card.desc, LIST_DESC_CHARS),
    list: list ? list.name : '',
    listId: card.idList || '',
    status: list ? statutLabelForList(list.name) : '',
    done: isDone(card, list && list.name),
    archived: !!card.closed,
    due: card.due || null,
    start: card.start || null,
    labels: labels.filter(Boolean),
    members: members.filter(Boolean),
    updatedAt: card.dateLastActivity || null,
  };
  if (card.shortUrl) view.url = card.shortUrl;
  if (full && pluginData && Object.keys(pluginData).length) view.blueList = pluginData;
  return view;
}

/** The board as the API shows it: lists in order, label names and how many open tasks each list holds. */
export function boardView(snap) {
  const counts = new Map();
  for (const card of snap.cards) counts.set(card.idList, (counts.get(card.idList) || 0) + 1);
  return {
    id: snap.board.id || '',
    name: snap.board.name || '',
    lists: snap.lists.map((l) => ({ id: l.id, name: l.name, status: statutLabelForList(l.name), openTasks: counts.get(l.id) || 0 })),
    labels: snap.labels.map((l) => l.name || l.color || '').filter(Boolean),
    members: snap.members.map((m) => m.fullName || m.username || '').filter(Boolean),
  };
}

const fold = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** A list named or given by id; names match without case or accents ("termine" finds "Terminé"). */
export function findList(snap, wanted) {
  if (wanted == null || wanted === '') return null;
  const byId = snap.lists.find((l) => l.id === wanted);
  if (byId) return byId;
  const key = fold(wanted);
  return snap.lists.find((l) => fold(l.name) === key) || snap.lists.find((l) => fold(l.name).includes(key)) || null;
}

/** Where a new task goes when the client names no list: the Inbox if there is one, else the first list. */
export function defaultList(snap) {
  return snap.lists.find((l) => /^(inbox|boîte de réception|capture)$/i.test(String(l.name).trim())) || snap.lists[0] || null;
}

/** Filters and sorts the open tasks for GET /tasks. */
export function filterTasks(snap, { q, list, label, done, limit } = {}) {
  let cards = snap.cards.slice();
  if (list) {
    const wanted = findList(snap, list);
    cards = wanted ? cards.filter((c) => c.idList === wanted.id) : [];
  }
  if (label) {
    const key = fold(label);
    const ids = snap.labels.filter((l) => fold(l.name) === key).map((l) => l.id);
    cards = cards.filter((c) => (c.idLabels || []).some((id) => ids.includes(id)));
  }
  if (q) {
    const words = fold(q).split(/\s+/).filter(Boolean);
    cards = cards.filter((c) => {
      const text = fold(`${c.name} ${c.desc}`);
      return words.every((w) => text.includes(w));
    });
  }
  let tasks = cards.map((c) => taskView(snap, c));
  if (done === 'false' || done === false) tasks = tasks.filter((t) => !t.done);
  if (done === 'true' || done === true) tasks = tasks.filter((t) => t.done);
  // Soonest due first, then the rest by most recent activity.
  tasks.sort((a, b) => {
    const da = a.due ? Date.parse(a.due) : Infinity;
    const db = b.due ? Date.parse(b.due) : Infinity;
    if (da !== db) return da < db ? -1 : 1;
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
  });
  const n = Math.floor(Number(limit));
  const max = Number.isFinite(n) && n > 0 ? Math.min(MAX_LIMIT, n) : 50;
  return { total: tasks.length, tasks: tasks.slice(0, max) };
}

/** A date the client sent: ISO text, a plain YYYY-MM-DD (noon UTC so it stays that day), or null to clear. */
function dateParam(value) {
  if (value === null || value === '') return { value: null };
  const text = String(value).trim();
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T12:00:00.000Z` : text;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return { error: `not a date: ${text}` };
  return { value: new Date(ms).toISOString() };
}

/**
 * Turns the JSON a client sent (create or update) into Trello card parameters.
 * Returns { params, warnings } or { error }. `card` is the current card on update (for appendNote and labels).
 */
export function cardParams(snap, body, { card = null, creating = false } = {}) {
  const input = body && typeof body === 'object' ? body : {};
  const params = {};
  const warnings = [];
  if ('name' in input) {
    const name = String(input.name || '').trim();
    if (!name) return { error: 'name must not be empty' };
    params.name = name.slice(0, 1024);
  } else if (creating) return { error: 'name is required' };

  if ('description' in input) params.desc = String(input.description || '');
  if (input.appendNote) {
    const base = 'desc' in params ? params.desc : String((card && card.desc) || '');
    params.desc = `${base}${base ? '\n\n' : ''}${String(input.appendNote)}`;
  }
  if ('desc' in params && params.desc.length > 16384) return { error: 'description is longer than 16384 characters' };

  if ('list' in input && input.list != null && input.list !== '') {
    const list = findList(snap, input.list);
    if (!list) return { error: `no list named "${input.list}" (lists: ${snap.lists.map((l) => l.name).join(', ')})` };
    params.idList = list.id;
  } else if (creating) {
    const list = defaultList(snap);
    if (!list) return { error: 'the board has no list' };
    params.idList = list.id;
  }

  for (const key of ['due', 'start']) {
    if (!(key in input)) continue;
    const parsed = dateParam(input[key]);
    if (parsed.error) return { error: `${key}: ${parsed.error}` };
    params[key] = parsed.value;
  }
  if ('done' in input) params.dueComplete = !!input.done;
  if ('archived' in input) params.closed = !!input.archived;

  if (Array.isArray(input.labels) || Array.isArray(input.addLabels) || Array.isArray(input.removeLabels)) {
    const byName = new Map(snap.labels.filter((l) => l.name).map((l) => [fold(l.name), l.id]));
    const idsOf = (names) =>
      (names || []).flatMap((name) => {
        const id = byName.get(fold(name));
        if (!id) warnings.push(`unknown label "${name}" (labels: ${[...snap.labels].map((l) => l.name).filter(Boolean).join(', ')})`);
        return id ? [id] : [];
      });
    let ids = Array.isArray(input.labels) ? idsOf(input.labels) : ((card && card.idLabels) || []).slice();
    for (const id of idsOf(input.addLabels)) if (!ids.includes(id)) ids.push(id);
    const removed = idsOf(input.removeLabels);
    ids = ids.filter((id) => !removed.includes(id));
    params.idLabels = ids.join(',');
  }
  if (creating) params.pos = input.top ? 'top' : 'bottom';
  else if ('top' in input && input.top) params.pos = 'top';
  return { params, warnings };
}
