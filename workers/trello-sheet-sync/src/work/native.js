// The board of the standalone app (https://bluelist.io/app), kept by Blue List itself instead of Trello.
//
// The views were written against Trello: they read the board through t.board / t.lists / t.cards and write
// cards through the Trello REST API (/1/cards/..., /1/lists/..., /1/labels/...). Rather than rewrite them,
// this module answers the same calls from a small board of our own, so the views run unchanged.
// It is the production sibling of e2e/fake-trello/model.js (same routes, same shapes) with three additions:
// ids that cannot collide, limits that bound what one account can store, and a state that serialises to
// plain JSON so the Durable Object can keep it.
//
// Pure logic: no network, no Durable Object, no clock except through the `now` argument. Tested in
// test/app-native.test.js.

/** What one account may hold. Generous for real use, small enough that a script cannot fill the storage. */
export const LIMITS = { cards: 5000, lists: 60, labels: 200, customFields: 60, attachments: 2000, name: 1024, desc: 16384 };

/** Trello answers pos: 'top' and 'bottom'; positions are plain numbers that sort ascending. */
const POS_STEP = 65536;

const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

/** A random id that is unique across accounts, in the 24 hex characters Trello uses. */
export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * A card id the way Trello makes one: the first 8 hex digits are the creation time in seconds, so Statistics can
 * tell when a card was made. `at` (ms) is clamped to between 2011 and now; the demo seed uses it to spread cards over time.
 */
export function newCardId(at) {
  const t = Number(at);
  const ms = Math.min(Date.now(), Math.max(Date.UTC(2011, 0, 1), Number.isFinite(t) && t > 0 ? t : Date.now()));
  return Math.floor(ms / 1000).toString(16).padStart(8, '0') + newId().slice(8);
}

/**
 * The ids that tie an account to its data: the member id and the board id derive from Google's account id
 * (`sub`), so they are stable between sessions and the Power-Up data buckets (board:<id>, member:<id>) line up.
 */
export function identityOf(user) {
  const stem = String(user.sub || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 24) || 'anonymous';
  return { memberId: `u${stem}`, boardId: `b${stem}` };
}

/**
 * What a new account starts with: an Inbox (the Dashboard recognises it by name as the triage list, so capturing
 * a task works at once), three working lists and a first card, so the views are not empty.
 */
export function starterState(user, now = new Date()) {
  const { memberId, boardId } = identityOf(user);
  const email = String(user.email || '');
  const fullName = user.name || email.split('@')[0] || 'Moi';
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('');
  const lists = [
    { id: newId(), name: 'Inbox', pos: 500, closed: false },
    { id: newId(), name: 'À faire', pos: 1000, closed: false },
    { id: newId(), name: 'En cours', pos: 2000, closed: false },
    { id: newId(), name: 'Terminé', pos: 3000, closed: false },
  ];
  const welcome = {
    id: newCardId(now.getTime()),
    idShort: 1,
    name: 'Bienvenue dans Blue List',
    desc: 'Ajoutez vos tâches, classez-les par urgence, impact et facilité, puis choisissez quoi faire en premier.',
    idList: lists[0].id,
    pos: POS_STEP,
    closed: false,
    due: null,
    start: null,
    dueComplete: false,
    idMembers: [memberId],
    idLabels: [],
    customFieldItems: [],
    dateLastActivity: now.toISOString(),
  };
  return {
    board: { id: boardId, name: 'Mes tâches', desc: '', closed: false, url: '', shortUrl: '' },
    members: [{ id: memberId, fullName, username: (email.split('@')[0] || 'moi').toLowerCase(), initials: initials || 'M', avatarUrl: user.picture || null }],
    labels: [],
    lists,
    cards: [welcome],
    customFields: [],
    attachments: [],
    nextShort: 2,
  };
}

/** A state read back from storage, with every collection present (an older or partial state never crashes a view). */
export function normalizeState(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    board: s.board || { id: 'b', name: 'Mes tâches', desc: '', closed: false, url: '', shortUrl: '' },
    members: Array.isArray(s.members) ? s.members : [],
    labels: Array.isArray(s.labels) ? s.labels : [],
    lists: Array.isArray(s.lists) ? s.lists : [],
    cards: Array.isArray(s.cards) ? s.cards : [],
    customFields: Array.isArray(s.customFields) ? s.customFields : [],
    attachments: Array.isArray(s.attachments) ? s.attachments : [],
    nextShort: Number(s.nextShort) > 0 ? Number(s.nextShort) : 1,
  };
}

const truthy = (value) => value === true || value === 'true';

/** Trello sends ids as a comma separated string in form bodies and as an array in JSON ones. */
const idList = (value) => (Array.isArray(value) ? value : String(value == null ? '' : value).split(',')).map(String).filter(Boolean);

function isoOrNull(value) {
  if (value === null || value === undefined || value === '' || value === 'null') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export class NativeBoard {
  constructor(state, { appPrefix = '/app' } = {}) {
    this.state = normalizeState(state);
    this.appPrefix = appPrefix;
    /** Ids of the cards written by the last operation, so the store rewrites only those rows. */
    this.touched = new Set();
    this.metaChanged = false;
    this.removedCards = new Set();
  }

  /** The member who owns this board (there is exactly one: the signed-in account). */
  me() {
    return this.state.members[0] || { id: 'me', fullName: 'Moi' };
  }

  cardById(id) {
    return this.state.cards.find((card) => card.id === id) || null;
  }

  listById(id) {
    return this.state.lists.find((list) => list.id === id) || null;
  }

  /** The board in one object, shaped like Trello's GET /boards/{id}?members=all&lists=open&cards=open... */
  snapshot() {
    const { state } = this;
    return {
      ...state.board,
      members: clone(state.members),
      labels: clone(state.labels),
      customFields: clone(state.customFields),
      lists: state.lists.filter((list) => !list.closed).map(clone),
      cards: state.cards.filter((card) => !card.closed).map((card) => this.cardForSnapshot(card)),
    };
  }

  /** A card as Trello returns it from a board read: scalar fields, badges and short links, no joined members. */
  cardForSnapshot(card) {
    const attachments = this.state.attachments.filter((a) => a.cardId === card.id).length;
    return {
      ...clone(card),
      shortLink: card.id,
      url: `${this.appPrefix}/popup?__card=${card.id}`,
      shortUrl: `${this.appPrefix}/popup?__card=${card.id}`,
      badges: { due: card.due, dueComplete: card.dueComplete, comments: 0, attachments },
      cover: null,
    };
  }

  /** The same card for a REST answer (joined with its members and labels, like GET /cards/{id}). */
  cardView(card, fields) {
    const { state } = this;
    const full = {
      ...this.cardForSnapshot(card),
      idBoard: state.board.id,
      members: state.members.filter((m) => card.idMembers.includes(m.id)).map(clone),
      labels: state.labels.filter((l) => card.idLabels.includes(l.id)).map(clone),
    };
    if (!fields || !fields.length) return full;
    const out = { id: card.id };
    for (const field of fields) if (field in full) out[field] = clone(full[field]);
    return out;
  }

  /** The list of cards for the next position at the top or bottom of a list. */
  nextPos(listId, where) {
    const positions = this.state.cards.filter((c) => c.idList === listId && !c.closed).map((c) => c.pos);
    if (where === 'top') return (positions.length ? Math.min(...positions) : POS_STEP) / 2;
    return (positions.length ? Math.max(...positions) : 0) + POS_STEP;
  }

  touch(card) {
    this.touched.add(card.id);
  }

  /** Copies the fields a REST body may set onto a card. Returns an error message, or null. */
  applyCard(card, params) {
    for (const key of ['name', 'desc', 'idList']) if (params[key] !== undefined && params[key] !== null) card[key] = String(params[key]);
    if (card.name.length > LIMITS.name) return 'invalid value for name';
    if (card.desc.length > LIMITS.desc) return 'invalid value for desc';
    if ('closed' in params) card.closed = truthy(params.closed);
    if ('dueComplete' in params) card.dueComplete = truthy(params.dueComplete);
    for (const key of ['due', 'start']) {
      if (!(key in params)) continue;
      const value = isoOrNull(params[key]);
      if (value === undefined) return `invalid value for ${key}`;
      card[key] = value;
    }
    if ('pos' in params) {
      if (params.pos === 'top' || params.pos === 'bottom') card.pos = this.nextPos(card.idList, params.pos);
      else if (Number.isFinite(Number(params.pos))) card.pos = Number(params.pos);
    }
    if ('idMembers' in params) card.idMembers = idList(params.idMembers);
    if ('idLabels' in params) card.idLabels = idList(params.idLabels);
    card.dateLastActivity = new Date().toISOString();
    this.touch(card);
    return null;
  }

  /**
   * One Trello REST call. `pathname` starts after /1 (for example "/cards/abc"); `params` is the query merged
   * with the body. Returns { status, body } like the Trello API, so the views see what they always saw.
   */
  rest(method, pathname, params = {}) {
    const reply = (status, body) => ({ status, body });
    const q = params;
    const fields = q.fields ? String(q.fields).split(',').filter(Boolean) : null;
    const seg = String(pathname).replace(/^\/+|\/+$/g, '').split('/');
    const { state } = this;

    if (seg[0] === 'boards' && seg.length === 2 && method === 'GET') return reply(200, pick(state.board, fields));
    if (seg[0] === 'boards' && seg[2] === 'cards' && method === 'GET') {
      const which = seg[3] || q.filter || 'open';
      const cards = state.cards.filter((c) => (which === 'all' ? true : which === 'closed' ? c.closed : !c.closed));
      return reply(200, cards.map((card) => this.cardView(card, fields)));
    }
    if (seg[0] === 'boards' && seg[2] === 'lists' && method === 'GET') {
      const filter = seg[3] || q.filter || 'open';
      return reply(200, state.lists.filter((l) => (filter === 'all' ? true : filter === 'closed' ? l.closed : !l.closed)).map((l) => pick(l, fields)));
    }
    if (seg[0] === 'boards' && seg[2] === 'labels' && method === 'GET') return reply(200, clone(state.labels));
    if (seg[0] === 'boards' && seg[2] === 'members' && method === 'GET') return reply(200, clone(state.members));
    if (seg[0] === 'boards' && seg[2] === 'customFields' && method === 'GET') return reply(200, clone(state.customFields));

    if (seg[0] === 'members' && seg.length === 2 && method === 'GET') {
      const member = seg[1] === 'me' ? this.me() : state.members.find((m) => m.id === seg[1] || m.username === seg[1]);
      return member ? reply(200, pick(member, fields)) : reply(404, 'member not found');
    }

    if (seg[0] === 'lists') return this.restList(method, seg, q, reply);
    if (seg[0] === 'cards') return this.restCard(method, seg, q, reply);
    if (seg[0] === 'labels') return this.restLabel(method, seg, q, reply);

    if (seg[0] === 'customFields' && seg.length === 1 && method === 'POST') {
      if (state.customFields.length >= LIMITS.customFields) return reply(400, 'too many custom fields');
      const field = { id: newId(), idModel: state.board.id, modelType: 'board', name: String(q.name || ''), type: String(q.type || 'text'), pos: state.customFields.length + 1 };
      state.customFields.push(field);
      this.metaChanged = true;
      return reply(200, clone(field));
    }
    if (seg[0] === 'actions') return reply(200, []);
    return reply(404, `Not implemented: ${method} /${seg.join('/')}`);
  }

  restList(method, seg, q, reply) {
    const { state } = this;
    if (seg.length === 1 && method === 'POST') {
      if (state.lists.length >= LIMITS.lists) return reply(400, 'too many lists');
      const last = state.lists.length ? Math.max(...state.lists.map((l) => l.pos)) : 0;
      const list = { id: newId(), name: String(q.name || '').slice(0, LIMITS.name), pos: q.pos === 'top' ? 0.5 : last + 1000, closed: false };
      state.lists.push(list);
      this.metaChanged = true;
      return reply(200, clone(list));
    }
    const list = this.listById(seg[1]);
    if (!list) return reply(404, 'list not found');
    if (seg.length === 2 && method === 'PUT') {
      if (q.name != null) list.name = String(q.name).slice(0, LIMITS.name);
      if (q.pos != null) {
        if (q.pos === 'top') list.pos = 0.5;
        else if (q.pos === 'bottom') list.pos = Math.max(...state.lists.map((l) => l.pos)) + 1000;
        else if (Number.isFinite(Number(q.pos))) list.pos = Number(q.pos);
      }
      if (q.closed != null) list.closed = truthy(q.closed);
      this.metaChanged = true;
      return reply(200, clone(list));
    }
    if (seg[2] === 'cards' && method === 'GET') return reply(200, state.cards.filter((c) => c.idList === list.id && !c.closed).map((c) => this.cardView(c)));
    return reply(404, `Not implemented: ${method} /${seg.join('/')}`);
  }

  restLabel(method, seg, q, reply) {
    const { state } = this;
    if (seg.length === 1 && method === 'POST') {
      if (state.labels.length >= LIMITS.labels) return reply(400, 'too many labels');
      const label = { id: newId(), name: String(q.name || '').slice(0, LIMITS.name), color: q.color || null };
      state.labels.push(label);
      this.metaChanged = true;
      return reply(200, clone(label));
    }
    const label = state.labels.find((l) => l.id === seg[1]);
    if (!label) return reply(404, 'label not found');
    if (method === 'PUT') {
      if (q.name != null) label.name = String(q.name).slice(0, LIMITS.name);
      if (q.color != null) label.color = q.color;
      this.metaChanged = true;
      return reply(200, clone(label));
    }
    if (method === 'DELETE') {
      state.labels.splice(state.labels.indexOf(label), 1);
      for (const card of state.cards) {
        if (!card.idLabels.includes(label.id)) continue;
        card.idLabels = card.idLabels.filter((id) => id !== label.id);
        this.touch(card);
      }
      this.metaChanged = true;
      return reply(200, {});
    }
    return reply(404, `Not implemented: ${method} /${seg.join('/')}`);
  }

  restCard(method, seg, q, reply) {
    const { state } = this;
    if (seg.length === 1 && method === 'POST') {
      if (state.cards.length >= LIMITS.cards) return reply(400, 'too many cards');
      if (!this.listById(q.idList)) return reply(400, 'invalid value for idList');
      const card = { id: newCardId(q._createdAt), idShort: state.nextShort, name: '', desc: '', idList: q.idList, pos: 0, closed: false, due: null, start: null, dueComplete: false, idMembers: [], idLabels: [], customFieldItems: [], dateLastActivity: '' };
      const error = this.applyCard(card, { pos: 'bottom', ...q });
      if (error) return reply(400, error);
      state.nextShort += 1;
      state.cards.push(card);
      this.metaChanged = true;
      return reply(200, this.cardView(card));
    }
    const card = this.cardById(seg[1]);
    if (!card) return reply(404, 'The requested resource was not found.');
    const sub = seg[2];

    if (seg.length === 2) {
      if (method === 'GET') return reply(200, this.cardView(card, q.fields ? String(q.fields).split(',').filter(Boolean) : null));
      if (method === 'PUT') {
        if (q.idList != null && !this.listById(q.idList)) return reply(400, 'invalid value for idList');
        const error = this.applyCard(card, q);
        return error ? reply(400, error) : reply(200, this.cardView(card));
      }
      if (method === 'DELETE') {
        state.cards.splice(state.cards.indexOf(card), 1);
        state.attachments = state.attachments.filter((a) => a.cardId !== card.id);
        this.removedCards.add(card.id);
        this.touched.delete(card.id);
        this.metaChanged = true;
        return reply(200, {});
      }
    }
    for (const [segment, field] of [['idLabels', 'idLabels'], ['idMembers', 'idMembers']]) {
      if (sub !== segment) continue;
      if (method === 'POST') {
        if (q.value && !card[field].includes(q.value)) card[field].push(String(q.value));
        this.touch(card);
        return reply(200, clone(card[field]));
      }
      if (method === 'DELETE') {
        card[field] = card[field].filter((id) => id !== seg[3]);
        this.touch(card);
        return reply(200, {});
      }
    }
    if (sub === 'attachments' && method === 'POST') {
      if (state.attachments.length >= LIMITS.attachments) return reply(400, 'too many attachments');
      const attachment = { id: newId(), cardId: card.id, name: String(q.name || 'fichier').slice(0, LIMITS.name), url: String(q.url || '') };
      state.attachments.push(attachment);
      this.metaChanged = true;
      return reply(200, clone(attachment));
    }
    if (sub === 'attachments' && method === 'GET') return reply(200, state.attachments.filter((a) => a.cardId === card.id).map(clone));
    if (sub === 'actions' && method === 'GET') return reply(200, []);
    if (sub === 'customField' && seg[4] === 'item' && method === 'PUT') {
      card.customFieldItems = (card.customFieldItems || []).filter((item) => item.idCustomField !== seg[3]);
      if (q.value) card.customFieldItems.push({ id: newId(), idCustomField: seg[3], value: q.value });
      this.touch(card);
      return reply(200, {});
    }
    return reply(404, `Not implemented: ${method} /${seg.join('/')}`);
  }

  /** What the store must persist after an operation, then forgets it. */
  takeChanges() {
    const changes = { meta: this.metaChanged, cards: [...this.touched].map((id) => this.cardById(id)).filter(Boolean), removed: [...this.removedCards] };
    this.touched.clear();
    this.removedCards.clear();
    this.metaChanged = false;
    return changes;
  }
}

/** The fields asked for, plus the id (Trello always returns it). */
function pick(object, fields) {
  if (!fields || !fields.length) return clone(object);
  const out = {};
  for (const field of fields) if (object && field in object) out[field] = clone(object[field]);
  if (object && object.id) out.id = object.id;
  return out;
}

/** The parts of the state that live in the single "meta" row (everything except the cards). */
export function metaOf(state) {
  const { cards, ...meta } = state;
  return meta;
}
