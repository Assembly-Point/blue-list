// Google sign-in for /work (OIDC code flow with PKCE), same approach as /storage.
// Only the addresses in WORK_ALLOWED_EMAILS get a session cookie scoped to /work.
// The id token comes straight from Google's token endpoint over TLS, so its claims are checked
// (issuer, audience, expiry, nonce, verified email) without fetching the signing keys.

import { b64urlEncode, decodeJwtPayload, randomToken, readCookie, signJwt, verifyJwt } from './jwt.js';

export const SESSION_COOKIE = 'work_session';
export const WORK_APP = { name: 'work', prefix: '/work', cookie: SESSION_COOKIE };
/** The public app at bluelist.io/app: any verified Google account may sign in, each gets a board of its own. */
export const OPEN_APP = { name: 'app', prefix: '/app', cookie: 'app_session', open: true };
/** The only Google permission asked, and only when the person turns on a save: files this app created in Drive. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const SESSION_DAYS = 60;
const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';

export class NotAllowedError extends Error {}

export function allowedEmails(env) {
  return String(env.WORK_ALLOWED_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isConfigured(env, app = WORK_APP) {
  const hasGoogle = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.SESSION_SECRET);
  return hasGoogle && (app.open || allowedEmails(env).length > 0);
}

export const redirectUri = (origin, app = WORK_APP) => `${origin}${app.prefix}/api/auth/google/callback`;

/**
 * The Google sign-in address. With `connect` it asks for Drive access instead of only the identity: the same
 * callback receives both, told apart by the signed state (`purpose`), so the OAuth client needs one redirect URI.
 * `connect.scope` and `connect.purpose` ask for something else than Drive (the calendar).
 * `sub` pins a connect to the signed-in account, so a refresh token can never land on someone else's board.
 */
export async function startGoogleSignIn(env, requestUrl, app = WORK_APP, connect = null) {
  const { origin } = new URL(requestUrl);
  const verifier = randomToken();
  const nonce = randomToken();
  const state = await signJwt({ verifier, nonce, purpose: connect ? connect.purpose || 'connect' : 'signin', sub: connect ? connect.sub : undefined, first: connect && connect.first ? true : undefined }, env.SESSION_SECRET, 600);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(origin, app),
    response_type: 'code',
    scope: connect ? `openid email ${connect.scope || DRIVE_SCOPE}` : 'openid email profile',
    prompt: connect ? 'consent' : 'select_account',
    state,
    nonce,
    code_challenge: b64urlEncode(new Uint8Array(digest)),
    code_challenge_method: 'S256',
  });
  if (connect) {
    // offline: a refresh token, so the save can run later with the tab closed
    params.set('access_type', 'offline');
    // No include_granted_scopes: a wider scope granted to this client earlier would bring back Google's
    // "unverified app" warning.
    if (connect.email) params.set('login_hint', connect.email);
  }
  return `${AUTHORIZE}?${params}`;
}

/** Checks the claims of the id token and returns the session payload; throws NotAllowedError for a stranger. */
export function sessionFromIdToken(env, idToken, nonce, now = Date.now(), app = WORK_APP) {
  const claims = decodeJwtPayload(idToken);
  if (claims.iss !== 'https://accounts.google.com' && claims.iss !== 'accounts.google.com') throw new Error('Unexpected token issuer');
  if (claims.aud !== env.GOOGLE_CLIENT_ID) throw new Error('Token was issued for another application');
  if (typeof claims.exp !== 'number' || claims.exp * 1000 < now) throw new Error('Identity token expired');
  if (claims.nonce !== nonce) throw new Error('Sign-in nonce did not match');
  if (typeof claims.email !== 'string' || claims.email_verified === false) throw new Error('No verified email address');
  if (!app.open && !allowedEmails(env).includes(claims.email.toLowerCase())) throw new NotAllowedError(claims.email);
  if (app.open && (typeof claims.sub !== 'string' || !claims.sub)) throw new Error('No account id in the identity token');
  return {
    email: claims.email,
    name: typeof claims.name === 'string' ? claims.name : null,
    picture: typeof claims.picture === 'string' ? claims.picture : null,
    sub: typeof claims.sub === 'string' ? claims.sub : undefined,
  };
}

/** The signed state of a callback (what we put in it when the sign-in started), or throws. */
export async function readCallbackState(env, requestUrl) {
  const state = new URL(requestUrl).searchParams.get('state');
  const payload = state ? await verifyJwt(state, env.SESSION_SECRET) : null;
  if (!payload || typeof payload.verifier !== 'string' || typeof payload.nonce !== 'string') throw new Error('Bad sign-in state');
  return payload;
}

/** Trades the authorization code for Google's tokens (PKCE verifier from the signed state). */
async function exchangeCode(env, requestUrl, app, payload) {
  const url = new URL(requestUrl);
  const code = url.searchParams.get('code');
  if (!code) throw new Error('Sign-in did not return an authorization code');
  const res = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri(url.origin, app),
      code_verifier: payload.verifier,
    }),
  });
  if (!res.ok) throw new Error('Google rejected the authorization code');
  const tokens = await res.json();
  if (!tokens.id_token) throw new Error('Google did not return an identity token');
  return tokens;
}

export async function finishGoogleSignIn(env, requestUrl, app = WORK_APP, payload = null) {
  const state = payload || (await readCallbackState(env, requestUrl));
  const tokens = await exchangeCode(env, requestUrl, app, state);
  const user = sessionFromIdToken(env, tokens.id_token, state.nonce, Date.now(), app);
  return signJwt(user, env.SESSION_SECRET, SESSION_DAYS * 86400);
}

/**
 * Ends a Drive connect: returns the refresh token and the granted scope. The identity in the token must be the
 * account that started the connect (the `sub` pinned in the state), or the token is refused.
 */
export async function finishGoogleConnect(env, requestUrl, app, payload) {
  const tokens = await exchangeCode(env, requestUrl, app, payload);
  const user = sessionFromIdToken(env, tokens.id_token, payload.nonce, Date.now(), app);
  if (!payload.sub || user.sub !== payload.sub) throw new Error('Connect was started by another account');
  if (!tokens.refresh_token) throw new Error('Google did not return a refresh token');
  return { refreshToken: tokens.refresh_token, scope: String(tokens.scope || ''), email: user.email };
}

/**
 * Local development only: WORK_DEV_USER signs in without Google. It counts only when nothing real sits behind the
 * Worker (TRELLO_API_BASE points at a local fake), so setting it on the deployed Worker does nothing.
 */
export function isDevMode(env) {
  if (!env.WORK_DEV_USER || !env.TRELLO_API_BASE) return false;
  try {
    return ['localhost', '127.0.0.1'].includes(new URL(env.TRELLO_API_BASE).hostname);
  } catch {
    return false;
  }
}

/** The origin the browser used (the Host header in development, where wrangler shows the production host in the URL). */
export function publicOrigin(request, env) {
  const url = new URL(request.url);
  return isDevMode(env) && request.headers.get('host') ? `http://${request.headers.get('host')}` : url.origin;
}

/**
 * Local development of the open app: WORK_DEV_USER signs in without Google, but only when the request itself
 * came to localhost, so setting the variable on the deployed Worker does nothing.
 */
function isLocalDevRequest(request, env) {
  if (!env.WORK_DEV_USER) return false;
  // `wrangler dev` shows the production host in the URL and the Host header; the host the browser really used
  // is in mf-original-hostname. In production WORK_DEV_USER is not set, so none of this can matter there.
  const names = [new URL(request.url).hostname, request.headers.get('host'), request.headers.get('mf-original-hostname')];
  return names.some((name) => ['localhost', '127.0.0.1'].includes(String(name || '').replace(/:\d+$/, '')));
}

/**
 * The signed-in user, or null. For the allowlisted apps the allowlist is re-checked on every request so removing
 * an address takes effect at once; the open app only needs a valid session with an account id.
 */
export async function readSession(request, env, app = WORK_APP) {
  if (app.open && isLocalDevRequest(request, env)) return { email: env.WORK_DEV_USER, name: 'Dev', picture: null, sub: 'dev' };
  if (!app.open && isDevMode(env)) return { email: env.WORK_DEV_USER, name: 'Dev', picture: null };
  const payload = await verifyJwt(readCookie(request, app.cookie), env.SESSION_SECRET);
  if (!payload || typeof payload.email !== 'string') return null;
  if (app.open) {
    if (typeof payload.sub !== 'string' || !payload.sub) return null;
    return { email: payload.email, name: payload.name || null, picture: payload.picture || null, sub: payload.sub, iat: payload.iat };
  }
  if (!allowedEmails(env).includes(payload.email.toLowerCase())) return null;
  return { email: payload.email, name: payload.name || null, picture: payload.picture || null };
}

export function sessionCookie(token, requestUrl, maxAge = SESSION_DAYS * 86400, app = WORK_APP) {
  const secure = new URL(requestUrl).protocol === 'https:' ? '; Secure' : '';
  return `${app.cookie}=${encodeURIComponent(token)}; Path=${app.prefix}; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
