// Glue between a WorkStore and its notifications: the operations the routes (and the automations) ask for, and the
// alarm. The shared hub is another instance of the same Durable Object class, reached by name.

import { sendSignal } from './channels.js';
import { createNotifier } from './service.js';

export const hubOf = (env) => env.WORK_STORE.get(env.WORK_STORE.idFromName('notify'));

function notifierOf(store) {
  if (!store.notifier) {
    let keys = null;
    store.notifier = createNotifier({
      store,
      env: store.env,
      timeZone: store.env.TIMEZONE,
      vapid: async () => (keys = keys || (await hubOf(store.env).notifyHub('vapid'))),
      cards: () => store.board(store.getValue('notify', 'user') || {}).state.cards,
    });
  }
  return store.notifier;
}

/** Rings the alarm for the next reminder. */
async function schedule(store) {
  const at = notifierOf(store).nextDue();
  if (at) await store.wake(Math.max(at - Date.now(), 0));
}

const OPS = {
  view: (n) => n.view(),
  inbox: (n) => n.inbox(),
  prefs: (n, a) => n.setPrefs(a.prefs),
  send: (n, a) => n.send(a.note),
  test: (n, a) => n.send({ kind: 'test', title: 'Blue List vous entend', body: 'Les notifications arrivent bien ici.', url: '/app/settings?section=notifications' }, { only: a.channel }),
  schedule: (n, a) => n.schedule(a.note, a.at),
  cancel: (n, a) => n.cancel(a.key),
  read: (n, a) => n.read(a.ids),
  emailOn: (n, a) => n.emailOn(a.on === true),
  pushSubscribe: (n, a) => n.pushSubscribe(a.subscription, a.label),
  pushUnsubscribe: (n, a) => n.pushUnsubscribe(a.endpoint),
  gmailConnect: (n, a) => n.gmailConnect(a),
  gmailDisconnect: (n) => n.gmailDisconnect(),
  telegramLinked: (n, a) => n.telegramLinked(a),
  // From the bot: only the conversation that is linked may unlink it.
  telegramUnlink: (n, a) => { if (!a.chat || n.telegramChat() === a.chat) n.telegramUnlink(); },
  telegramChat: (n) => n.telegramChat(),
  signalConfirm: (n, a) => n.signalConfirm(a.code),
  signalOff: (n) => n.signalOff(),
};

export async function notifyOp(store, user, op, args = {}) {
  const notifier = notifierOf(store);
  notifier.remember(user, args.origin);
  let out;
  if (op === 'signalStart') out = await notifier.signalStart(args.number, (text, number) => sendSignal(store.env, text, number));
  else if (OPS[op]) out = await OPS[op](notifier, args);
  else throw new Error('unknown_op');
  await schedule(store);
  return out === undefined ? null : out;
}

/** After the board changed: a due date may now be sooner than what the alarm waits for. */
export async function notifyWake(store) {
  if (!store.getValue('notify', 'user')) return;
  await schedule(store);
}

export async function notifyAlarm(store) {
  // A store that never used the notifications has nothing to announce (and must not get a board from here).
  if (!store.getValue('notify', 'user')) return;
  try {
    await notifierOf(store).tick();
  } catch (err) {
    console.error('notifications failed', err);
  }
  await schedule(store);
}
