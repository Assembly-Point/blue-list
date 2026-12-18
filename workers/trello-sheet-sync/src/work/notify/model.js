// Notifications of the open app, the pure part: what a note is, which channel gets which kind, quiet hours, and how a
// note reads on each channel. No network and no storage here (see service.js and channels.js).

/** What can be announced. `test` is the "send a trial" button: it ignores the preferences. */
export const KINDS = ['due', 'timer', 'automation', 'digest'];
/** Where a note can go besides the bell, which always gets it. */
export const CHANNELS = ['push', 'email', 'gmail', 'telegram', 'signal'];
/** Minutes before the due date. */
export const LEADS = [0, 15, 60, 1440];

export const LIMITS = { title: 120, body: 1000, inbox: 100, perDay: 200, jobs: 100, devices: 10 };

const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const cleanTime = (value, fallback) => (TIME.test(String(value || '')) ? String(value).padStart(5, '0') : fallback);

/** The morning summary is off until asked for; email only carries the slow kinds unless switched on. */
export function defaultPrefs() {
  const kinds = {};
  for (const kind of KINDS) {
    kinds[kind] = {};
    for (const channel of CHANNELS) kinds[kind][channel] = kind === 'digest' ? false : channel !== 'email' && channel !== 'gmail' ? true : kind === 'due';
  }
  return { kinds, lead: 60, digestTime: '07:00', quiet: { on: false, from: '22:00', to: '07:00' } };
}

/** Whatever the browser sent, as valid preferences: unknown kinds and channels are dropped, missing ones keep their default. */
export function normalizePrefs(input) {
  const base = defaultPrefs();
  const raw = input && typeof input === 'object' ? input : {};
  for (const kind of KINDS) {
    for (const channel of CHANNELS) {
      const value = raw.kinds && raw.kinds[kind] ? raw.kinds[kind][channel] : undefined;
      if (typeof value === 'boolean') base.kinds[kind][channel] = value;
    }
  }
  if (LEADS.includes(Number(raw.lead))) base.lead = Number(raw.lead);
  base.digestTime = cleanTime(raw.digestTime, base.digestTime);
  if (raw.quiet && typeof raw.quiet === 'object') {
    base.quiet = { on: raw.quiet.on === true, from: cleanTime(raw.quiet.from, base.quiet.from), to: cleanTime(raw.quiet.to, base.quiet.to) };
  }
  return base;
}

/** Only an address inside the app may be opened from a notification. */
export function cleanUrl(value, origin) {
  const text = String(value || '');
  if (text.startsWith('/app/') && !text.startsWith('//')) return `${origin}${text}`;
  if (origin && text.startsWith(`${origin}/app/`)) return text;
  return `${origin}/app/`;
}

/** A note as stored and sent: { kind, title, body, url, key, cardId }. Throws 'empty' without a title. */
export function normalizeNote(input, origin = '') {
  const raw = input && typeof input === 'object' ? input : {};
  const title = String(raw.title || '').trim().slice(0, LIMITS.title);
  if (!title) throw new Error('empty');
  return {
    kind: KINDS.includes(raw.kind) || raw.kind === 'test' ? raw.kind : 'automation',
    title,
    body: String(raw.body || '').trim().slice(0, LIMITS.body),
    url: cleanUrl(raw.url, origin),
    key: String(raw.key || '').slice(0, 200),
    cardId: String(raw.cardId || '').slice(0, 64),
  };
}

/** Minutes since midnight in the app's time zone. */
export function localMinutes(at, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(at)).map((p) => [p.type, Number(p.value)]));
  return parts.hour * 60 + parts.minute;
}

const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** True inside the quiet hours (which may pass midnight). */
export function isQuiet(prefs, at, timeZone) {
  if (!prefs.quiet.on) return false;
  const now = localMinutes(at, timeZone);
  const from = minutesOf(prefs.quiet.from);
  const to = minutesOf(prefs.quiet.to);
  if (from === to) return false;
  return from < to ? now >= from && now < to : now >= from || now < to;
}

/** The channels a note goes to: wanted for its kind, connected, and not silenced. A trial goes to the one asked. */
export function channelsFor(note, prefs, connected, quiet, only) {
  if (note.kind === 'test') return connected.includes(only) ? [only] : [];
  if (quiet) return [];
  return CHANNELS.filter((c) => connected.includes(c) && prefs.kinds[note.kind] && prefs.kinds[note.kind][c]);
}

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function asText(note) {
  return `${note.title}${note.body ? `\n${note.body}` : ''}\n${note.url}`;
}

/** Telegram's HTML subset: bold title, plain body; the link is a button under the message. */
export function asTelegram(note) {
  return `<b>${escapeHtml(note.title)}</b>${note.body ? `\n${escapeHtml(note.body)}` : ''}`;
}

/** A small card that reads in light and dark mail clients (no images, no remote fonts). */
export function asEmailHtml(note) {
  const body = note.body ? `<p style="margin:0 0 20px;font-size:15px;line-height:1.5;color:#44546f;white-space:pre-line">${escapeHtml(note.body)}</p>` : '';
  return `<!doctype html><html lang="fr"><body style="margin:0;padding:24px 12px;background:#f3f6fa;font-family:Lexend,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;border:1px solid #e3e8ef"><tr><td style="padding:28px 24px">
<p style="margin:0 0 16px;font-size:13px;font-weight:600;color:#0b4fb3">Blue List</p>
<h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#141a22">${escapeHtml(note.title)}</h1>
${body}<a href="${escapeHtml(note.url)}" style="display:inline-block;padding:12px 18px;border-radius:10px;background:#0b4fb3;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none">Ouvrir dans Blue List</a>
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;color:#6b7683">Vous recevez ce courriel parce que les notifications par courriel sont activées dans <a href="${escapeHtml(note.url.split('/app/')[0])}/app/settings?section=notifications" style="color:#6b7683">vos paramètres</a>.</p>
</td></tr></table></body></html>`;
}

/* ── what the board itself announces ─────────────────────────────────────── */

const open = (card) => card && !card.closed && !card.dueComplete && card.due && !Number.isNaN(Date.parse(card.due));

function when(due, timeZone) {
  return new Intl.DateTimeFormat('fr-CA', { timeZone, weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(due));
}

/** The moment a card's reminder is due. */
export const remindAt = (card, lead) => Date.parse(card.due) - lead * 60000;

/**
 * Cards whose reminder time has come and was not sent yet. A reminder older than a day is not sent late (the app
 * was not listening then). `sent` is { key: time }.
 */
export function dueNotes(cards, { now, lead, sent, timeZone }) {
  const out = [];
  for (const card of cards) {
    if (!open(card)) continue;
    const at = remindAt(card, lead);
    if (at > now || now - at > 86400000) continue;
    const key = `due:${card.id}:${card.due}`;
    if (sent[key]) continue;
    out.push({ kind: 'due', key, cardId: card.id, title: `Échéance : ${card.name || 'Carte'}`, body: when(card.due, timeZone), url: `/app/popup?__card=${card.id}` });
  }
  return out;
}

/** The next reminder still to come (ms), or 0. */
export function nextReminder(cards, { now, lead }) {
  const times = cards.filter(open).map((c) => remindAt(c, lead)).filter((at) => at > now);
  return times.length ? Math.min(...times) : 0;
}

const dayOf = (at, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(at));

/** The morning summary: what is late and what is due today. Null when there is nothing to say. */
export function digestNote(cards, { now, timeZone }) {
  const today = dayOf(now, timeZone);
  const live = cards.filter(open);
  const late = live.filter((c) => Date.parse(c.due) < now && dayOf(c.due, timeZone) !== today);
  const todays = live.filter((c) => dayOf(c.due, timeZone) === today);
  if (!late.length && !todays.length) return null;
  const count = (n, one, many) => `${n} ${n > 1 ? many : one}`;
  const parts = [];
  if (todays.length) parts.push(count(todays.length, 'tâche aujourd’hui', 'tâches aujourd’hui'));
  if (late.length) parts.push(count(late.length, 'en retard', 'en retard'));
  const names = [...todays, ...late].slice(0, 8).map((c) => `• ${c.name || 'Carte'}`);
  return { kind: 'digest', key: `digest:${today}`, title: `Ce matin : ${parts.join(', ')}`, body: names.join('\n'), url: '/app/dashboard' };
}
