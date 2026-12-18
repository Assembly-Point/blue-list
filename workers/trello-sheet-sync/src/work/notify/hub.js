// What every account shares, kept in one WorkStore instance named 'notify': the key pair that signs web pushes, and
// the Blue List Telegram bot (its name, its webhook, the one-time codes that link a conversation to an account).
// `store` is that instance (getValue, getBucket, put).

import { hookToken } from '../automations/crypto.js';
import { telegramCall } from './channels.js';
import { b64url, createVapidKeys } from './webpush.js';

const CODE_MS = 15 * 60 * 1000;

/** The secret Telegram sends back with each update, so only Telegram can call the bot's address. */
export async function botSecret(env) {
  return (await hookToken(env.SESSION_SECRET, { sub: 'notify', kind: 'telegram-bot' })).split('.')[1];
}

export function createHub({ store, env, fetcher = fetch, now = Date.now }) {
  /** Made the first time anyone subscribes a device, then kept for good (changing it would drop every device). */
  async function vapid() {
    let keys = store.getValue('hub', 'vapid');
    if (!keys) {
      keys = await createVapidKeys();
      store.put('hub', { vapid: keys });
    }
    return keys;
  }

  /** The bot's name, and its webhook pointed at this server (once per address). */
  async function bot(origin) {
    const hook = `${origin}/app/api/notify/telegram`;
    let known = store.getValue('hub', 'bot');
    if (!known || known.hook !== hook) {
      const me = await telegramCall(env, 'getMe', {}, fetcher);
      await telegramCall(env, 'setWebhook', { url: hook, secret_token: await botSecret(env), allowed_updates: ['message'] }, fetcher);
      await telegramCall(env, 'setMyCommands', { commands: [{ command: 'aide', description: 'À quoi sert ce bot' }, { command: 'stop', description: 'Arrêter les notifications' }] }, fetcher);
      known = { username: me.username, hook };
      store.put('hub', { bot: known });
    }
    return known;
  }

  /** The address that opens the bot with a code only this account holds, good for 15 minutes. */
  async function telegramLink(sub, origin) {
    const { username } = await bot(origin);
    for (const [code, row] of Object.entries(store.getBucket('tgcode'))) if (row.exp < now()) store.put('tgcode', { [code]: null });
    const code = b64url(crypto.getRandomValues(new Uint8Array(18)));
    store.put('tgcode', { [code]: { sub, exp: now() + CODE_MS } });
    return { url: `https://t.me/${username}?start=${code}` };
  }

  /** The account a code was made for (used once), or null. */
  function telegramRedeem(code, chat) {
    const row = store.getValue('tgcode', String(code));
    if (!row) return null;
    store.put('tgcode', { [String(code)]: null });
    if (row.exp < now()) return null;
    store.put('tgchat', { [String(chat)]: { sub: row.sub } });
    return row.sub;
  }

  const telegramWho = (chat) => (store.getValue('tgchat', String(chat)) || {}).sub || null;
  const telegramForget = (chat) => store.put('tgchat', { [String(chat)]: null });

  return { vapid, telegramLink, telegramRedeem, telegramWho, telegramForget };
}

export async function hubOp(store, op, args = {}) {
  if (!store.hub) store.hub = createHub({ store, env: store.env });
  if (op === 'vapid') return store.hub.vapid();
  if (op === 'telegramLink') return store.hub.telegramLink(args.sub, args.origin);
  if (op === 'telegramRedeem') return store.hub.telegramRedeem(args.code, args.chat);
  if (op === 'telegramWho') return store.hub.telegramWho(args.chat);
  if (op === 'telegramForget') return store.hub.telegramForget(args.chat);
  throw new Error('unknown_op');
}
