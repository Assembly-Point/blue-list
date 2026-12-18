// One sender per channel. Each takes a note ({ title, body, url }) and where it goes, and throws when the service
// refuses. `fetcher` is passed in so tests answer for the services. A channel whose server secret is missing is not
// offered at all (see `available`).

import { accessToken } from '../google.js';
import { asEmailHtml, asTelegram, asText } from './model.js';
import { b64url, sendPush } from './webpush.js';

export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const SENDGRID = 'https://api.sendgrid.com/v3/mail/send';
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const TELEGRAM = 'https://api.telegram.org';

/** Which channels this server can use at all. */
export function available(env) {
  return {
    push: true,
    email: Boolean(env.SENDGRID_API_KEY && env.NOTIFY_EMAIL_FROM),
    gmail: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    telegram: Boolean(env.TELEGRAM_BOT_TOKEN),
    signal: Boolean(env.SIGNAL_API_URL && env.SIGNAL_NUMBER),
  };
}

async function refused(res, name) {
  const detail = (await res.text().catch(() => '')).slice(0, 160);
  const err = new Error(`${name} a répondu ${res.status}`);
  // A refusal (4xx) will not go better a second time.
  err.permanent = res.status >= 400 && res.status < 500 && res.status !== 429;
  err.detail = detail;
  return err;
}

/** Email through SendGrid, from the app's own verified sender. */
export async function sendEmail(env, note, to, fetcher = fetch) {
  const res = await fetcher(SENDGRID, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.SENDGRID_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: to }] }],
      from: { email: env.NOTIFY_EMAIL_FROM, name: 'Blue List' },
      subject: note.title,
      content: [{ type: 'text/plain', value: asText(note) }, { type: 'text/html', value: asEmailHtml(note) }],
      // A reminder is not a newsletter: no click or open tracking rewrites its link.
      tracking_settings: { click_tracking: { enable: false }, open_tracking: { enable: false } },
    }),
  });
  if (!res.ok) throw await refused(res, 'SendGrid');
}

const utf8 = (text) => b64url(new TextEncoder().encode(text));
const mimeWord = (text) => `=?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(text)))}?=`;
const base64Lines = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/(.{76})/g, '$1\r\n');

/** The message as Gmail wants it: a whole RFC 822 text, from the person to themselves. */
export function gmailRaw(note, address) {
  const boundary = `bl${crypto.randomUUID().replace(/-/g, '')}`;
  const part = (type, content) => `--${boundary}\r\nContent-Type: ${type}; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${base64Lines(content)}\r\n`;
  return utf8([
    `From: Blue List <${address}>`,
    `To: ${address}`,
    `Subject: ${mimeWord(note.title)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `${part('text/plain', asText(note))}${part('text/html', asEmailHtml(note))}--${boundary}--`,
  ].join('\r\n'));
}

/** Email from the person's own Gmail to themselves (they granted `gmail.send`). */
export async function sendGmail(env, note, connection, fetcher = fetch) {
  const bearer = await accessToken(env, connection.refreshToken, fetcher);
  const res = await fetcher(GMAIL, {
    method: 'POST',
    headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
    body: JSON.stringify({ raw: gmailRaw(note, connection.email) }),
  });
  if (!res.ok) throw await refused(res, 'Gmail');
}

/** One call to the Blue List bot. Returns Telegram's `result`. */
export async function telegramCall(env, method, body, fetcher = fetch) {
  const res = await fetcher(`${TELEGRAM}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw await refused(res, 'Telegram');
  return (await res.json()).result;
}

export function sendTelegram(env, note, chat, fetcher = fetch) {
  return telegramCall(env, 'sendMessage', {
    chat_id: chat,
    text: asTelegram(note),
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    reply_markup: { inline_keyboard: [[{ text: 'Ouvrir dans Blue List', url: note.url }]] },
  }, fetcher);
}

/** Signal has no public API: this talks to a signal-cli-rest-api server the owner runs (SIGNAL_API_URL). */
export async function sendSignal(env, text, number, fetcher = fetch) {
  const headers = { 'content-type': 'application/json' };
  if (env.SIGNAL_API_AUTH) headers.authorization = env.SIGNAL_API_AUTH;
  const res = await fetcher(`${String(env.SIGNAL_API_URL).replace(/\/+$/, '')}/v2/send`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ message: text, number: env.SIGNAL_NUMBER, recipients: [number] }),
  });
  if (!res.ok) throw await refused(res, 'Signal');
}

/**
 * Sends a note on one channel. `target` is what the account keeps for it (an address, a chat, devices...).
 * For push, returns the devices that are gone so the caller forgets them.
 */
export async function deliver(channel, { env, note, target, vapid, fetcher = fetch, now = Date.now() }) {
  if (channel === 'email') return sendEmail(env, note, target.email, fetcher);
  if (channel === 'gmail') return sendGmail(env, note, target, fetcher);
  if (channel === 'telegram') return sendTelegram(env, note, target.chat, fetcher);
  if (channel === 'signal') return sendSignal(env, asText(note), target.number, fetcher);
  if (channel !== 'push') throw new Error('unknown_channel');
  const payload = { title: note.title, body: note.body, url: note.url, tag: note.key || note.id, kind: note.kind };
  const contact = env.NOTIFY_CONTACT || 'https://bluelist.io';
  const gone = [];
  let sent = 0;
  let last = null;
  for (const device of target.devices) {
    try {
      const out = await sendPush({ subscription: device, vapid, contact, payload, fetcher, now });
      if (out === 'gone') gone.push(device.endpoint);
      else sent += 1;
    } catch (err) {
      last = err;
    }
  }
  if (!sent && last) throw last;
  if (!sent) throw Object.assign(new Error('Aucun appareil abonné'), { permanent: true, gone });
  return { gone };
}
