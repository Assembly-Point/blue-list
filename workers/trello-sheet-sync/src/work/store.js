// Durable Object holding the Power-Up data for /work (what Trello keeps as "plugin data", which its
// REST API cannot write) and a short-lived cache of the Trello board snapshot. One instance, SQLite
// backed, strongly consistent: every read after a write sees it. No setup besides the migration in
// wrangler.jsonc.

import { DurableObject } from 'cloudflare:workers';
import { LIMITS, NativeBoard, metaOf, normalizeState, starterState } from './native.js';
import { GoogleAccessError, runSaves } from './google.js';
import { applyRoadmap, emptyState } from '../roadmap.js';
import { applyShare } from '../share.js';
import { automationAlarm, automationOp } from './automations/account.js';
import { BUCKETS as AUTOMATION_BUCKETS } from './automations/service.js';
import { notifyAlarm, notifyOp, notifyWake } from './notify/account.js';
import { hubOp } from './notify/hub.js';
import { BUCKETS as NOTIFY_BUCKETS } from './notify/service.js';
import { TrelloAccessError, runTrelloSync, trelloClient } from './trello-sync.js';

/** Buckets the browser never receives: the store's own bookkeeping, the board rows and the Google connection. */
const HIDDEN_BUCKETS = ['meta', 'secret', 'native', 'google', 'trello', 'calendar', 'driveimport', 'apikey', 'oauth', ...AUTOMATION_BUCKETS, ...NOTIFY_BUCKETS, 'hub', 'tgcode', 'tgchat'];
const GOOGLE_KEY = 'connection';
/** A save waits this long after a change, so a burst of edits is one write to Drive. */
const AUTOSAVE_DELAY_MS = 10 * 1000;
/** After a failed save the next try waits this much longer each time, up to an hour; it never gives up. */
const RETRY_STEP_MS = 60 * 1000;
const RETRY_MAX_MS = 60 * 60 * 1000;
/** A linked Trello board is read again this often, and a moment after a change made here. */
const TRELLO_EVERY_MS = 5 * 60 * 1000;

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

  /** Reads and removes in one step, so a one-time value (an OAuth code) cannot be used twice. */
  takeValue(bucket, key) {
    const value = this.getValue(bucket, key);
    if (value !== null) this.put(bucket, { [key]: null });
    return value;
  }

  /** The public roadmap (its own instance, named 'roadmap'): one row holds every idea and vote. */
  roadmapApply(op) {
    const state = this.getValue('roadmap', 'state') || emptyState();
    const { result, changed } = applyRoadmap(state, op);
    if (changed) this.put('roadmap', { state });
    return result;
  }

  /** Public progress links (their own instance, named 'share'): one row per link in the 'share' bucket. */
  shareApply(op) {
    return applyShare(
      (id) => this.getValue('share', id),
      (id, value) => this.put('share', { [id]: value }),
      op,
    );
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
    if (out.status < 400 && this.flushBoard(board)) {
      await this.markDirty();
      // A due date may have moved: the reminder alarm follows it.
      await notifyWake(this);
    } else board.takeChanges();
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
      this.sql.exec("DELETE FROM kv WHERE bucket NOT IN ('meta', 'secret', 'native', 'google', 'trello', 'calendar', 'driveimport', 'apikey', 'oauth', 'autoflow', 'autosecret', 'autoqueue', 'autorun', 'autometa', 'notify', 'notifyinbox', 'notifyjob')");
      this.writeBoard(state);
      // A restored board is older than Trello: forget the links, so nothing gets archived there for being absent here.
      const link = this.trelloLink();
      if (link) this.saveTrelloLink({ ...link, lists: {}, labels: {}, cards: {} });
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
      pending: Boolean(this.getValue('google', 'dirty')),
      drive: { url: (c.drive && c.drive.url) || '', savedAt: (c.drive && c.drive.savedAt) || '' },
      sheet: { on: Boolean(c.sheet && c.sheet.on), url: (c.sheet && c.sheet.url) || '', savedAt: (c.sheet && c.sheet.savedAt) || '' },
    };
  }

  /** Stores the refresh token Google gave after the person agreed (keeps the choices already made) and saves at once. */
  async connectGoogle({ refreshToken, email }) {
    const before = this.connection() || {};
    this.saveConnection({ ...before, refreshToken, email, connectedAt: new Date().toISOString(), error: '', tries: 0, drive: { ...(before.drive || {}), on: true }, sheet: before.sheet || { on: false } });
    this.put('google', { optOut: null, dirty: true });
    await this.ctx.storage.setAlarm(Date.now());
  }

  /** Whether sign-in should ask for Drive: not when already connected, nor after the person said no. */
  wantsDrive() {
    const c = this.connection();
    if (c) return c.error === 'revoked';
    return !this.getValue('google', 'optOut');
  }

  /** The person refused Drive or disconnected it: never ask again on their behalf. */
  declineDrive() {
    this.put('google', { optOut: true });
  }

  /** Switches the Google Sheet on or off. The Drive backup is always on while connected. */
  async configureGoogle({ sheet }) {
    const c = this.connection();
    if (!c) throw new Error('not_connected');
    if (typeof sheet === 'boolean') c.sheet = { ...(c.sheet || {}), on: sheet };
    c.error = '';
    c.tries = 0;
    this.saveConnection(c);
    this.put('google', { dirty: true });
    await this.ctx.storage.setAlarm(Date.now());
  }

  /** Forgets the connection; the caller revokes the token at Google first. */
  disconnectGoogle() {
    const c = this.connection();
    this.sql.exec("DELETE FROM kv WHERE bucket = 'google'");
    this.declineDrive();
    return c ? c.refreshToken : null;
  }

  /** When the data was last erased (ms) and the account last deleted (seconds, like a session's `iat`). */
  erasedMarks() {
    return this.getValue('meta', 'erased') || {};
  }

  /**
   * Erases everything this account keeps here. Returns the tokens for the caller to revoke.
   * `keepDriveOff` remembers that Drive was disconnected on purpose, so sign-in does not ask again.
   * `account` also ends every session opened before now.
   */
  async eraseAll({ keepDriveOff = false, account = false } = {}) {
    if (this.syncing) await this.syncing;
    const gmail = (this.getValue('notify', 'channels') || {}).gmail;
    const google = [this.connection(), this.calendarConnection(), this.importConnection(), gmail].map((c) => c && c.refreshToken).filter(Boolean);
    this.notifier = null;
    const link = this.trelloLink();
    const marks = this.erasedMarks();
    await this.ctx.storage.deleteAlarm();
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM kv');
      this.sql.exec('DELETE FROM cache');
    });
    this.native = null;
    const now = Date.now();
    this.put('meta', { erased: { erasedAt: now, deletedAt: account ? Math.floor(now / 1000) : marks.deletedAt || 0 } });
    if (keepDriveOff) this.declineDrive();
    return { google, trello: link ? link.token : null };
  }

  /** The alarm rings at the earliest time anyone asked for. */
  async wake(ms) {
    const at = Date.now() + ms;
    const current = await this.ctx.storage.getAlarm();
    if (current === null || current > at) await this.ctx.storage.setAlarm(at);
  }

  /** Something changed: a save and a Trello sync run a moment later. Only a withdrawn access stops them. */
  async markDirty() {
    const c = this.connection();
    const link = this.trelloLink();
    const drive = Boolean(c && c.error !== 'revoked');
    if (drive) this.put('google', { dirty: true });
    if (drive || (link && link.boardId && link.error !== 'revoked')) await this.wake(AUTOSAVE_DELAY_MS);
  }

  /** Saves now (the "Retry" button and the alarm). Returns the connection view; never throws for Google's sake. */
  async saveNow(user) {
    const c = this.connection();
    if (!c) throw new Error('not_connected');
    this.put('google', { dirty: null });
    try {
      const saved = await runSaves(this.env, { ...c, drive: { ...(c.drive || {}), on: true } }, this.exportAccount(user));
      const { more, ...pieces } = saved;
      this.saveConnection({ ...c, ...pieces, error: '', tries: 0 });
      // Card files still waiting go in the next run.
      if (more) {
        this.put('google', { dirty: true });
        await this.wake(2000);
      }
    } catch (err) {
      const revoked = err instanceof GoogleAccessError;
      this.saveConnection({ ...c, ...err.partial, error: revoked ? 'revoked' : 'failed', tries: (c.tries || 0) + 1 });
      this.put('google', { dirty: true });
      if (!revoked) console.error('google save failed', err);
    }
    return this.connectionView();
  }

  /** The Durable Object alarm: the delayed Drive save and the Trello sync, tried again later when one fails. */
  async alarm() {
    await automationAlarm(this);
    await notifyAlarm(this);
    await this.syncTrello();
    const c = this.connection();
    if (c && c.error !== 'revoked' && (this.getValue('google', 'dirty') || c.error === 'failed')) {
      // The board already exists (it is what changed), so the account details are not needed to read it.
      await this.saveNow({ email: c.email });
      const after = this.connection();
      if (after && after.error === 'failed') await this.wake(Math.min((after.tries || 1) * RETRY_STEP_MS, RETRY_MAX_MS));
    }
  }

  /** The open app's notifications (notify/account.js). */
  notifications(user, op, args) {
    return notifyOp(this, user, op, args);
  }

  /** What every account's notifications share (its own instance, named 'notify': notify/hub.js). */
  notifyHub(op, args) {
    return hubOp(this, op, args);
  }

  /** The open app's automations (automations/account.js). */
  automations(user, op, args) {
    return automationOp(this, user, op, args);
  }

  /* ── optional Google Agenda access for the Calendar view ───────────────── */

  calendarConnection() {
    return this.getValue('calendar', 'connection');
  }

  connectCalendar({ refreshToken, email }) {
    this.put('calendar', { connection: { refreshToken, email, connectedAt: new Date().toISOString() } });
  }

  disconnectCalendar() {
    this.sql.exec("DELETE FROM kv WHERE bucket = 'calendar'");
  }

  /* ── optional read-only import of Drive folders (drive view and notes) ──── */

  importConnection() {
    return this.getValue('driveimport', 'connection');
  }

  connectImport({ refreshToken, email }) {
    this.put('driveimport', { connection: { refreshToken, email, connectedAt: new Date().toISOString() } });
  }

  /** The permission is forgotten; what was imported stays, and so does the list of it. */
  disconnectImport() {
    this.sql.exec("DELETE FROM kv WHERE bucket = 'driveimport' AND key = 'connection'");
  }

  importRegistry() {
    return this.getValue('driveimport', 'registry');
  }

  saveImportRegistry(registry) {
    this.put('driveimport', { registry });
  }

  /* ── optional two-way sync with a Trello board ─────────────────────────── */

  trelloLink() {
    return this.getValue('trello', 'link');
  }

  saveTrelloLink(link) {
    this.put('trello', { link });
  }

  /** What the browser may know about the link: never the token. */
  trelloView() {
    const l = this.trelloLink();
    if (!l) return { linked: false };
    return { linked: true, boardId: l.boardId, boardName: l.boardName, syncedAt: l.syncedAt, error: l.error };
  }

  /** Forgets the link; the caller revokes the token at Trello. Both boards keep their cards. */
  unlinkTrello() {
    const l = this.trelloLink();
    this.sql.exec("DELETE FROM kv WHERE bucket = 'trello'");
    return l ? l.token : null;
  }

  /** One run at a time; never throws for Trello's sake. */
  syncTrello() {
    if (!this.syncing) this.syncing = this.runTrello().finally(() => { this.syncing = null; });
    return this.syncing;
  }

  async runTrello() {
    const link = this.trelloLink();
    if (!link || !link.boardId || link.error === 'revoked') return this.trelloView();
    const board = this.board({});
    let changed = false;
    const flush = () => { changed = this.flushBoard(board) || changed; };
    let more = false;
    try {
      const out = await runTrelloSync({ board, link, flush, client: trelloClient(link.token) });
      more = out.more;
      for (const [bucket, values] of Object.entries(out.buckets)) this.put(bucket, values);
      link.error = '';
    } catch (err) {
      link.error = err instanceof TrelloAccessError ? 'revoked' : err.status === 404 ? 'board_missing' : 'failed';
      if (link.error !== 'revoked') console.error('trello sync failed', err.message);
    }
    // Disconnected or pointed at another board while this ran: drop what it learned.
    const current = this.trelloLink();
    if (current && current.token === link.token && current.boardId === link.boardId) this.saveTrelloLink(link);
    if (changed) {
      const c = this.connection();
      if (c && c.error !== 'revoked') this.put('google', { dirty: true });
      await this.wake(AUTOSAVE_DELAY_MS);
    }
    if (link.error !== 'revoked') await this.wake(more ? 3000 : TRELLO_EVERY_MS);
    return this.trelloView();
  }
}
