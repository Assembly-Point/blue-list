// Public progress links (bluelist.io/share?v=<id>). Pure logic, no Cloudflare imports, so it runs under Node tests.
// A link is a snapshot of the projects, tasks and sub tasks the owner ticked: titles, progress and estimates only.
// Anyone with the id reads it; only the holder of its edit key (kept in the owner's browser) replaces or removes it.
// The key itself is never stored, only its SHA-256. State lives in the WorkStore instance named 'share'.

import { rateLimited, tooMany } from './security.js';

export const LIMITS = { title: 200, note: 1000, itemTitle: 300, depth: 6, nodes: 2000, body: 400000 };

/** Keeps the known fields of a task tree, within the caps. A node: { id, title, done?, progress? (0..100), estimate? (min), children? }. */
export function cleanItems(items, depth = 0, budget = { left: LIMITS.nodes }) {
  if (!Array.isArray(items) || depth >= LIMITS.depth) return [];
  const out = [];
  for (const raw of items) {
    if (budget.left <= 0) break;
    if (!raw || typeof raw !== 'object') continue;
    const title = typeof raw.title === 'string' ? raw.title.replace(/\s+/g, ' ').trim().slice(0, LIMITS.itemTitle) : '';
    if (!title) continue;
    budget.left -= 1;
    const node = { id: typeof raw.id === 'string' ? raw.id.slice(0, 64) : String(out.length), title };
    if (raw.done === true) node.done = true;
    const p = Number(raw.progress);
    if (raw.progress != null && isFinite(p)) node.progress = Math.max(0, Math.min(100, p));
    const e = Number(raw.estimate);
    if (raw.estimate != null && isFinite(e) && e > 0) node.estimate = Math.min(e, 525600);
    const kids = cleanItems(raw.children, depth + 1, budget);
    if (kids.length) node.children = kids;
    out.push(node);
  }
  return out;
}

export function cleanView(view, now) {
  if (!view || typeof view !== 'object') return null;
  const title = typeof view.title === 'string' ? view.title.replace(/\s+/g, ' ').trim().slice(0, LIMITS.title) : '';
  if (!title) return null;
  const note = typeof view.note === 'string' ? view.note.trim().slice(0, LIMITS.note) : '';
  return { title, ...(note ? { note } : {}), updatedAt: now, items: cleanItems(view.items) };
}

export function validId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9]{8,32}$/.test(id);
}

const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** The id is public but the 32 character edit key is a secret, so the default source is the crypto one, never Math.random. */
function secureRandom() {
  const buf = new Uint32Array(1);
  return () => {
    // Rejection sampling: no modulo bias, so every character is equally likely.
    const limit = 0x100000000 - (0x100000000 % ALPHABET.length);
    let n;
    do {
      crypto.getRandomValues(buf);
      n = buf[0];
    } while (n >= limit);
    return (n % ALPHABET.length) / ALPHABET.length;
  };
}
export function randomId(len, rand = secureRandom()) {
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHABET[Math.floor(rand() * ALPHABET.length)];
  return s;
}

/**
 * Applies one operation to the 'share' bucket. get(id) and put(id, value|null) reach storage.
 * op: { type: 'create', id, keyHash, view } | { type: 'get', id } | { type: 'replace', id, keyHash, view } | { type: 'delete', id, keyHash }.
 * Returns { id, view } / { ok } or { error }.
 */
export function applyShare(get, put, op, now = Date.now()) {
  if (!validId(op.id)) return { error: 'not_found' };
  const row = get(op.id);
  if (op.type === 'get') return row ? { id: op.id, view: row.view } : { error: 'not_found' };
  if (op.type === 'create') {
    if (row) return { error: 'conflict' };
    const view = cleanView(op.view, now);
    if (!view) return { error: 'bad_request' };
    put(op.id, { keyHash: op.keyHash, view, createdAt: now });
    return { id: op.id, view };
  }
  if (!row) return { error: 'not_found' };
  if (row.keyHash !== op.keyHash) return { error: 'forbidden' };
  if (op.type === 'delete') {
    put(op.id, null);
    return { ok: true };
  }
  if (op.type === 'replace') {
    const view = cleanView(op.view, now);
    if (!view) return { error: 'bad_request' };
    put(op.id, { ...row, view });
    return { id: op.id, view };
  }
  return { error: 'bad_request' };
}

/** Same weighting as components/share/share-model.js (by estimate; equal weights when none has one), for the link preview. */
export function overallPercent(items) {
  function roll(n) {
    if (!n.children || !n.children.length) return { p: n.done ? 100 : n.progress || 0, e: n.estimate || 0 };
    return mix(n.children.map(roll));
  }
  function mix(parts) {
    if (!parts.length) return { p: 0, e: 0 };
    const withE = parts.filter((x) => x.e > 0);
    const e = withE.reduce((s, x) => s + x.e, 0);
    const fb = withE.length ? e / withE.length : 1;
    let w = 0;
    let s = 0;
    for (const x of parts) {
      const k = x.e > 0 ? x.e : fb;
      w += k;
      s += k * x.p;
    }
    return { p: w ? s / w : 0, e };
  }
  return Math.round(mix((items || []).map(roll)).p);
}

const NO_STORE = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const ERROR_STATUS = { not_found: 404, forbidden: 403, conflict: 409, bad_request: 400, too_large: 413, bad_origin: 403 };

function reply(body, status = 200, headers = NO_STORE) {
  return new Response(JSON.stringify(body), { status, headers });
}

/** A write must come from this very site (the Origin header names the host the request was sent to). */
function sameSite(request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * POST   /share/api/views         { view }  a new link: answers { id, key } once
 * GET    /share/api/views/<id>              the view (public)
 * PUT    /share/api/views/<id>    { view }  replaces it (x-share-key)
 * DELETE /share/api/views/<id>              removes it (x-share-key)
 */
export async function handleShare(request, env) {
  if (!env.WORK_STORE) return reply({ error: 'unavailable' }, 503);
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/share\/api/, '').replace(/\/+$/, '');
  const m = /^\/views(?:\/([A-Za-z0-9]+))?$/.exec(route);
  if (!m) return reply({ error: 'not_found' }, 404);
  const id = m[1] || '';
  const method = request.method;
  let op = null;
  if (!id && method === 'POST') op = { type: 'create', id: randomId(12) };
  else if (id && method === 'GET') op = { type: 'get', id };
  else if (id && method === 'PUT') op = { type: 'replace', id };
  else if (id && method === 'DELETE') op = { type: 'delete', id };
  if (!op) return reply({ error: 'not_found' }, 404);

  let key = '';
  if (method !== 'GET') {
    if (!sameSite(request)) return reply({ error: 'bad_origin' }, 403);
    // Anyone can create a link: cap how fast one address stores new ones (and tries keys).
    if (rateLimited(request, op.type === 'create' ? 'share-create' : 'share-write', op.type === 'create' ? 20 : 60)) return tooMany();
    if (op.type === 'create') key = randomId(32);
    else {
      key = request.headers.get('x-share-key') || '';
      if (key.length < 16 || key.length > 128) return reply({ error: 'forbidden' }, 403);
    }
    op.keyHash = await sha256(key);
  }
  if (method === 'POST' || method === 'PUT') {
    const text = await request.text();
    if (text.length > LIMITS.body) return reply({ error: 'too_large' }, 413);
    try {
      op.view = JSON.parse(text).view;
    } catch {
      return reply({ error: 'bad_request' }, 400);
    }
  }
  const stub = env.WORK_STORE.get(env.WORK_STORE.idFromName('share'));
  const result = await stub.shareApply(op);
  if (result.error) return reply(result, ERROR_STATUS[result.error] || 400);
  if (op.type === 'create') return reply({ id: result.id, key }, 201);
  if (op.type === 'get') {
    const view = { ...result.view, percent: overallPercent(result.view.items) };
    return reply({ id: result.id, view }, 200, { 'content-type': 'application/json', 'cache-control': 'public, max-age=15' });
  }
  return reply(op.type === 'delete' ? { ok: true } : { id: result.id, updatedAt: result.view.updatedAt });
}
