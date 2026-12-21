// The parts of https://bluelist.io/app that /work and /life do not have: open Google sign-in and the optional
// saves to the person's own Google Drive. Called from index.js for the open app only.
//
//   GET  /app/api/auth/google            sign in (any verified Google account)
//   GET  /app/api/auth/google/callback   ends a sign-in, or a Drive connect (told apart by the signed state)
//   GET  /app/api/auth/google/add        adds another account (accounts.js keeps them all signed in)
//   GET  /app/api/auth/accounts          the accounts signed in on this browser
//   POST /app/api/auth/switch            { email } makes another one current
//   GET  /app/api/auth/google/connect    asks Google for permission to write files this app creates in Drive
//   GET  /app/api/google                 what is connected and when each save last ran (never the token)
//   POST /app/api/google/config          { sheet } switches the Google Sheet copy on or off
//   POST /app/api/google/save            saves now
//   POST /app/api/google/restore         reads the Drive backup back into the board
//   POST /app/api/google/disconnect      forgets the connection and revokes the token
//   GET  /app/api/auth/google/calendar   asks Google for permission to read and write the calendar
//   GET  /app/api/auth/google/gmail      asks Google for permission to send mail as the person (notifications)
//   *    /app/api/calendar/*             the Calendar view (calendar-routes.js)
//   *    /app/api/trello-link/*          the optional two-way sync with a Trello board (trello-routes.js)
//   POST /app/api/erase                  erases the account's data; /app/api/delete-account also signs it out
//   GET  /app/api/export                 the whole account as a JSON file (no Google needed)

import { addAccount, listAccounts, signOut, switchAccount } from './accounts.js';
import { CALENDAR_SCOPES } from './calendar.js';
import { handleCalendar } from './calendar-routes.js';
import { IMPORT_SCOPE, handleDriveImport } from './drive-import.js';
import { GMAIL_SCOPE } from './notify/channels.js';
import { forgetMarks } from './ended.js';
import { handleTrelloLink } from './trello-routes.js';
import { readCookie, verifyJwt } from './jwt.js';
import { RETURN_COOKIE, clearReturnCookie, returnAfterSignIn } from './oauth.js';
import { OPEN_APP, finishGoogleConnect, finishGoogleSignIn, isConfigured, readCallbackState, startGoogleSignIn } from './auth.js';
import { storeOf, jsonResponse } from './api.js';
import { trelloClient } from './trello-sync.js';
import { accessToken, backupDocument, parseBackup, readFileText, revokeToken } from './google.js';

/** Where a signed-in visitor lands: phones get their notes (like Google Keep), larger screens the dashboard. */
export function homeView(request) {
  // The row the user marked as home in the side panel (view-tabs.js).
  const marked = /(?:^|;\s*)bl_home=([a-z]+(?:\?section=[a-z]+)?)(?:;|$)/.exec(request.headers.get('cookie') || '');
  if (marked) return marked[1];
  const hint = request.headers.get('sec-ch-ua-mobile');
  const phone = hint ? hint === '?1' : /iPhone|iPod|Android.+Mobile|Windows Phone/.test(request.headers.get('user-agent') || '');
  return phone ? 'notes' : 'dashboard';
}

function redirect(location, headers = {}) {
  return new Response(null, { status: 302, headers: { location, 'cache-control': 'no-store', ...headers } });
}

/** The sign-in and connect routes. `user` is the signed-in account or null. */
export async function handleAppAuth(request, env, url, user, route) {
  const app = OPEN_APP;
  if (route === '/accounts' && request.method === 'GET') return listAccounts(request, env, user);
  // Switching and signing out are writes: only this very site may ask.
  if (route === '/switch' && request.method === 'POST') return switchAccount(request, env);
  if (route === '/logout' && request.method === 'POST') return signOut(request, env, user);
  if (route === '/google/add') {
    if (!isConfigured(env, app)) return redirect(`${app.prefix}/?signin=unconfigured`);
    return redirect(await startGoogleSignIn(env, request.url, app));
  }
  if (route === '/google') {
    // The landing page button comes straight here: someone already signed in goes to their board.
    if (user) return redirect(`${app.prefix}/${homeView(request)}`);
    if (!isConfigured(env, app)) return redirect(`${app.prefix}/?signin=unconfigured`);
    return redirect(await startGoogleSignIn(env, request.url, app));
  }
  if (route === '/google/connect') {
    if (!user) return redirect(`${app.prefix}/`);
    if (!isConfigured(env, app)) return redirect(`${app.prefix}/settings?section=saves&error=unconfigured#sauvegardes`);
    return redirect(await startGoogleSignIn(env, request.url, app, { sub: user.sub, email: user.email }));
  }
  if (route === '/google/calendar') {
    if (!user) return redirect(`${app.prefix}/`);
    if (!isConfigured(env, app)) return redirect(`${app.prefix}/calendar?error=unconfigured`);
    return redirect(await startGoogleSignIn(env, request.url, app, { sub: user.sub, email: user.email, purpose: 'calendar', scope: CALENDAR_SCOPES.join(' ') }));
  }
  if (route === '/google/gmail') {
    if (!user) return redirect(`${app.prefix}/`);
    if (!isConfigured(env, app)) return redirect(`${app.prefix}/settings?section=notifications&error=unconfigured`);
    return redirect(await startGoogleSignIn(env, request.url, app, { sub: user.sub, email: user.email, purpose: 'gmail', scope: GMAIL_SCOPE }));
  }
  if (route === '/google/import') {
    if (!user) return redirect(`${app.prefix}/`);
    if (!isConfigured(env, app)) return redirect(`${app.prefix}/drive?error=unconfigured`);
    return redirect(await startGoogleSignIn(env, request.url, app, { sub: user.sub, email: user.email, purpose: 'import', scope: IMPORT_SCOPE }));
  }
  if (route === '/google/callback') {
    // The person closed or refused the Google page: back to where they started, nothing was changed.
    let state;
    try {
      state = await readCallbackState(env, request.url);
    } catch {
      return redirect(`${app.prefix}/?signin=failed`);
    }
    if (state.purpose === 'import') return finishImport(request, env, user, state);
    if (state.purpose === 'gmail') return finishGmail(request, env, user, state);
    if (state.purpose === 'calendar') return finishCalendar(request, env, user, state);
    if (state.purpose === 'connect') return finishConnect(request, env, user, state);
    if (url.searchParams.get('error')) return redirect(`${app.prefix}/?signin=failed`);
    try {
      const token = await finishGoogleSignIn(env, request.url, app, state);
      const headers = await addAccount(request, env, token);
      // Signing in to approve an MCP client goes back to that page (oauth.js).
      const back = returnAfterSignIn(readCookie(request, RETURN_COOKIE));
      if (back) headers.append('set-cookie', clearReturnCookie);
      headers.set('location', back || (await afterSignIn(env, request, token)));
      return new Response(null, { status: 302, headers });
    } catch (err) {
      console.error('app sign-in failed', err);
      return redirect(`${app.prefix}/?signin=failed`);
    }
  }
  return null;
}

/** Saving to Drive is the default: an account that never answered goes on to Google's permission page. */
async function afterSignIn(env, request, token) {
  const home = `${OPEN_APP.prefix}/`;
  try {
    const user = await verifyJwt(token, env.SESSION_SECRET);
    if (!(await storeOf({ ...env, APP_NAME: 'app', APP_USER: user }).wantsDrive())) return home;
    return await startGoogleSignIn(env, request.url, OPEN_APP, { sub: user.sub, email: user.email, first: true });
  } catch (err) {
    console.error('drive by default failed', err);
    return home;
  }
}

/** Ends a Drive connect: the refresh token goes to this account's store, never to the browser. */
async function finishConnect(request, env, user, state) {
  // Asked right after sign-in: the answer leads into the app, not to Settings.
  const back = (outcome) => redirect(state.first ? `${OPEN_APP.prefix}/` : `${OPEN_APP.prefix}/settings?section=saves&${outcome}#sauvegardes`);
  const declined = async () => {
    await storeOf({ ...env, APP_USER: user }).declineDrive();
    return back('error=declined');
  };
  if (!user || !state.sub || user.sub !== state.sub) return back('error=connect');
  if (new URL(request.url).searchParams.get('error')) return declined();
  try {
    const granted = await finishGoogleConnect(env, request.url, OPEN_APP, state);
    // Google lets the person untick the permission: without drive.file there is nothing to save with.
    if (!granted.scope.split(' ').some((scope) => scope.endsWith('/auth/drive.file'))) return declined();
    await storeOf({ ...env, APP_USER: user }).connectGoogle({ refreshToken: granted.refreshToken, email: granted.email });
    return back('connected=1');
  } catch (err) {
    console.error('drive connect failed', err);
    return back('error=connect');
  }
}

/** Ends an import connect: back to the Drive view, which shows what happened. */
async function finishImport(request, env, user, state) {
  const back = (outcome) => redirect(`${OPEN_APP.prefix}/drive?${outcome}`);
  if (!user || !state.sub || user.sub !== state.sub) return back('error=connect');
  if (new URL(request.url).searchParams.get('error')) return back('error=declined');
  try {
    const granted = await finishGoogleConnect(env, request.url, OPEN_APP, state);
    if (!granted.scope.split(' ').includes(IMPORT_SCOPE)) return back('error=declined');
    await storeOf({ ...env, APP_USER: user }).connectImport({ refreshToken: granted.refreshToken, email: granted.email });
    return back('connected=1');
  } catch (err) {
    console.error('drive import connect failed', err);
    return back('error=connect');
  }
}

/** Ends a Gmail connect: back to Settings > Notifications, which shows what happened. */
async function finishGmail(request, env, user, state) {
  const back = (outcome) => redirect(`${OPEN_APP.prefix}/settings?section=notifications&${outcome}`);
  if (!user || !state.sub || user.sub !== state.sub) return back('error=connect');
  if (new URL(request.url).searchParams.get('error')) return back('error=declined');
  try {
    const granted = await finishGoogleConnect(env, request.url, OPEN_APP, state);
    if (!granted.scope.split(' ').includes(GMAIL_SCOPE)) return back('error=declined');
    await storeOf({ ...env, APP_USER: user }).notifications(user, 'gmailConnect', { refreshToken: granted.refreshToken, email: granted.email });
    return back('connected=gmail');
  } catch (err) {
    console.error('gmail connect failed', err);
    return back('error=connect');
  }
}

/** Ends a calendar connect: back to the Calendar view, which shows what happened. */
async function finishCalendar(request, env, user, state) {
  const back = (outcome) => redirect(`${OPEN_APP.prefix}/calendar?${outcome}`);
  if (!user || !state.sub || user.sub !== state.sub) return back('error=connect');
  if (new URL(request.url).searchParams.get('error')) return back('error=declined');
  try {
    const granted = await finishGoogleConnect(env, request.url, OPEN_APP, state);
    // Google lets the person untick a permission: both are needed.
    const scopes = granted.scope.split(' ');
    if (!CALENDAR_SCOPES.every((scope) => scopes.includes(scope))) return back('error=declined');
    await storeOf({ ...env, APP_USER: user }).connectCalendar({ refreshToken: granted.refreshToken, email: granted.email });
    return back('connected=1');
  } catch (err) {
    console.error('calendar connect failed', err);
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
  if ((route === '/erase' || route === '/delete-account') && request.method === 'POST') return erase(request, env, store, user, route === '/delete-account');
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
    // Revoking withdraws the calendar too: keep the grant while the calendar uses it.
    if (refreshToken && !(await store.calendarConnection()) && !(await store.importConnection())) await revokeToken(refreshToken);
    return jsonResponse({ connected: false });
  }
  const calendar = await handleCalendar(request, env, url, store, route, isConfigured(env, OPEN_APP));
  if (calendar) return calendar;
  const imported = await handleDriveImport(request, env, url, store, route, isConfigured(env, OPEN_APP));
  if (imported) return imported;
  return handleTrelloLink(request, env, store, route);
}

/**
 * Erases what Blue List keeps for this account and withdraws its Google and Trello access. Files already in the
 * person's Drive are theirs and stay. Deleting the account also forgets its session in this browser.
 */
async function erase(request, env, store, user, deleteAccount) {
  const body = await request.json().catch(() => ({}));
  if (body.confirm !== 'supprimer') return jsonResponse({ error: 'not_confirmed' }, 400);
  const tokens = await store.eraseAll({ keepDriveOff: !deleteAccount, account: deleteAccount });
  forgetMarks(env, user);
  // Best effort: the data is gone either way.
  for (const token of new Set(tokens.google)) await revokeToken(token).catch(() => {});
  if (tokens.trello) await trelloClient(tokens.trello).del(`/tokens/${tokens.trello}`).catch(() => {});
  return deleteAccount ? signOut(new Request(request.url, { headers: request.headers }), env, user) : jsonResponse({ ok: true });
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
