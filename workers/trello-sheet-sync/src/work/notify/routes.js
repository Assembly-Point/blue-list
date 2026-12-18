// HTTP side of the notifications, for the open app only.
//
//   GET  /app/api/notifications                    channels (no secrets), preferences, the bell's list, the push key
//   GET  /app/api/notifications/inbox              the notes not read yet (the bell)
//   PUT  /app/api/notifications/prefs              { prefs }
//   POST /app/api/notifications/read               { ids } or { ids: 'all' }
//   POST /app/api/notifications/send               { note } announces now (the views: BlueNotify.send)
//   POST /app/api/notifications/schedule           { note, at } announces later; /cancel { key } takes it back
//   POST /app/api/notifications/test               { channel } sends a trial on one channel
//   POST /app/api/notifications/email              { on }
//   POST /app/api/notifications/push/subscribe     { subscription, label }; /push/unsubscribe { endpoint }
//   POST /app/api/notifications/telegram/link      the address that opens the bot; /telegram/disconnect
//   POST /app/api/notifications/signal/start       { number } sends a code; /signal/confirm { code }; /signal/disconnect
//   POST /app/api/notifications/gmail/disconnect   (connecting goes through /app/api/auth/google/gmail)
//   POST /app/api/notify/telegram                  no session: updates from Telegram for the Blue List bot
//
// The work itself runs in the account's WorkStore (notifications(op), see account.js).

import { jsonResponse, storeOf } from '../api.js';
import { revokeToken } from '../google.js';
import { hubOf } from './account.js';
import { available, telegramCall } from './channels.js';
import { botSecret } from './hub.js';

const MAX_BODY = 16 * 1024;

const SAY = {
  linked: 'C’est connecté. Vos notifications Blue List arriveront ici. Écrivez /stop pour arrêter.',
  expired: 'Ce lien n’est plus valide. Dans Blue List, ouvrez Paramètres > Notifications et connectez Telegram de nouveau.',
  stopped: 'C’est arrêté. Vous ne recevrez plus de notifications ici.',
  help: 'Je suis le bot de Blue List : j’envoie vos notifications (échéances, minuteurs, résumé du matin). Pour me connecter, ouvrez Paramètres > Notifications dans Blue List. Écrivez /stop pour arrêter.',
};

async function readBody(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Error('too_large');
  const body = text ? JSON.parse(text) : {};
  return body && typeof body === 'object' ? body : {};
}

export async function handleNotifications(request, env, url, user, route, origin) {
  if (route !== '/notifications' && !route.startsWith('/notifications/')) return null;
  const store = storeOf(env);
  const call = (op, args = {}) => store.notifications(user, op, { ...args, origin });
  const path = route.slice('/notifications'.length);
  try {
    if (path === '' && request.method === 'GET') return jsonResponse(await call('view'));
    if (path === '/inbox' && request.method === 'GET') return jsonResponse(await call('inbox'));
    if (path === '/prefs' && request.method === 'PUT') await call('prefs', { prefs: (await readBody(request)).prefs });
    else if (request.method !== 'POST') return jsonResponse({ error: 'not found' }, 404);
    else {
      const body = await readBody(request);
      if (path === '/read') {
        await call('read', { ids: body.ids });
        return jsonResponse(await call('inbox'));
      }
      else if (path === '/send') return jsonResponse({ sent: Boolean(await call('send', { note: body.note })) });
      else if (path === '/schedule') await call('schedule', { note: body.note, at: body.at });
      else if (path === '/cancel') await call('cancel', { key: body.key });
      else if (path === '/test') {
        const item = await call('test', { channel: body.channel });
        const result = item && item.sent[body.channel];
        if (result !== 'ok') return jsonResponse({ error: 'test_failed', channel: body.channel, detail: result || '', why: (item && item.why && item.why[body.channel]) || '' }, 409);
      } else if (path === '/email') await call('emailOn', { on: body.on });
      else if (path === '/push/subscribe') await call('pushSubscribe', { subscription: body.subscription, label: body.label });
      else if (path === '/push/unsubscribe') await call('pushUnsubscribe', { endpoint: body.endpoint });
      else if (path === '/telegram/link') {
        if (!available(env).telegram) return jsonResponse({ error: 'unavailable' }, 409);
        return jsonResponse(await hubOf(env).notifyHub('telegramLink', { sub: user.sub, origin }));
      } else if (path === '/telegram/disconnect') {
        const chat = await call('telegramChat');
        if (chat) await hubOf(env).notifyHub('telegramForget', { chat });
        await call('telegramUnlink');
      } else if (path === '/signal/start') await call('signalStart', { number: body.number });
      else if (path === '/signal/confirm') await call('signalConfirm', { code: body.code });
      else if (path === '/signal/disconnect') await call('signalOff');
      else if (path === '/gmail/disconnect') {
        const grant = await call('gmailDisconnect');
        // Revoking one grant withdraws every permission of this app: only when nothing else uses Google.
        if (grant && !(await store.connection()) && !(await store.calendarConnection()) && !(await store.importConnection())) await revokeToken(grant);
      } else return jsonResponse({ error: 'not found' }, 404);
    }
    return jsonResponse(await call('view'));
  } catch (err) {
    return jsonResponse({ error: String(err.message || err) }, 409);
  }
}

/** Updates from Telegram for the Blue List bot. Always 200: Telegram repeats anything else. */
export async function handleTelegramBot(request, env, fetcher = fetch) {
  if (request.method !== 'POST' || !env.TELEGRAM_BOT_TOKEN) return jsonResponse({ error: 'not found' }, 404);
  if (request.headers.get('x-telegram-bot-api-secret-token') !== (await botSecret(env))) return jsonResponse({ error: 'not found' }, 404);
  try {
    const message = (await readBody(request)).message;
    // Only a private conversation can be linked: a group would show one person's reminders to everyone in it.
    if (!message || !message.text || !message.chat || message.chat.type !== 'private') return jsonResponse({ ok: true });
    const chat = String(message.chat.id);
    const hub = hubOf(env);
    const account = (sub) => env.WORK_STORE.get(env.WORK_STORE.idFromName(`app:${sub}`));
    const [command, code] = message.text.trim().split(/\s+/);
    let reply = SAY.help;
    if (command === '/start' && code) {
      const sub = await hub.notifyHub('telegramRedeem', { code, chat });
      if (sub) await account(sub).notifications({ sub }, 'telegramLinked', { chat, name: message.from && (message.from.username || message.from.first_name) });
      reply = sub ? SAY.linked : SAY.expired;
    } else if (command === '/stop') {
      const sub = await hub.notifyHub('telegramWho', { chat });
      if (sub) {
        await account(sub).notifications({ sub }, 'telegramUnlink', { chat });
        await hub.notifyHub('telegramForget', { chat });
      }
      reply = SAY.stopped;
    }
    await telegramCall(env, 'sendMessage', { chat_id: chat, text: reply }, fetcher);
  } catch (err) {
    console.error('telegram bot failed', String(err.message || err));
  }
  return jsonResponse({ ok: true });
}
