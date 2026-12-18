// HTTP side of the automations, for the open app only.
//
//   GET  /app/api/automations               flows, connections (no secrets), runs, incoming webhook addresses
//   PUT  /app/api/automations               { flows }
//   POST /app/api/automations/connect       { provider, values }
//   POST /app/api/automations/disconnect    { provider }
//   POST /app/api/automations/run           { id, text } runs one workflow for real
//   POST /app/api/hook/<signed token>       no session: Telegram and webhook triggers
//
// The work itself runs in the account's WorkStore (automations(op) and its alarm).

import { jsonResponse, storeOf } from '../api.js';
import { hookToken, readHookToken } from './crypto.js';

const MAX_BODY = 8 * 1024;

async function readBody(request, limit) {
  const text = await request.text();
  if (text.length > limit) throw new Error('too_large');
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function registerTelegram(env, user, origin, bot) {
  const token = await hookToken(env.SESSION_SECRET, { sub: user.sub, kind: 'telegram' });
  const res = await fetch(`https://api.telegram.org/bot${bot}/setWebhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: `${origin}/app/api/hook/${token}`, secret_token: token.split('.')[1], allowed_updates: ['message'] }),
  });
  if (!res.ok) throw new Error('telegram_refused');
}

export async function handleAutomations(request, env, url, user, route, origin) {
  if (route !== '/automations' && !route.startsWith('/automations/')) return null;
  const store = storeOf(env);
  const call = (op, args) => store.automations(user, op, args);
  const view = async () => {
    const out = await call('view');
    out.hooks = {};
    for (const flow of out.flows) {
      if (flow.nodes.some((n) => n.type === 'webhook.in')) out.hooks[flow.id] = `${origin}/app/api/hook/${await hookToken(env.SESSION_SECRET, { sub: user.sub, kind: 'webhook', flow: flow.id })}`;
    }
    return jsonResponse(out);
  };
  try {
    if (route === '/automations' && request.method === 'GET') return await view();
    const body = await readBody(request, 200 * 1024);
    if (route === '/automations' && request.method === 'PUT') await call('save', { flows: body.flows });
    else if (route === '/automations/connect' && request.method === 'POST') {
      const saved = await call('connect', { provider: body.provider, values: body.values });
      if (body.provider === 'telegram') await registerTelegram(env, user, origin, saved.secretValue);
    } else if (route === '/automations/disconnect' && request.method === 'POST') await call('disconnect', { provider: body.provider });
    else if (route === '/automations/run' && request.method === 'POST') await call('run', { id: body.id, text: body.text });
    else return jsonResponse({ error: 'not found' }, 404);
    return await view();
  } catch (err) {
    return jsonResponse({ error: String(err.message || err) }, 409);
  }
}

/** A call from outside. The signed address names the account; nothing of the account is returned. */
export async function handleHook(request, env, url) {
  if (request.method !== 'POST') return jsonResponse({ error: 'not found' }, 404);
  const hook = await readHookToken(env.SESSION_SECRET, url.pathname.split('/').pop());
  if (!hook) return jsonResponse({ error: 'not found' }, 404);
  if (hook.kind === 'telegram' && request.headers.get('x-telegram-bot-api-secret-token') !== hook.mac) return jsonResponse({ error: 'not found' }, 404);
  const store = env.WORK_STORE.get(env.WORK_STORE.idFromName(`app:${hook.sub}`));
  try {
    const body = await readBody(request, MAX_BODY);
    if (hook.kind === 'telegram') {
      const message = body && body.message;
      if (message && message.text) await store.automations({ sub: hook.sub }, 'telegram', { chat: String(message.chat.id), text: message.text });
      return jsonResponse({ ok: true });
    }
    const text = typeof body === 'string' ? body : body.text || body.message || JSON.stringify(body);
    await store.automations({ sub: hook.sub }, 'hook', { id: hook.flow, text: String(text) });
    return jsonResponse({ ok: true });
  } catch (err) {
    // Telegram repeats anything but 200: a full queue is accepted and dropped.
    return jsonResponse({ error: String(err.message || err) }, hook.kind === 'telegram' ? 200 : 429);
  }
}
