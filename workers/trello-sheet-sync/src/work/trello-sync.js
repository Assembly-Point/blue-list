// Optional two-way sync between a board of the open app (bluelist.io/app) and one Trello board.
//
// Three-way merge: for every linked list and card the link keeps the value both sides agreed on last time
// (`base`). A side that differs from it has changed; when both changed, the newer card wins. Nothing is ever
// deleted: a card deleted on one side is archived on the other. Priorities live in Power-Up data that Trello's
// REST API cannot write, so they are only copied from Trello when a card is first brought in.

import { LIMITS } from './native.js';
import { bucketsFromPluginData } from './model.js';

/** The public key of the Power-Up (trelloAppKey in blue-list.config.json; the browser gets it from brand.js). */
// configure:start trelloAppKey (generated from blue-list.config.json by `npm run configure`)
export const TRELLO_APP_KEY = 'e449f4c01b03a2501072808abe5611ab';
// configure:end
/** Trello calls that write (or re-check a card) in one run: a Worker may only make so many. The rest follow. */
export const MAX_CALLS = 30;

const CARD_FIELDS = 'name,desc,due,start,dueComplete,closed,idList,idLabels,dateLastActivity';
const FIELDS = ['name', 'desc', 'due', 'start', 'dueComplete', 'closed', 'idList', 'idLabels'];

/** Trello no longer accepts the token (revoked or expired): the board must be linked again. */
export class TrelloAccessError extends Error {}

export function trelloClient(token, { fetchImpl = fetch, base = 'https://api.trello.com', key = TRELLO_APP_KEY } = {}) {
  async function call(method, path, params = {}) {
    const query = new URLSearchParams({ ...params, key, token });
    const res = await fetchImpl(`${base}/1${path}?${query}`, { method, headers: { accept: 'application/json' } });
    if (res.status === 401) throw new TrelloAccessError('Trello refused the token');
    if (!res.ok) throw Object.assign(new Error(`Trello ${method} ${path} failed: ${res.status}`), { status: res.status });
    return res.json();
  }
  return { get: (p, q) => call('GET', p, q), post: (p, q) => call('POST', p, q), put: (p, q) => call('PUT', p, q), del: (p) => call('DELETE', p) };
}

export const emptyLink = (token, board = {}) => ({ token, boardId: board.id || '', boardName: board.name || '', lists: {}, labels: {}, cards: {}, syncedAt: '', error: '' });

const norm = (s) => String(s || '').trim().toLowerCase();
const iso = (v) => (v ? new Date(v).toISOString() : null);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const trelloValue = (v) => (v === null ? 'null' : Array.isArray(v) ? v.join(',') : String(v));
const trelloParams = (patch) => Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, trelloValue(v)]));

/** A card of either side as comparable values, list and labels named by their Trello ids. */
function remoteCard(card) {
  return { name: card.name, desc: card.desc || '', due: iso(card.due), start: iso(card.start), dueComplete: Boolean(card.dueComplete), closed: Boolean(card.closed), idList: card.idList, idLabels: [...(card.idLabels || [])].sort() };
}

/**
 * Runs one sync. `board` is the NativeBoard, `link` is changed in place (save it even when this throws, so a card
 * already created is not created twice). `flush` persists the local changes; it is called before every await that
 * follows one. Returns { more, buckets }: `buckets` holds the Trello priorities of the cards just brought in.
 */
export async function runTrelloSync({ board, link, client, flush = () => {}, now = new Date() }) {
  const state = board.state;
  const boardPath = `/boards/${link.boardId}`;
  let budget = MAX_CALLS;
  let more = false;
  const spend = () => {
    if (budget > 0) {
      budget -= 1;
      return true;
    }
    more = true;
    return false;
  };
  const local = (method, path, params) => {
    const out = board.rest(method, path, params);
    if (out.status >= 400) throw new Error(`Board ${method} ${path}: ${out.body}`);
    flush();
    return out.body;
  };

  const [remoteLists, remoteLabels, remoteCards] = [
    await client.get(`${boardPath}/lists`, { filter: 'all', fields: 'name,closed' }),
    await client.get(`${boardPath}/labels`, { limit: '1000', fields: 'name,color' }),
    await client.get(`${boardPath}/cards/all`, { fields: CARD_FIELDS }),
  ];

  await syncLists({ state, link, client, local, spend, remoteLists });
  await syncLabels({ state, link, client, local, spend, remoteLabels });

  const toRemoteList = (id) => link.lists[id] && link.lists[id].id;
  const toLocalList = (id) => Object.keys(link.lists).find((k) => link.lists[k].id === id);
  const toRemoteLabels = (ids) => ids.map((id) => link.labels[id]).filter(Boolean).sort();
  const toLocalLabels = (ids) => ids.map((id) => Object.keys(link.labels).find((k) => link.labels[k] === id)).filter(Boolean);
  const localValues = (card) => ({
    name: card.name, desc: card.desc || '', due: iso(card.due), start: iso(card.start), dueComplete: Boolean(card.dueComplete), closed: Boolean(card.closed),
    idList: toRemoteList(card.idList) || null, idLabels: toRemoteLabels(card.idLabels || []),
  });
  const applyLocal = (id, patch) => {
    const params = { ...patch };
    if (params.idList) params.idList = toLocalList(params.idList);
    if (!params.idList) delete params.idList;
    if (params.idLabels) params.idLabels = toLocalLabels(params.idLabels);
    local('PUT', `/cards/${id}`, params);
  };

  const remoteById = new Map(remoteCards.map((c) => [c.id, c]));

  // Linked cards.
  for (const [id, entry] of Object.entries(link.cards)) {
    const card = board.cardById(id);
    let remote = remoteById.get(entry.id);
    if (!remote) {
      // Not in the board read: it may only be beyond Trello's page size, so ask before believing it is gone.
      if (!spend()) continue;
      try {
        remote = await client.get(`/cards/${entry.id}`, { fields: CARD_FIELDS });
      } catch (err) {
        if (err.status !== 404) throw err;
        if (card && !card.closed) local('PUT', `/cards/${id}`, { closed: true });
        delete link.cards[id];
        continue;
      }
    }
    remoteById.delete(entry.id);
    if (!card) {
      if (!remote.closed) {
        if (!spend()) continue;
        await client.put(`/cards/${entry.id}`, { closed: 'true' });
      }
      delete link.cards[id];
      continue;
    }
    const mine = localValues(card);
    const theirs = remoteCard(remote);
    const localNewer = String(card.dateLastActivity || '') > String(iso(remote.dateLastActivity) || '');
    const push = {};
    const pull = {};
    const base = {};
    for (const field of FIELDS) {
      const was = entry.base[field];
      const a = mine[field];
      const b = theirs[field];
      base[field] = was;
      // Longer on Trello than the app can hold: leave both as they are rather than cut and send it back.
      if ((field === 'desc' && b.length > LIMITS.desc) || (field === 'name' && b.length > LIMITS.name)) continue;
      if (field === 'idList' && (!a || !toLocalList(b))) continue;
      if (same(a, b)) base[field] = a;
      else if (same(b, was) || (!same(a, was) && localNewer)) push[field] = a;
      else pull[field] = b;
    }
    if (Object.keys(pull).length) {
      applyLocal(id, pull);
      Object.assign(base, pull);
    }
    entry.base = base;
    if (Object.keys(push).length && spend()) {
      await client.put(`/cards/${entry.id}`, trelloParams(push));
      entry.base = { ...base, ...push };
    }
  }

  // Cards with no link yet: the same name in the same list is the same card (linking again never duplicates).
  const linked = new Set(Object.values(link.cards).map((e) => e.id));
  const unlinked = [...remoteById.values()].filter((c) => !c.closed && !linked.has(c.id));
  for (const card of state.cards.filter((c) => !c.closed && !link.cards[c.id])) {
    const mine = localValues(card);
    if (!mine.idList) continue;
    const at = unlinked.findIndex((c) => c.idList === mine.idList && norm(c.name) === norm(card.name));
    if (at >= 0) {
      const [remote] = unlinked.splice(at, 1);
      // The base is Trello's version, so whatever differs here is sent on the next run.
      link.cards[card.id] = { id: remote.id, base: remoteCard(remote) };
      more = true;
      continue;
    }
    if (!spend()) continue;
    const params = trelloParams(Object.fromEntries(Object.entries(mine).filter(([, v]) => v !== null && v !== '' && v !== false)));
    const created = await client.post('/cards', params);
    link.cards[card.id] = { id: created.id, base: mine };
  }

  const brought = new Map();
  for (const remote of unlinked) {
    const idList = toLocalList(remote.idList);
    if (!idList || state.cards.length >= LIMITS.cards) continue;
    const theirs = remoteCard(remote);
    const created = local('POST', '/cards', {
      idList, name: theirs.name.slice(0, LIMITS.name), desc: theirs.desc.slice(0, LIMITS.desc), due: theirs.due, start: theirs.start,
      dueComplete: theirs.dueComplete, idLabels: toLocalLabels(theirs.idLabels),
    });
    link.cards[created.id] = { id: remote.id, base: theirs };
    brought.set(remote.id, created.id);
  }

  const buckets = brought.size ? await priorities(client, boardPath, brought) : {};
  link.syncedAt = now.toISOString();
  return { more, buckets };
}

/** The Power-Up data of the cards just brought in, re-keyed to their ids here. */
async function priorities(client, boardPath, brought) {
  const cards = await client.get(`${boardPath}/cards`, { fields: 'name', pluginData: 'true' });
  const entries = [];
  for (const card of cards) {
    const id = brought.get(card.id);
    if (!id) continue;
    for (const entry of card.pluginData || []) if (entry.scope === 'card' && entry.access !== 'private') entries.push({ ...entry, idModel: id });
  }
  return bucketsFromPluginData(entries, { board: '', member: '' });
}

/** Lists: same three-way rule on the name and the archived state; a missing one is created on the other side. */
async function syncLists({ state, link, client, local, spend, remoteLists }) {
  const byId = new Map(remoteLists.map((l) => [l.id, l]));
  for (const [id, entry] of Object.entries(link.lists)) {
    const mine = state.lists.find((l) => l.id === id);
    const theirs = byId.get(entry.id);
    if (!mine || !theirs) {
      delete link.lists[id];
      continue;
    }
    const push = {};
    const pull = {};
    for (const field of ['name', 'closed']) {
      const a = field === 'closed' ? Boolean(mine.closed) : mine.name;
      const b = field === 'closed' ? Boolean(theirs.closed) : theirs.name;
      if (a === b) entry[field] = a;
      else if (b === entry[field]) push[field] = a;
      else pull[field] = b;
    }
    if (Object.keys(pull).length) {
      local('PUT', `/lists/${id}`, pull);
      Object.assign(entry, pull);
    }
    if (Object.keys(push).length && spend()) {
      await client.put(`/lists/${entry.id}`, trelloParams(push));
      Object.assign(entry, push);
    }
  }
  const taken = new Set(Object.values(link.lists).map((e) => e.id));
  const open = remoteLists.filter((l) => !l.closed && !taken.has(l.id));
  for (const list of state.lists.filter((l) => !l.closed && !link.lists[l.id])) {
    const at = open.findIndex((l) => norm(l.name) === norm(list.name));
    let match = at >= 0 ? open.splice(at, 1)[0] : null;
    if (!match) {
      if (!spend()) continue;
      match = await client.post('/lists', { name: list.name, idBoard: link.boardId, pos: 'bottom' });
    }
    link.lists[list.id] = { id: match.id, name: list.name, closed: false };
  }
  for (const list of open) {
    if (state.lists.length >= LIMITS.lists) break;
    const created = local('POST', '/lists', { name: list.name });
    link.lists[created.id] = { id: list.id, name: list.name, closed: false };
  }
}

/** Labels are only matched and created (by name and colour); renaming one makes a second one. */
async function syncLabels({ state, link, client, local, spend, remoteLabels }) {
  const key = (l) => `${norm(l.name)}|${l.color || ''}`;
  for (const [id, remoteId] of Object.entries(link.labels)) {
    if (!state.labels.some((l) => l.id === id) || !remoteLabels.some((l) => l.id === remoteId)) delete link.labels[id];
  }
  const taken = new Set(Object.values(link.labels));
  const free = remoteLabels.filter((l) => !taken.has(l.id));
  for (const label of state.labels.filter((l) => !link.labels[l.id])) {
    const at = free.findIndex((l) => key(l) === key(label));
    let match = at >= 0 ? free.splice(at, 1)[0] : null;
    if (!match) {
      if (!spend()) continue;
      match = await client.post(`/boards/${link.boardId}/labels`, { name: label.name || '', color: label.color || 'null' });
    }
    link.labels[label.id] = match.id;
  }
  for (const label of free) {
    // Trello boards come with unnamed colour labels: nothing to bring over.
    if (!label.name || state.labels.length >= LIMITS.labels) continue;
    const created = local('POST', '/labels', { name: label.name, color: label.color });
    link.labels[created.id] = label.id;
  }
}
