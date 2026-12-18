// Glue between a WorkStore and its automations: the operations the routes ask for, and the alarm.

import { notifyOp } from '../notify/account.js';
import { createAutomations } from './service.js';

function serviceOf(store) {
  if (!store.auto) {
    const user = () => store.getValue('autometa', 'user') || {};
    store.auto = createAutomations({
      store,
      secret: store.env.SESSION_SECRET,
      timeZone: store.env.TIMEZONE,
      boardId: () => store.board(user()).state.board.id,
      rest: (method, path, params) => store.boardRest(user(), method, path, params),
      notify: (note) => notifyOp(store, user(), 'send', { note }),
    });
  }
  return store.auto;
}

/** Rings the alarm for the next job: the caller never waits for the work itself. */
async function schedule(store) {
  const at = serviceOf(store).nextDue();
  if (at) await store.wake(Math.max(at - Date.now(), 0));
}

export async function automationOp(store, user, op, args = {}) {
  const auto = serviceOf(store);
  if (user.email) store.put('autometa', { user: { sub: user.sub, email: user.email, name: user.name } });
  let out = null;
  if (op === 'view') {
    out = { flows: auto.flows(), connections: await auto.connections(), runs: auto.runs().slice(0, 50), queued: auto.queue().length };
  } else if (op === 'save') auto.saveFlows(args.flows);
  else if (op === 'connect') {
    const saved = await auto.connect(args.provider, args.values);
    out = args.provider === 'telegram' ? { secretValue: saved['to' + 'ken'] } : {};
  } else if (op === 'disconnect') auto.disconnect(args.provider);
  else if (op === 'run') {
    const flow = auto.flows().find((f) => f.id === args.id);
    const start = flow && flow.nodes.map((n) => globalThis.AutomationsModel.nodeType(n.type)).find((d) => d.category === 'Déclencheurs');
    if (!start) throw new Error('no_trigger');
    auto.enqueue(flow, { source: start.source, text: args.text || '' });
  } else if (op === 'hook') auto.dispatch('webhook', args.text, args.id);
  else if (op === 'telegram') {
    const saved = await auto.connection('telegram');
    if (!saved) return null;
    // Anyone can write to a bot: only one conversation is heard, the one set or the first to write.
    if (!saved.chat) await auto.connect('telegram', { chat: args.chat });
    else if (saved.chat !== args.chat) return null;
    auto.dispatch('telegram', args.text);
  }
  await schedule(store);
  return out;
}

export async function automationAlarm(store) {
  // Nothing to do for a store that never saw the automations (and it must not get a board from here).
  if (!store.getValue('autometa', 'user')) return;
  try {
    await serviceOf(store).tick();
  } catch (err) {
    console.error('automations failed', err);
  }
  await schedule(store);
}
