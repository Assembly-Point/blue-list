// OAuth 2.1 for the MCP server of the open app, so that claude.ai, ChatGPT and other MCP clients connect with a
// Google sign-in and an approval instead of a pasted key. Public clients only: PKCE (S256), no client secret.
//   /.well-known/oauth-protected-resource[/app/api/v1/mcp]   where to sign in (RFC 9728)
//   /.well-known/oauth-authorization-server                  the endpoints below (RFC 8414)
//   POST /app/oauth/register    dynamic client registration (RFC 7591), stateless: the client id carries the data
//   /app/oauth/authorize        sign in, then approve (GET shows the page, POST answers it)
//   POST /app/oauth/token       authorization_code and refresh_token (rotated; a reused one ends the connection)
// Only /app: the well-known addresses live at the root of a domain, and /work and /life do not own theirs.
// Codes and grants live in the account's own store (bucket `oauth`, hidden from exports, erased with the data).
// Only SHA-256 hashes of the secrets are kept.

import { accountPart } from './api-v1-model.js';
import { b64urlEncode, randomToken, signJwt, verifyJwt } from './jwt.js';
import { consentPage, oauthErrorPage } from './oauth-page.js';

const BUCKET = 'oauth';
export const CODE_SECONDS = 5 * 60;
export const ACCESS_SECONDS = 60 * 60;
export const REFRESH_SECONDS = 90 * 86400;
const CLIENT_SECONDS = 10 * 365 * 86400;
const MAX_GRANTS = 20;
const SCOPE = 'tasks';
const RETURN_COOKIE = 'app_return';
const AUTHORIZE_PATH = '/app/oauth/authorize';
const PARAMS = ['response_type', 'client_id', 'redirect_uri', 'state', 'code_challenge', 'code_challenge_method', 'scope', 'resource'];

const CORS = { 'access-control-allow-origin': '*' };
const PREFLIGHT = { ...CORS, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version', 'access-control-max-age': '86400' };

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS } });
const oauthError = (error, description, status = 400) => json({ error, error_description: description }, status);
// Never framed (the approval button must not be clickjacked). `same-origin` keeps the Origin header on the form post.
const PAGE_HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'content-security-policy': "frame-ancestors 'none'", 'referrer-policy': 'same-origin' };
const page = (html, status = 200, headers = {}) => new Response(html, { status, headers: { ...PAGE_HEADERS, ...headers } });

export const mcpUrl = (origin) => `${origin}/app/api/v1/mcp`;
export const resourceMetadataUrl = (origin) => `${origin}/.well-known/oauth-protected-resource/app/api/v1/mcp`;

async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}
const hashOf = async (text) => b64urlEncode(await sha256(text));

/** Its own signing key: a client id must never pass for a session cookie, or the other way round. */
const signingKey = (env) => (env.SESSION_SECRET ? `${env.SESSION_SECRET}|oauth` : '');

const storeFor = (env, account) => env.WORK_STORE.get(env.WORK_STORE.idFromName(`app:${account}`));

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

/** `bl<kind>_<account>_<grant id or nothing>.<secret>`: the account part says which store to open. */
function parseToken(raw, prefix) {
  const match = /^([a-z]{4})_([A-Za-z0-9]{1,64})_(?:([a-f0-9]{24})_)?([A-Za-z0-9_-]{43})$/.exec(String(raw || ''));
  return match && match[1] === prefix ? { account: match[2], grant: match[3] || null, secret: match[4] } : null;
}

export function discovery(origin, pathname) {
  if (pathname.startsWith('/.well-known/oauth-protected-resource')) {
    return { resource: mcpUrl(origin), authorization_servers: [origin], scopes_supported: [SCOPE], bearer_methods_supported: ['header'], resource_name: 'Blue List' };
  }
  if (pathname.startsWith('/.well-known/oauth-authorization-server')) {
    return {
      issuer: origin,
      authorization_endpoint: `${origin}${AUTHORIZE_PATH}`,
      token_endpoint: `${origin}/app/oauth/token`,
      registration_endpoint: `${origin}/app/oauth/register`,
      scopes_supported: [SCOPE],
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      authorization_response_iss_parameter_supported: true,
    };
  }
  return null;
}

export function handleWellKnown(request, origin) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: PREFLIGHT });
  const body = discovery(origin, new URL(request.url).pathname);
  return body ? json(body) : json({ error: 'not found' }, 404);
}

const isLoopback = (url) => ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);

/** https anywhere, http on this computer only, or an app's own scheme (cursor://...). Never a script or a file. */
export function validRedirect(value) {
  if (typeof value !== 'string' || value.length > 500) return false;
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.hash || url.username || url.password) return false;
  if (url.protocol === 'https:') return true;
  if (url.protocol === 'http:') return isLoopback(url);
  return !['javascript:', 'data:', 'file:', 'vbscript:', 'blob:', 'about:', 'ws:', 'wss:', 'ftp:'].includes(url.protocol);
}

/** Exact match, except that a program on this computer picks its port at each start (RFC 8252). */
function sameRedirect(registered, asked) {
  if (registered === asked) return true;
  try {
    const a = new URL(registered);
    const b = new URL(asked);
    if (a.protocol !== 'http:' || !isLoopback(a)) return false;
    a.port = b.port = '';
    return a.href === b.href;
  } catch {
    return false;
  }
}

async function register(request, env) {
  let body;
  try {
    const text = await request.text();
    body = text.length <= 10000 ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  const uris = body && body.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 5 || !uris.every(validRedirect)) return oauthError('invalid_redirect_uri', 'redirect_uris: 1 to 5 https, loopback or app addresses');
  const name = String(body.client_name || '').trim().slice(0, 80) || 'Application MCP';
  const clientId = await signJwt({ kind: 'client', name, uris }, signingKey(env), CLIENT_SECONDS);
  return json({ client_id: clientId, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: name, redirect_uris: uris, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }, 201);
}

async function clientOf(env, clientId) {
  const payload = await verifyJwt(clientId, signingKey(env));
  return payload && payload.kind === 'client' && Array.isArray(payload.uris) ? { name: payload.name, uris: payload.uris } : null;
}

/** Checks an authorization request. `fatal` is shown here: an unverified address is never redirected to. */
async function readRequest(env, origin, params) {
  const client = await clientOf(env, params.client_id);
  if (!client) return { fatal: 'Cette application n’est pas reconnue. Retirez-la puis ajoutez-la de nouveau.' };
  if (!validRedirect(params.redirect_uri) || !client.uris.some((u) => sameRedirect(u, params.redirect_uri))) return { fatal: 'L’adresse de retour ne correspond pas à cette application.' };
  let error = null;
  if (params.response_type !== 'code') error = 'unsupported_response_type';
  else if (params.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(params.code_challenge || '')) error = 'invalid_request';
  else if (params.resource && params.resource.replace(/\/+$/, '') !== mcpUrl(origin)) error = 'invalid_target';
  return { client, error };
}

/** Back to the application, with a code or an error. */
function backToClient(origin, params, result) {
  const url = new URL(params.redirect_uri);
  for (const [key, value] of Object.entries({ ...result, state: params.state, iss: origin })) if (value !== undefined && value !== '') url.searchParams.set(key, value);
  return new Response(null, { status: 303, headers: { location: url.href, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
}

async function issueCode(env, user, params, name) {
  const account = accountPart('app', user);
  const secret = randomToken();
  const store = storeFor(env, account);
  const now = Date.now();
  const rows = await store.getBucket(BUCKET);
  const stale = Object.fromEntries(Object.entries(rows).filter(([, row]) => row.expires < now).map(([key]) => [key, null]));
  await store.setValues(BUCKET, {
    ...stale,
    [`code:${await hashOf(secret)}`]: { client: await hashOf(params.client_id), name, redirect: params.redirect_uri, challenge: params.code_challenge, user: { email: user.email, name: user.name || null, sub: user.sub }, expires: now + CODE_SECONDS * 1000 },
  });
  return `blac_${account}_${secret}`;
}

async function authorize(request, env, { origin, session, sameSite, signInPage }) {
  const posted = request.method === 'POST';
  let source;
  if (posted) {
    // The approval is made with the session cookie: only this very site may send it.
    if (!sameSite()) return page(oauthErrorPage('Demande refusée.'), 403);
    source = new URLSearchParams(await request.text());
  } else source = new URL(request.url).searchParams;
  const params = Object.fromEntries(PARAMS.map((key) => [key, source.get(key) || '']));
  const checked = await readRequest(env, origin, params);
  if (checked.fatal) return page(oauthErrorPage(checked.fatal), 400);
  if (checked.error) return backToClient(origin, params, { error: checked.error });

  const back = `${AUTHORIZE_PATH}?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`;
  const secure = origin.startsWith('https:') ? '; Secure' : '';
  // Where the Google sign-in comes back to (app.js reads it).
  const comeBack = `${RETURN_COOKIE}=${encodeURIComponent(back)}; Path=/app; HttpOnly; SameSite=Lax; Max-Age=600${secure}`;
  const user = await session();
  if (!user) return posted ? new Response(null, { status: 303, headers: { location: back } }) : page(signInPage(), 200, { 'set-cookie': comeBack });
  // The account changed in another tab: show the page again instead of connecting the wrong one.
  if (posted && source.get('account') !== user.email) return new Response(null, { status: 303, headers: { location: back } });

  if (!posted) return page(consentPage({ client: checked.client, params, user, action: AUTHORIZE_PATH }), 200, { 'set-cookie': comeBack });
  if (source.get('decision') !== 'allow') return backToClient(origin, params, { error: 'access_denied' });
  return backToClient(origin, params, { code: await issueCode(env, user, params, checked.client.name) });
}

/** Writes new tokens into a grant and returns them in clear, the only time they exist. */
async function issueTokens(env, account, grantId, grant) {
  const access = randomToken();
  const refresh = randomToken();
  const now = Date.now();
  const store = storeFor(env, account);
  const rows = await store.getBucket(BUCKET);
  // Old and expired connections give way, so a client that reconnects often does not pile them up.
  const others = Object.entries(rows).filter(([key]) => key.startsWith('grant:') && key !== `grant:${grantId}`);
  others.sort((a, b) => b[1].used - a[1].used);
  const drop = Object.fromEntries(others.filter(([, row], i) => i >= MAX_GRANTS - 1 || row.expires < now).map(([key]) => [key, null]));
  await store.setValues(BUCKET, {
    ...drop,
    [`grant:${grantId}`]: { ...grant, access: await hashOf(access), accessExpires: now + ACCESS_SECONDS * 1000, refresh: await hashOf(refresh), expires: now + REFRESH_SECONDS * 1000, used: now },
  });
  return json({ access_token: `blat_${account}_${grantId}_${access}`, token_type: 'Bearer', expires_in: ACCESS_SECONDS, refresh_token: `blrt_${account}_${grantId}_${refresh}`, scope: SCOPE });
}

async function token(request, env) {
  const text = await request.text();
  if (text.length > 10000) return oauthError('invalid_request', 'too long');
  const p = Object.fromEntries(new URLSearchParams(text));
  const bad = () => oauthError('invalid_grant', 'the code or token is not valid anymore');

  if (p.grant_type === 'authorization_code') {
    const code = parseToken(p.code, 'blac');
    if (!code || code.grant) return bad();
    // Taken in one step: a code works once.
    const row = await storeFor(env, code.account).takeValue(BUCKET, `code:${await hashOf(code.secret)}`);
    if (!row || row.expires < Date.now()) return bad();
    if (row.client !== (await hashOf(String(p.client_id || ''))) || row.redirect !== p.redirect_uri) return bad();
    if (row.challenge !== (await hashOf(String(p.code_verifier || '')))) return bad();
    return issueTokens(env, code.account, randomId(), { client: row.client, name: row.name, user: row.user, createdAt: new Date().toISOString() });
  }

  if (p.grant_type === 'refresh_token') {
    const refresh = parseToken(p.refresh_token, 'blrt');
    if (!refresh || !refresh.grant) return bad();
    // Taken, then written back with new tokens: an already used refresh token leaves the connection ended.
    const grant = await storeFor(env, refresh.account).takeValue(BUCKET, `grant:${refresh.grant}`);
    if (!grant || grant.expires < Date.now()) return bad();
    if (grant.refresh !== (await hashOf(refresh.secret)) || grant.client !== (await hashOf(String(p.client_id || '')))) return bad();
    return issueTokens(env, refresh.account, refresh.grant, grant);
  }
  return oauthError('unsupported_grant_type', 'authorization_code or refresh_token');
}

/** The user an access token stands for, or null. */
export async function userOfAccessToken(env, raw) {
  const parsed = parseToken(raw, 'blat');
  if (!parsed || !parsed.grant) return null;
  const grant = await storeFor(env, parsed.account).getValue(BUCKET, `grant:${parsed.grant}`);
  if (!grant || grant.accessExpires < Date.now() || grant.access !== (await hashOf(parsed.secret))) return null;
  const user = grant.user || {};
  return user.sub && accountPart('app', user) === parsed.account ? user : null;
}

/** The connected applications of an account, newest first. */
export async function listGrants(env, user) {
  const rows = await storeFor(env, accountPart('app', user)).getBucket(BUCKET);
  return Object.entries(rows)
    .filter(([key, row]) => key.startsWith('grant:') && row.expires >= Date.now())
    .map(([key, row]) => ({ id: key.slice('grant:'.length), name: row.name, createdAt: row.createdAt }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function revokeGrant(env, user, id) {
  if (/^[a-f0-9]{24}$/.test(id)) await storeFor(env, accountPart('app', user)).setValues(BUCKET, { [`grant:${id}`]: null });
}

/** /app/oauth/*. `session()` resolves the signed-in person, `sameSite()` says a post came from this site. */
export async function handleOAuth(request, env, context) {
  const route = new URL(request.url).pathname.slice('/app/oauth'.length);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: PREFLIGHT });
  if (!env.SESSION_SECRET) return oauthError('server_error', 'sign-in is not configured', 500);
  if (route === '/register' && request.method === 'POST') return register(request, env);
  if (route === '/token' && request.method === 'POST') return token(request, env);
  if (route === '/authorize' && (request.method === 'GET' || request.method === 'POST')) return authorize(request, env, context);
  return json({ error: 'not found' }, 404);
}

/** The authorization page to go back to after a sign-in, or null. Only that page, never another address. */
export function returnAfterSignIn(cookieValue) {
  return String(cookieValue || '').startsWith(`${AUTHORIZE_PATH}?`) && !/[\r\n]/.test(cookieValue) ? cookieValue : null;
}
export const clearReturnCookie = `${RETURN_COOKIE}=; Path=/app; HttpOnly; Max-Age=0`;
export { RETURN_COOKIE };
