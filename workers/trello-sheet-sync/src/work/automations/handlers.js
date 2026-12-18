// What each block does on the server. Outgoing addresses are limited to the services named here (the generic
// webhook accepts any public https address), and a refusal (4xx) is never retried.

import { PermanentError } from './engine.js';

const HOSTS = {
  discord: (u) => u.hostname === 'discord.com' && u.pathname.startsWith('/api/webhooks/'),
  slack: (u) => u.hostname === 'hooks.slack.com',
  // A public name, never an address or a local name: the Worker must not be aimed at private hosts.
  webhook: (u) => u.hostname.includes('.') && !/^[0-9.]+$/.test(u.hostname) && !u.hostname.startsWith('[') && !/\.(local|internal|localhost)$/.test(u.hostname),
};

export function checkUrl(provider, value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new PermanentError('Adresse invalide');
  }
  if (url.protocol !== 'https:' || !HOSTS[provider](url)) throw new PermanentError('Adresse refusée');
  return url.href;
}

async function post(fetcher, url, body, headers = {}) {
  const res = await fetcher(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), redirect: 'manual' });
  if (res.ok) return res;
  const message = `Le service a répondu ${res.status}`;
  if (res.status === 429 || res.status >= 500) throw new Error(message);
  throw new PermanentError(message);
}

/** `secrets(provider)` gives the decrypted connection or null; `rest` is the board (Trello-like REST). */
export function handlersFor({ model, secrets, rest, boardId, notify, fetcher = fetch }) {
  const text = (inputs, config) => model.fill(config.text, inputs.text);
  const need = async (provider) => {
    const found = await secrets(provider);
    if (!found) throw new PermanentError(`Connectez ${model.provider(provider).name}`);
    return found;
  };
  const call = async (method, path, params) => {
    const res = await rest(method, path, params);
    if (res.status >= 400) throw new PermanentError(typeof res.body === 'string' ? res.body : 'Carte refusée');
    return res.body;
  };
  const same = (a, b) => String(a).trim().toLocaleLowerCase('fr') === String(b).trim().toLocaleLowerCase('fr');

  return {
    async 'card.create'(inputs, config) {
      const lists = await call('GET', `boards/${boardId}/lists`);
      const list = (config.list && lists.find((l) => same(l.name, config.list))) || lists[0];
      if (!list) throw new PermanentError('Aucune liste');
      const name = text(inputs, config).trim().slice(0, 500);
      if (!name) throw new PermanentError('Titre vide');
      await call('POST', 'cards', { idList: list.id, name, pos: 'bottom' });
      return { card: name };
    },
    async 'card.complete'(inputs, config) {
      const name = text(inputs, config).trim();
      const card = (await call('GET', `boards/${boardId}/cards`)).find((c) => same(c.name, name));
      if (!card) throw new PermanentError(`Aucune carte « ${name.slice(0, 60)} »`);
      await call('PUT', `cards/${card.id}`, { dueComplete: true });
      return { card: card.name };
    },
    wait(inputs, config) {
      const minutes = Math.min(Math.max(Number(config.minutes) || 0, 0), 7 * 24 * 60);
      return { text: inputs.text, waitMs: minutes * 60 * 1000 };
    },
    async 'assistant.ask'(inputs, config) {
      const { key, model: chosen } = await need('assistant');
      const res = await post(fetcher, 'https://openrouter.ai/api/v1/chat/completions', {
        model: chosen || 'openrouter/auto',
        max_tokens: 500,
        messages: [{ role: 'system', content: 'Réponds en français du Québec, brièvement, sans préambule.' }, { role: 'user', content: text(inputs, config).slice(0, 4000) }],
      }, { authorization: `Bearer ${key}` });
      const answer = (await res.json()).choices?.[0]?.message?.content;
      if (!answer) throw new Error('Réponse vide');
      return { answer: String(answer).trim() };
    },
    /** Through the account's own notification channels (Settings > Notifications). */
    async 'notify.send'(inputs, config) {
      if (!notify) throw new PermanentError('Notifications indisponibles');
      const [title, ...rest] = text(inputs, config).trim().split('\n');
      if (!title) throw new PermanentError('Message vide');
      await notify({ kind: 'automation', title, body: rest.join('\n'), url: '/app/automations' });
      return {};
    },
    async 'telegram.send'(inputs, config) {
      const { token, chat } = await need('telegram');
      if (!chat) throw new PermanentError('Écrivez d’abord un message à votre bot');
      await post(fetcher, `https://api.telegram.org/bot${token}/sendMessage`, { chat_id: chat, text: text(inputs, config).slice(0, 4000) });
      return {};
    },
    async 'discord.send'(inputs, config) {
      const { url } = await need('discord');
      await post(fetcher, checkUrl('discord', url), { content: text(inputs, config).slice(0, 2000), allowed_mentions: { parse: [] } });
      return {};
    },
    async 'slack.send'(inputs, config) {
      const { url } = await need('slack');
      await post(fetcher, checkUrl('slack', url), { text: text(inputs, config).slice(0, 4000) });
      return {};
    },
    async 'webhook.send'(inputs, config) {
      const { url } = await need('webhook');
      await post(fetcher, checkUrl('webhook', url), { text: text(inputs, config).slice(0, 4000) });
      return {};
    },
  };
}
