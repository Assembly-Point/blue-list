// The Calendar view's routes under /app/api/calendar. The refresh token stays in the account's store.

import { GoogleAccessError, accessToken, revokeToken } from './google.js';
import { readAgenda, writeEvent } from './calendar.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Returns null for a path that is not one of them. `fetchImpl` is for tests. */
export async function handleCalendar(request, env, url, store, route, configured, fetchImpl = fetch) {
  if (route !== '/calendar' && !route.startsWith('/calendar/')) return null;

  if (route === '/calendar/disconnect' && request.method === 'POST') {
    const connection = await store.calendarConnection();
    await store.disconnectCalendar();
    // Revoking one token withdraws every permission of this app, Drive included: only when Drive is not in use.
    if (connection && !(await store.connection()) && !(store.importConnection && (await store.importConnection()))) await revokeToken(connection.refreshToken, fetchImpl);
    return json({ connected: false });
  }

  const connection = await store.calendarConnection();
  const off = { configured, connected: false, calendars: [], events: [] };
  if (!connection) return request.method === 'GET' ? json(off) : json({ error: 'not_connected' }, 409);

  try {
    const token = await accessToken(env, connection.refreshToken, fetchImpl);
    if (route === '/calendar' && request.method === 'GET') {
      const from = url.searchParams.get('from') || '';
      const to = url.searchParams.get('to') || '';
      if (Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) return json({ error: 'bad_range' }, 400);
      const picked = url.searchParams.get('calendars');
      const agenda = await readAgenda(token, { from, to, ids: picked === null ? null : picked.split(',').filter(Boolean) }, fetchImpl);
      return json({ configured, connected: true, email: connection.email || '', ...agenda });
    }
    if (route === '/calendar/events' && request.method === 'POST') {
      await writeEvent(token, await request.json().catch(() => ({})), fetchImpl);
      return json({ ok: true });
    }
    return json({ error: 'not found' }, 404);
  } catch (err) {
    // Access withdrawn at Google: the view offers to connect again.
    if (err instanceof GoogleAccessError) return request.method === 'GET' ? json({ ...off, error: 'revoked' }) : json({ error: 'revoked' }, 409);
    console.error('calendar failed', err.message);
    return json({ error: String(err.message || err) }, 409);
  }
}
