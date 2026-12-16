// The settings page side of the Trello sync (the merge itself is trello-sync.js):
//   GET  /app/api/trello-link              what is linked and when it last synced (never the token)
//   GET  /app/api/trello-link/boards       the boards the token can see
//   POST /app/api/trello-link/token        { token } given by Trello's permission page
//   POST /app/api/trello-link/board        { boardId } links that board and syncs
//   POST /app/api/trello-link/sync         syncs now
//   POST /app/api/trello-link/disconnect   forgets the link and revokes the token

import { jsonResponse } from './api.js';
import { TrelloAccessError, emptyLink, trelloClient } from './trello-sync.js';

const boardsOf = (token) => trelloClient(token).get('/members/me/boards', { filter: 'open', fields: 'name' });

export async function handleTrelloLink(request, env, store, route) {
  if (route !== '/trello-link' && !route.startsWith('/trello-link/')) return null;
  const action = `${request.method} ${route.slice('/trello-link'.length)}`;
  if (action === 'GET ') return jsonResponse(await store.trelloView());
  const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
  try {
    if (action === 'POST /token') {
      const token = String(body.token || '').trim();
      if (!/^[A-Za-z0-9_-]{20,200}$/.test(token)) return jsonResponse({ error: 'bad_token' }, 400);
      await trelloClient(token).get('/members/me', { fields: 'id' });
      await store.saveTrelloLink(emptyLink(token));
      return jsonResponse(await store.trelloView());
    }
    if (action === 'POST /disconnect') {
      const token = await store.unlinkTrello();
      // Best effort: the copy here is gone either way.
      if (token) await trelloClient(token).del(`/tokens/${token}`).catch(() => {});
      return jsonResponse({ linked: false });
    }
    const link = await store.trelloLink();
    if (!link) return jsonResponse({ error: 'not_linked' }, 409);
    if (action === 'GET /boards') return jsonResponse({ boards: (await boardsOf(link.token)).map((b) => ({ id: b.id, name: b.name })) });
    if (action === 'POST /board') {
      const found = (await boardsOf(link.token)).find((b) => b.id === body.boardId);
      if (!found) return jsonResponse({ error: 'board_missing' }, 409);
      await store.saveTrelloLink(emptyLink(link.token, found));
      return jsonResponse(await store.syncTrello());
    }
    if (action === 'POST /sync') return jsonResponse(await store.syncTrello());
  } catch (err) {
    if (err instanceof TrelloAccessError) return jsonResponse({ error: 'revoked' }, 409);
    console.error('trello link failed', err.message);
    return jsonResponse({ error: 'failed' }, 502);
  }
  return jsonResponse({ error: 'not found' }, 404);
}
