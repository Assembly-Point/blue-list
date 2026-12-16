// Durable Object holding the Power-Up data for /work (what Trello keeps as "plugin data", which its
// REST API cannot write) and a short-lived cache of the Trello board snapshot. One instance, SQLite
// backed, strongly consistent: every read after a write sees it. No setup besides the migration in
// wrangler.jsonc.

import { DurableObject } from 'cloudflare:workers';
import { LIMITS, NativeBoard, metaOf, normalizeState, starterState } from './native.js';
import { GoogleAccessError, runSaves } from './google.js';
import { applyRoadmap, emptyState } from '../roadmap.js';

/** Buckets the browser never receives: the store's own bookkeeping, the board rows and the Google connection. */
const HIDDEN_BUCKETS = ['meta', 'secret', 'native', 'google'];
const GOOGLE_KEY = 'connection';
/** A save waits this long after a change, so a burst of edits is one write to Drive. */
const AUTOSAVE_DELAY_MS = 10 * 1000;
/** After a failed save the next try waits this much longer each time, up to an hour; it never gives up. */
const RETRY_STEP_MS = 60 * 1000;
const RETRY_MAX_MS = 60 * 60 * 1000;

export class WorkStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS kv (bucket TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (bucket, key))');
    this.sql.exec('CREATE INDEX IF NOT EXISTS kv_updated ON kv (updated)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS cache (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL)');
  }

  getValue(bucket, key) {
    const rows = this.sql.exec('SELECT value FROM kv WHERE bucket = ? AND key = ?', bucket, key).toArray();
    return rows.length ? JSON.parse(rows[0].value) : null;
  }

  /** The public roadmap (its own instance, named 'roadmap'): one row holds every idea and vote. */
  roadmapApply(op) {
    const state = this.getValue('roadmap', 'state') || emptyState();
    const { result, changed } = applyRoadmap(state, op);
    if (changed) this.put('roadmap', { state });
    return result;
  }

  getBucket(bucket) {
    const out = {};
    for (const r of this.sql.exec('SELECT key, value FROM kv WHERE bucket = ?', bucket)) out[r.key] = JSON.parse(r.value);
    return out;
  }

  /** Every bucket: the browser loads this once and then reads plugin data from memory. */
  getAllBuckets() {
    const out = {};
    for (const r of this.sql.exec('SELECT bucket, key, value FROM kv')) {
      if (HIDDEN_BUCKETS.includes(r.bucket)) continue;
      (out[r.bucket] = out[r.bucket] || {})[r.key] = JSON.parse(r.value);
    }
    return out;
  }

  /** Writes rows without scheduling a save (the bookkeeping buckets use this directly). */
  put(bucket, values) {
    const now = Date.now();
    this.ctx.storage.transactionSync(() => {
      for (const [key, value] of Object.entries(values)) {
        if (value === null || value === undefined) this.sql.exec('DELETE FROM kv WHERE bucket = ? AND key = ?', bucket, key);
        else this.sql.exec('INSERT OR REPLACE INTO kv (bucket, key, value, updated) VALUES (?, ?, ?, ?)', bucket, key, JSON.stringify(value), now);
      }
    });
    return now;
  }

  /** values: { key: value }; a null or undefined value removes the key. Returns the update time. */
  async setValues(bucket, values) {
    const now = this.put(bucket, values);
    if (!HIDDEN_BUCKETS.includes(bucket)) await this.markDirty();
    return now;
  }

  /** Every entry changed after `since` (ms): lets another client (the Power-Up inside Trello) catch up. */
  changesSince(since) {
    return this.sql.exec('SELECT bucket, key, value, updated FROM kv WHERE updated > ? ORDER BY updated LIMIT 2000', Number(since) || 0)
      .toArray()
      .filter((r) => !HIDDEN_BUCKETS.includes(r.bucket))
      .map((r) => ({ bucket: r.bucket, key: r.key, value: JSON.parse(r.value), updated: r.updated }));
  }

  isEmpty() {
    return this.sql.exec('SELECT 1 FROM kv LIMIT 1').toArray().length === 0;
  }

  /** buckets: { bucket: { key: value } }; existing keys are kept (the import never overwrites newer work). */
  importBuckets(buckets) {
    const now = Date.now();
    let count = 0;
    this.ctx.storage.transactionSync(() => {
      for (const [bucket, values] of Object.entries(buckets)) {
        for (const [key, value] of Object.entries(values)) {
          if (value === null || value === undefined) continue;
          const had = this.sql.exec('SELECT 1 FROM kv WHERE bucket = ? AND key = ?', bucket, key).toArray().length;
          if (had) continue;
          this.sql.exec('INSERT INTO kv (bucket, key, value, updated) VALUES (?, ?, ?, ?)', bucket, key, JSON.stringify(value), now);
          count += 1;
        }
      }
    });
    return count;
  }

  cacheGet(k) {
    const rows = this.sql.exec('SELECT v, at FROM cache WHERE k = ?', k).toArray();
    return rows.length ? { value: JSON.parse(rows[0].v), at: rows[0].at } : null;
  }

  cachePut(k, value) {
    this.sql.exec('INSERT OR REPLACE INTO cache (k, v, at) VALUES (?, ?, ?)', k, JSON.stringify(value), Date.now());
  }

  cacheDrop(k) {
    this.sql.exec('DELETE FROM cache WHERE k = ?', k);
  }

  /* ── the standalone app: a board of our own instead of Trello ─────────── */

  /** The board of this account, created with the starter lists the first time. */
  board(user) {
    if (this.native) return this.native;
    const rows = this.getBucket('native');
    if (rows.meta) {
      const cards = Object.entries(rows)
        .filter(([key]) => key.startsWith('c:'))
        .map(([, card]) => card);
      this.native = new NativeBoard({ ...rows.meta, cards });
    } else {
      this.native = new NativeBoard(starterState(user));
      this.writeBoard(this.native.state);
    }
    return this.native;
  }

  /** Persists the whole state (first creation and restore). */
  writeBoard(state) {
    this.sql.exec("DELETE FROM kv WHERE bucket = 'native'");
    const rows = { meta: metaOf(state) };
    for (const card of state.cards) rows[`c:${card.id}`] = card;
    this.put('native', rows);
  }

  /** Writes only what the last REST call changed. */
  flushBoard(board) {
    const { meta, cards, removed } = board.takeChanges();
    const rows = {};
    if (meta) rows.meta = metaOf(board.state);
    for (const card of cards) rows[`c:${card.id}`] = card;
    for (const id of removed) rows[`c:${id}`] = null;
    if (Object.keys(rows).length) this.put('native', rows);
    return Object.keys(rows).length > 0;
  }

  /** The board as one object (what Trello's board read returns), for t.board / t.cards / t.lists. */
  boardSnapshot(user) {
    return this.board(user).snapshot();
  }

  boardMember(user) {
    return this.board(user).me();
  }

  /** One REST call against the board. Returns { status, body }. */
  async boardRest(user, method, pathname, params) {
    const board = this.board(user);
    const out = board.rest(method, pathname, params);
    if (out.status < 400 && this.flushBoard(board)) await this.markDirty();
    else board.takeChanges();
    return out;
  }

  /** The whole account as one document: the board and every Power-Up setting (never the Google connection). */
  exportAccount(user) {
    return { state: this.board(user).state, buckets: this.getAllBuckets() };
  }

  /** Replaces the board and the settings with a backup. Refuses another account's backup and oversized ones. */
  async restoreAccount(user, backup) {
    const current = this.board(user).state;
    const state = normalizeState(backup.state);
    if (state.board.id !== current.board.id) throw new Error('backup_other_account');
    if (state.cards.length > LIMITS.cards || state.lists.length > LIMITS.lists) throw new Error('backup_too_large');
    this.ctx.storage.transactionSync(() => {
      this.sql.exec("DELETE FROM kv WHERE bucket NOT IN ('meta', 'secret', 'native', 'google')");
      this.writeBoard(state);
      for (const [bucket, values] of Object.entries(backup.buckets || {})) {
        if (HIDDEN_BUCKETS.includes(bucket) || !values || typeof values !== 'object') continue;
        this.put(bucket, values);
      }
    });
    this.native = null;
    await this.markDirty();
  }

  /* ── optional saves to the person's Google Drive ───────────────────────── */

  connection() {
    return this.getValue('google', GOOGLE_KEY);
  }

  saveConnection(connection) {
    this.put('google', { [GOOGLE_KEY]: connection });
  }

  /** What the browser may know about the connection: never the refresh token. */
  async connectionView() {
    const c = this.connection();
    if (!c) return { connected: false };
    return {
      connected: true,
      email: c.email || '',
      error: c.error || '',
      // A change is waiting for its save.
      pending: (await this.ctx.storage.getAlarm()) !== null,
      drive: { url: (c.drive && c.drive.url) || '', savedAt: (c.drive && c.drive.savedAt) || '' },
      sheet: { on: Boolean(c.sheet && c.sheet.on), url: (c.sheet && c.sheet.url) || '', savedAt: (c.sheet && c.sheet.savedAt) || '' },
    };
  }

  /** Stores the refresh token Google gave after the person agreed (keeps the choices already made) and saves at once. */
  async connectGoogle({ refreshToken, email }) {
    const before = this.connection() || {};
    this.saveConnection({ ...before, refreshToken, email, connectedAt: new Date().toISOString(), error: '', tries: 0, drive: { ...(before.drive || {}), on: true }, sheet: before.sheet || { on: false } });
    await this.ctx.storage.setAlarm(Date.now());
  }

  /** Switches the Google Sheet on or off. The Drive backup is always on while connected. */
  async configureGoogle({ sheet }) {
    const c = this.connection();
    if (!c) throw new Error('not_connected');
    if (typeof sheet === 'boolean') c.sheet = { ...(c.sheet || {}), on: sheet };
    c.error = '';
    c.tries = 0;
    this.saveConnection(c);
    await this.ctx.storage.setAlarm(Date.now());
  }

  /** Forgets the connection; the caller revokes the token at Google first. */
  disconnectGoogle() {
    const c = this.connection();
    this.sql.exec("DELETE FROM kv WHERE bucket = 'google'");
    return c ? c.refreshToken : null;
  }

  /** Something changed: a save runs a moment later. Only a withdrawn access stops it. */
  async markDirty() {
    const c = this.connection();
    if (!c || c.error === 'revoked') return;
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + AUTOSAVE_DELAY_MS);
  }

  /** Saves now (the "Retry" button and the alarm). Returns the connection view; never throws for Google's sake. */
  async saveNow(user) {
    const c = this.connection();
    if (!c) throw new Error('not_connected');
    try {
      const saved = await runSaves(this.env, { ...c, drive: { ...(c.drive || {}), on: true } }, this.exportAccount(user));
      const { more, ...pieces } = saved;
      this.saveConnection({ ...c, ...pieces, error: '', tries: 0 });
      // Card files still waiting go in the next run.
      if (more) await this.ctx.storage.setAlarm(Date.now() + 2000);
    } catch (err) {
      const revoked = err instanceof GoogleAccessError;
      this.saveConnection({ ...c, ...err.partial, error: revoked ? 'revoked' : 'failed', tries: (c.tries || 0) + 1 });
      if (!revoked) console.error('google save failed', err);
    }
    return this.connectionView();
  }

  /** The Durable Object alarm: the delayed save, tried again later when Google or the network fails. */
  async alarm() {
    const c = this.connection();
    if (!c || c.error === 'revoked') return;
    // The board already exists (it is what changed), so the account details are not needed to read it.
    await this.saveNow({ email: c.email });
    const after = this.connection();
    if (after && after.error === 'failed') await this.ctx.storage.setAlarm(Date.now() + Math.min((after.tries || 1) * RETRY_STEP_MS, RETRY_MAX_MS));
  }
}
