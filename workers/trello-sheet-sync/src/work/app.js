// The parts of https://bluelist.io/app that /work and /life do not have: open Google sign-in and the optional
// saves to the person's own Google Drive. Called from index.js for the open app only.
//
//   GET  /app/api/auth/google            sign in (any verified Google account)
//   GET  /app/api/auth/google/callback   ends a sign-in, or a Drive connect (told apart by the signed state)
//   GET  /app/api/auth/google/connect    asks Google for permission to write files this app creates in Drive
//   GET  /app/api/google                 what is connected and when each save last ran (never the token)
//   POST /app/api/google/config          { sheet } switches the Google Sheet copy on or off
//   POST /app/api/google/save            saves now
//   POST /app/api/google/restore         reads the Drive backup back into the board
//   POST /app/api/google/disconnect      forgets the connection and revokes the token
//   GET  /app/api/export                 the whole account as a JSON file (no Google needed)

import { OPEN_APP, finishGoogleConnect, finishGoogleSignIn, isConfigured, readCallbackState, sessionCookie, startGoogleSignIn } from './auth.js';
import { storeOf, jsonResponse } from './api.js';
import { accessToken, backupDocument, parseBackup, readFileText, revokeToken } from './google.js';

function redirect(location, headers = {}) {
  return new Response(null, { status: 302, headers: { location, 'cache-control': 'no-store', ...headers } });
}

/** The sign-in and connect routes. `user` is the signed-in account or null. */
export async function handleAppAuth(request, env, url, user, route) {
  const app = OPEN_APP;
  if (route === '/google') {
    // The landing page button comes straight here: someone already signed in goes to their board.
    if (user) return redirect(`${app.prefix}/dashboard`);
    if (!isConfigured(env, app)) return redirect(`${app.prefix}/?signin=unconfigured`);
    return redirect(await startGoogleSignIn(env, request.url, app));
  }
  if (route === '/google/connect') {
    if (!user) return redirect(`${app.prefix}/`);
    if (!isConfigured(env, app)) return redirect(`${app.prefix}/settings?section=saves&error=unconfigured#sauvegardes`);
    return redirect(await startGoogleSignIn(env, request.url, app, { sub: user.sub, email: user.email }));
  }
  if (route === '/google/callback') {
    // The person closed or refused the Google page: back to where they started, nothing was changed.
    let state;
    try {
      state = await readCallbackState(env, request.url);
    } catch {
      return redirect(`${app.prefix}/?signin=failed`);
    }
    if (state.purpose === 'connect') return finishConnect(request, env, user, state);
    if (url.searchParams.get('error')) return redirect(`${app.prefix}/?signin=failed`);
    try {
      const token = await finishGoogleSignIn(env, request.url, app, state);
      return redirect(`${app.prefix}/`, { 'set-cookie': sessionCookie(token, request.url, undefined, app) });
    } catch (err) {
      console.error('app sign-in failed', err);
      return redirect(`${app.prefix}/?signin=failed`);
    }
  }
  return null;
}

/** Ends a Drive connect: the refresh token goes to this account's store, never to the browser. */
async function finishConnect(request, env, user, state) {
  const back = (outcome) => redirect(`${OPEN_APP.prefix}/settings?section=saves&${outcome}#sauvegardes`);
  if (!user || !state.sub || user.sub !== state.sub) return back('error=connect');
  if (new URL(request.url).searchParams.get('error')) return back('error=declined');
  try {
    const granted = await finishGoogleConnect(env, request.url, OPEN_APP, state);
    // Google lets the person untick the permission: without drive.file there is nothing to save with.
    if (!granted.scope.split(' ').some((scope) => scope.endsWith('/auth/drive.file'))) return back('error=declined');
    await storeOf({ ...env, APP_USER: user }).connectGoogle({ refreshToken: granted.refreshToken, email: granted.email });
    return back('connected=1');
  } catch (err) {
    console.error('drive connect failed', err);
    return back('error=connect');
  }
}

const filename = () => `blue-list-${new Date().toISOString().slice(0, 10)}.json`;

/** The Google save routes and the export. Returns null for a path that is not one of them. */
export async function handleAppApi(request, env, url, user) {
  const base = `${OPEN_APP.prefix}/api`;
  const scoped = { ...env, APP_USER: user };
  const store = storeOf(scoped);
  const route = url.pathname.slice(base.length);

  if (route === '/export' && request.method === 'GET') {
    const doc = backupDocument({ ...(await store.exportAccount(user)), savedAt: new Date().toISOString() });
    return new Response(JSON.stringify(doc, null, 2), { headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="${filename()}"`, 'cache-control': 'no-store' } });
  }
  if (route === '/google' && request.method === 'GET') return jsonResponse({ configured: isConfigured(env, OPEN_APP), ...(await store.connectionView()) });
  if (route === '/google/config' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    try {
      await store.configureGoogle({ sheet: body.sheet });
    } catch (err) {
      return jsonResponse({ error: String(err.message || err) }, 409);
    }
    return jsonResponse(await store.connectionView());
  }
  if (route === '/google/save' && request.method === 'POST') {
    try {
      return jsonResponse(await store.saveNow(user));
    } catch (err) {
      return jsonResponse({ error: String(err.message || err) }, 409);
    }
  }
  if (route === '/google/restore' && request.method === 'POST') return restore(env, store, user);
  if (route === '/google/disconnect' && request.method === 'POST') {
    const refreshToken = await store.disconnectGoogle();
    if (refreshToken) await revokeToken(refreshToken);
    return jsonResponse({ connected: false });
  }
  return null;
}

/** Reads the backup file from Drive and replaces the board with it. */
async function restore(env, store, user) {
  const connection = await store.connection();
  if (!connection || !connection.drive || !connection.drive.fileId) return jsonResponse({ error: 'no_backup' }, 409);
  try {
    const token = await accessToken(env, connection.refreshToken);
    const backup = parseBackup(await readFileText(token, connection.drive.fileId));
    await store.restoreAccount(user, backup);
    return jsonResponse({ ok: true });
  } catch (err) {
    const code = String(err.message || err);
    return jsonResponse({ error: ['backup_missing', 'not_a_backup', 'backup_version', 'backup_other_account', 'backup_too_large'].includes(code) ? code : 'restore_failed' }, 409);
  }
}
