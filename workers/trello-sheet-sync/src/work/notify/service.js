// The notifications of one account: its channels, its preferences, the bell's list, notes scheduled for later, and
// the reminders the board itself produces (due dates, the morning summary). `store` is the account's WorkStore
// (getValue, getBucket, put); the Durable Object alarm calls tick().

import { nextRun } from '../automations/schedule.js';
import { GoogleAccessError } from '../google.js';
import { available, deliver } from './channels.js';
import { CHANNELS, LIMITS, channelsFor, digestNote, dueNotes, isQuiet, nextReminder, normalizeNote, normalizePrefs } from './model.js';
import { cleanSubscription } from './webpush.js';

export const BUCKETS = ['notify', 'notifyinbox', 'notifyjob'];

const CODE_MS = 10 * 60 * 1000;
const CODES_PER_DAY = 3;
const SENT_KEPT_MS = 3 * 86400000;
const NUMBER = /^\+[1-9]\d{7,14}$/;

export function createNotifier({ store, env, timeZone = 'America/Toronto', fetcher = fetch, now = Date.now, vapid, cards = () => [] }) {
  const get = (key, fallback) => store.getValue('notify', key) || fallback;
  const save = (key, value) => store.put('notify', { [key]: value });
  const prefs = () => normalizePrefs(get('prefs', null));
  const channels = () => get('channels', {});
  const meta = () => get('meta', { day: '', count: 0, seq: 0, codes: 0 });
  const origin = () => get('origin', 'https://bluelist.io');
  const can = available(env);

  function setChannel(id, value) {
    const all = channels();
    if (value === null) delete all[id];
    else all[id] = value;
    save('channels', all);
  }

  /** What each channel needs to send, or null when it is not connected (or the server cannot use it). */
  function target(id) {
    const c = channels()[id];
    if (!can[id] || !c) return null;
    if (id === 'push') return c.devices && c.devices.length ? c : null;
    if (id === 'email') return c.on && get('user', {}).email ? { email: get('user', {}).email } : null;
    if (id === 'gmail') return c.refreshToken ? c : null;
    if (id === 'telegram') return c.chat ? c : null;
    if (id === 'signal') return c.number ? c : null;
    return null;
  }

  const connected = () => CHANNELS.filter((id) => target(id));

  /** What the browser may know: never a refresh token or a device key. */
  async function view() {
    const all = channels();
    const detail = {
      push: () => ({ devices: ((all.push && all.push.devices) || []).map((d) => ({ endpoint: d.endpoint, label: d.label || '' })) }),
      email: () => ({ address: get('user', {}).email || '' }),
      gmail: () => ({ address: (all.gmail && all.gmail.email) || '', error: (all.gmail && all.gmail.error) || '' }),
      telegram: () => ({ name: (all.telegram && all.telegram.name) || '' }),
      signal: () => ({ number: (all.signal && all.signal.number) || '', pending: Boolean(all.signal && all.signal.pending && all.signal.pending.exp > now()) }),
    };
    return {
      channels: CHANNELS.filter((id) => can[id]).map((id) => ({ id, connected: Boolean(target(id)), ...detail[id]() })),
      prefs: prefs(),
      items: items().slice(0, 30),
      unread: items().filter((i) => !i.read).length,
      vapidKey: vapid ? (await vapid()).publicKey : '',
    };
  }

  /** What the bell shows: the notes not read yet. */
  const inbox = () => {
    const unread = items().filter((i) => !i.read);
    return { items: unread.slice(0, 20).map((i) => ({ id: i.id, at: i.at, kind: i.kind, title: i.title, body: i.body, url: i.url })), unread: unread.length };
  };

  const items = () => Object.values(store.getBucket('notifyinbox')).sort((a, b) => b.seq - a.seq);
  const jobs = () => Object.values(store.getBucket('notifyjob')).sort((a, b) => a.at - b.at);

  function count() {
    const state = meta();
    const day = new Date(now()).toISOString().slice(0, 10);
    if (state.day !== day) Object.assign(state, { day, count: 0, codes: 0 });
    return state;
  }

  async function attempt(channel, note) {
    for (let tries = 1; ; tries += 1) {
      try {
        return await deliver(channel, { env, note, target: target(channel), vapid: channel === 'push' ? await vapid() : null, fetcher, now: now() });
      } catch (err) {
        if (err.permanent || err instanceof GoogleAccessError || tries > 1) throw err;
      }
    }
  }

  function forgetDevices(gone) {
    if (!gone || !gone.length) return;
    const push = channels().push;
    if (push) setChannel('push', { devices: push.devices.filter((d) => !gone.includes(d.endpoint)) });
  }

  /**
   * Announces a note: it always lands in the bell, and goes out on every channel wanted for its kind.
   * A note with a `key` is announced once. Returns the stored item, or null for a repeat. `only` is the channel
   * of a trial.
   */
  async function send(input, { only } = {}) {
    const note = normalizeNote(input, origin());
    const sent = get('sent', {});
    if (note.key && sent[note.key]) return null;
    const state = count();
    if (state.count >= LIMITS.perDay) throw new Error('daily_limit');
    state.count += 1;
    state.seq += 1;
    save('meta', state);
    if (note.key) {
      for (const [key, at] of Object.entries(sent)) if (now() - at > SENT_KEPT_MS) delete sent[key];
      sent[note.key] = now();
      save('sent', sent);
    }
    const item = { id: `n${state.seq}`, seq: state.seq, at: now(), kind: note.kind, title: note.title, body: note.body, url: note.url, cardId: note.cardId, read: false, sent: {} };
    // Stored first: a crash while sending still leaves the note in the bell.
    store.put('notifyinbox', { [item.id]: item });
    const old = items().slice(LIMITS.inbox);
    if (old.length) store.put('notifyinbox', Object.fromEntries(old.map((i) => [i.id, null])));

    for (const channel of channelsFor(note, prefs(), connected(), isQuiet(prefs(), now(), timeZone), only)) {
      try {
        const out = await attempt(channel, { ...note, id: item.id });
        forgetDevices(out && out.gone);
        item.sent[channel] = 'ok';
      } catch (err) {
        forgetDevices(err.gone);
        // Google no longer accepts the grant: the channel shows it and stops being tried.
        if (channel === 'gmail' && err instanceof GoogleAccessError) setChannel('gmail', { ...channels().gmail, refreshToken: '', error: 'revoked' });
        item.sent[channel] = String(err.message || err).slice(0, 160);
        // What the service itself said (a refusal body), kept so a failed trial can show it.
        if (err.detail) item.why = { ...item.why, [channel]: String(err.detail).slice(0, 160) };
        console.error('notification not sent', channel, item.sent[channel], err.detail || '');
      }
    }
    store.put('notifyinbox', { [item.id]: item });
    return item;
  }

  /** A note for later (a timer). The same key replaces what was planned. */
  function schedule(input, at) {
    const note = normalizeNote(input, origin());
    const time = Number(at);
    if (!note.key || !Number.isFinite(time)) throw new Error('bad_schedule');
    if (jobs().length >= LIMITS.jobs && !store.getValue('notifyjob', note.key)) throw new Error('too_many');
    // Forgotten as sent, so the same timer can be started again.
    const sent = get('sent', {});
    if (sent[note.key]) {
      delete sent[note.key];
      save('sent', sent);
    }
    store.put('notifyjob', { [note.key]: { key: note.key, at: Math.min(time, now() + 366 * 86400000), note } });
  }

  function cancel(key) {
    store.put('notifyjob', { [String(key)]: null });
  }

  function read(ids) {
    const rows = {};
    for (const item of items()) if (!item.read && (ids === 'all' || (Array.isArray(ids) && ids.includes(item.id)))) rows[item.id] = { ...item, read: true };
    if (Object.keys(rows).length) store.put('notifyinbox', rows);
  }

  /* ── channels ──────────────────────────────────────────────────────────── */

  function pushSubscribe(input, label) {
    const device = { ...cleanSubscription(input), label: String(label || '').slice(0, 60), at: now() };
    const devices = ((channels().push || {}).devices || []).filter((d) => d.endpoint !== device.endpoint);
    setChannel('push', { devices: [device, ...devices].slice(0, LIMITS.devices) });
  }

  function pushUnsubscribe(endpoint) {
    forgetDevices([String(endpoint)]);
  }

  /** Sends a code to the number; nothing else goes there until the code comes back. */
  async function signalStart(number, sender) {
    const clean = String(number || '').replace(/[\s().-]/g, '');
    if (!NUMBER.test(clean)) throw new Error('bad_number');
    const state = count();
    if (state.codes >= CODES_PER_DAY) throw new Error('too_many_codes');
    state.codes += 1;
    save('meta', state);
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    await sender(`Blue List : votre code est ${code}`, clean);
    setChannel('signal', { ...(channels().signal || {}), pending: { number: clean, code, exp: now() + CODE_MS, tries: 0 } });
  }

  function signalConfirm(code) {
    const signal = channels().signal;
    const pending = signal && signal.pending;
    if (!pending || pending.exp < now()) throw new Error('code_expired');
    if (pending.tries >= 5) throw new Error('too_many_tries');
    if (String(code || '').trim() !== pending.code) {
      setChannel('signal', { ...signal, pending: { ...pending, tries: pending.tries + 1 } });
      throw new Error('bad_code');
    }
    setChannel('signal', { number: pending.number });
  }

  /* ── what the board announces by itself ────────────────────────────────── */

  /** When the next morning summary goes out (ms), or 0 when no channel wants it. */
  function digestAt() {
    const wanted = connected().some((c) => prefs().kinds.digest[c]);
    if (!wanted) {
      if (get('digest', null)) save('digest', null);
      return 0;
    }
    const sig = prefs().digestTime;
    const planned = get('digest', null);
    if (planned && planned.sig === sig) return planned.at;
    const at = nextRun({ time: sig, day: '' }, now(), timeZone);
    save('digest', { at, sig });
    return at;
  }

  async function tick() {
    for (const job of jobs().filter((j) => j.at <= now())) {
      store.put('notifyjob', { [job.key]: null });
      await send(job.note).catch((err) => console.error('scheduled note failed', err.message));
    }
    // Nobody to tell: the board is not even read.
    if (!connected().length) return;
    const list = cards();
    for (const note of dueNotes(list, { now: now(), lead: prefs().lead, sent: get('sent', {}), timeZone })) {
      await send(note).catch((err) => console.error('due note failed', err.message));
    }
    const at = digestAt();
    if (at && at <= now()) {
      save('digest', { at: nextRun({ time: prefs().digestTime, day: '' }, now(), timeZone), sig: prefs().digestTime });
      const note = digestNote(list, { now: now(), timeZone });
      if (note) await send(note).catch((err) => console.error('digest failed', err.message));
    }
  }

  /** When the alarm must ring next for the notifications (ms), or 0. */
  function nextDue() {
    const times = jobs().map((j) => j.at);
    if (connected().length) times.push(nextReminder(cards(), { now: now(), lead: prefs().lead }), digestAt());
    const real = times.filter(Boolean);
    return real.length ? Math.min(...real) : 0;
  }

  return {
    view, inbox, send, schedule, cancel, read, tick, nextDue, connected, target,
    setPrefs: (input) => save('prefs', normalizePrefs(input)),
    remember: (user, at) => { if (user && user.email) save('user', { sub: user.sub, email: user.email, name: user.name }); if (at) save('origin', at); },
    emailOn: (on) => setChannel('email', on ? { on: true } : null),
    pushSubscribe, pushUnsubscribe,
    gmailConnect: ({ refreshToken, email }) => setChannel('gmail', { refreshToken, email }),
    gmailDisconnect() {
      const gmail = channels().gmail;
      setChannel('gmail', null);
      return gmail ? gmail.refreshToken : null;
    },
    telegramLinked: ({ chat, name }) => setChannel('telegram', { chat: String(chat), name: String(name || '').slice(0, 80) }),
    telegramChat: () => (channels().telegram || {}).chat || '',
    telegramUnlink: () => setChannel('telegram', null),
    signalStart, signalConfirm,
    signalOff: () => setChannel('signal', null),
  };
}
