// Several Google accounts signed in to /app in one browser, like Google's account switcher.
// `app_session` stays the active account; `app_accounts` keeps one signed session per account (joined by "~"),
// so switching never goes back to Google.

import { OPEN_APP, sessionCookie } from './auth.js';
import { readCookie, verifyJwt } from './jwt.js';

export const ACCOUNTS_COOKIE = 'app_accounts';
/** About 400 bytes per session: five stay well under the 4 KB cookie limit. */
export const MAX_ACCOUNTS = 5;

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

/** The signed-in accounts of this browser, valid sessions only, in the order they were added. */
export async function readAccounts(request, env) {
  const tokens = [...readCookie(request, ACCOUNTS_COOKIE).split('~'), readCookie(request, OPEN_APP.cookie)];
  const list = [];
  for (const token of tokens) {
    const user = token ? await verifyJwt(token, env.SESSION_SECRET) : null;
    if (!user || !user.sub || !user.email) continue;
    const at = list.findIndex((a) => a.user.sub === user.sub);
    if (at < 0) list.push({ token, user });
    else list[at] = { token, user };
  }
  return list;
}

function listCookie(accounts, requestUrl) {
  const tokens = accounts.map((a) => a.token).join('~');
  const cookie = sessionCookie(tokens, requestUrl, tokens ? undefined : 0, { ...OPEN_APP, cookie: ACCOUNTS_COOKIE });
  return cookie.replace(/%7E/g, '~');
}

/** Headers that make `active` the current account and remember `accounts`. */
function cookies(accounts, active, requestUrl) {
  const headers = new Headers({ 'cache-control': 'no-store' });
  headers.append('set-cookie', sessionCookie(active ? active.token : '', requestUrl, active ? undefined : 0, OPEN_APP));
  headers.append('set-cookie', listCookie(accounts, requestUrl));
  return headers;
}

/** After a Google sign-in: the new account joins the others and becomes the current one. */
export async function addAccount(request, env, token) {
  const user = await verifyJwt(token, env.SESSION_SECRET);
  const others = (await readAccounts(request, env)).filter((a) => a.user.sub !== user.sub);
  const active = { token, user };
  return cookies([...others.slice(-(MAX_ACCOUNTS - 1)), active], active, request.url);
}

const json = (body, status, headers = new Headers({ 'cache-control': 'no-store' })) => {
  headers.set('content-type', 'application/json');
  return new Response(JSON.stringify(body), { status, headers });
};

/** What the menu shows: never a token nor the account id. */
export async function listAccounts(request, env, current) {
  const accounts = await readAccounts(request, env);
  return json({ accounts: accounts.map(({ user }) => ({ email: user.email, name: user.name || null, picture: user.picture || null, active: Boolean(current && same(current.email, user.email)) })) }, 200);
}

export async function switchAccount(request, env) {
  const body = await request.json().catch(() => ({}));
  const accounts = await readAccounts(request, env);
  const active = accounts.find((a) => same(a.user.email, body.email));
  if (!active) return json({ error: 'unknown_account' }, 404);
  return json({ ok: true }, 200, cookies(accounts, active, request.url));
}

/** Signs out the current account (the next one takes over), or every account with `{ all: true }`. */
export async function signOut(request, env, current) {
  const body = await request.json().catch(() => ({}));
  const accounts = body.all ? [] : (await readAccounts(request, env)).filter((a) => !current || !same(current.email, a.user.email));
  const next = accounts[0] || null;
  return json({ ok: true, next: next ? next.user.email : null }, 200, cookies(accounts, next, request.url));
}
