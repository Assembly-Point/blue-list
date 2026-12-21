// The public API of Blue List, for outside clients such as a ChatGPT Action: /<app>/api/v1/* on /app, /work and /life.
//   GET    /openapi.json    the schema (public; a GPT imports it by URL)
//   GET    /key             page to create the key (signed in with Google), POST creates, DELETE revokes (api-v1-keys.js)
//   GET    /board           lists, labels, members
//   GET    /tasks           open tasks: ?q= words, ?list=, ?label=, ?done=true|false, ?limit= (soonest due first)
//   GET    /tasks/{id}      one task, full description and its Blue List data
//   POST   /tasks           create {name, description?, list?, due?, start?, labels?, top?}
//   PATCH  /tasks/{id}      change {name?, description?, appendNote?, list?, due?, start?, done?, archived?, labels?, addLabels?, removeLabels?}
//   POST   /mcp             the same five operations as an MCP server (api-v1-mcp.js), for ChatGPT, Claude and other MCP clients
// Every route but the schema and the key page needs `Authorization: Bearer <key>`. No cookie is read on those
// routes, so the same-site rule of the browser API does not apply. There is no delete: archiving can be undone.
// /work and /life write to Trello; /app writes to the account's own board (native.js), as the views do.

import { boardView, cardParams, filterTasks, taskView, bearerOf } from './api-v1-model.js';
import { issueKey, keyInfo, keyPage, revokeKey, userOfKey } from './api-v1-keys.js';
import { handleMcp } from './api-v1-mcp.js';
import { openApiSpec } from './api-v1-openapi.js';
import { listGrants, resourceMetadataUrl, revokeGrant, userOfAccessToken } from './oauth.js';
import { dropSnapshot, getSnapshot, isOpenApp, jsonResponse, storeOf } from './api.js';
import { bucketKey, normalizeSnapshot } from './model.js';

const TRELLO = 'https://api.trello.com';
const trelloBase = (env) => String(env.TRELLO_API_BASE || TRELLO).replace(/\/+$/, '');

/** Reads and writes of one board, the same calls whether Trello or the app's own board is behind it. */
export function boardOf(env) {
  const store = storeOf(env);
  const pluginData = async (cardId) => {
    const shared = await store.getBucket(bucketKey(cardId, 'shared', {}));
    return shared || {};
  };
  if (isOpenApp(env)) {
    return {
      snapshot: async () => normalizeSnapshot(await store.boardSnapshot(env.APP_USER)),
      rest: (method, path, params) => store.boardRest(env.APP_USER, method, path, params),
      pluginData,
    };
  }
  return {
    snapshot: () => getSnapshot(env, store, { fresh: true }),
    async rest(method, path, params) {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(params || {})) query.set(key, value === null ? 'null' : String(value));
      query.set('key', env.TRELLO_KEY);
      query.set('token', env.TRELLO_TOKEN);
      const res = await fetch(`${trelloBase(env)}/1${path}?${query}`, { method });
      const text = await res.text();
      if (method !== 'GET') await dropSnapshot(env);
      let body = text;
      try {
        body = text ? JSON.parse(text) : {};
      } catch {
        /* Trello answers some errors as plain text */
      }
      return { status: res.status, body };
    },
    pluginData,
  };
}

const MCP_CORS = { 'access-control-allow-origin': '*' };

const notFound = () => jsonResponse({ error: 'not found' }, 404);

async function readBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

/** A REST reply that failed, as the API's error. */
function restError(out) {
  const message = typeof out.body === 'string' ? out.body : (out.body && (out.body.message || out.body.error)) || `error ${out.status}`;
  return jsonResponse({ error: String(message).slice(0, 300) }, out.status === 404 ? 404 : out.status >= 500 ? 502 : 400);
}

/** The routes that need the bearer key. `env` is already the app's (and, for /app, the key owner's). */
export async function handleTasksApi(request, env, route) {
  const board = boardOf(env);
  const method = request.method;
  const url = new URL(request.url);

  if (route === '/board' && method === 'GET') return jsonResponse(boardView(await board.snapshot()));

  if (route === '/tasks' && method === 'GET') {
    const p = url.searchParams;
    const snap = await board.snapshot();
    return jsonResponse(filterTasks(snap, { q: p.get('q'), list: p.get('list'), label: p.get('label'), done: p.get('done'), limit: p.get('limit') }));
  }

  if (route === '/tasks' && method === 'POST') {
    const body = await readBody(request);
    if (!body) return jsonResponse({ error: 'send a JSON object' }, 400);
    const snap = await board.snapshot();
    const built = cardParams(snap, body, { creating: true });
    if (built.error) return jsonResponse({ error: built.error }, 400);
    const out = await board.rest('POST', '/cards', built.params);
    if (out.status >= 400) return restError(out);
    return jsonResponse({ task: taskView(snap, out.body, { full: true }), warnings: built.warnings }, 201);
  }

  const match = /^\/tasks\/([A-Za-z0-9]{8,32})$/.exec(route);
  if (!match) return notFound();
  const id = match[1];

  if (method === 'GET') {
    const [snap, out, data] = await Promise.all([board.snapshot(), board.rest('GET', `/cards/${id}`, {}), board.pluginData(id)]);
    if (out.status >= 400) return restError(out);
    return jsonResponse({ task: taskView(snap, out.body, { full: true, pluginData: data }) });
  }

  if (method === 'PATCH' || method === 'PUT') {
    const body = await readBody(request);
    if (!body) return jsonResponse({ error: 'send a JSON object' }, 400);
    const [snap, current] = await Promise.all([board.snapshot(), board.rest('GET', `/cards/${id}`, {})]);
    if (current.status >= 400) return restError(current);
    const built = cardParams(snap, body, { card: current.body });
    if (built.error) return jsonResponse({ error: built.error }, 400);
    if (!Object.keys(built.params).length) return jsonResponse({ task: taskView(snap, current.body, { full: true }), warnings: built.warnings.concat('nothing to change') });
    const out = await board.rest('PUT', `/cards/${id}`, built.params);
    if (out.status >= 400) return restError(out);
    return jsonResponse({ task: taskView(snap, out.body, { full: true }), warnings: built.warnings });
  }
  return jsonResponse({ error: 'method not allowed' }, 405);
}

/**
 * Entry point for /<app>/api/v1/*. `session()` resolves the signed-in person (or null) for the key page;
 * `envFor(user)` gives the environment a key owner works in (the open app scopes it to their account).
 */
export async function handleV1(request, env, url, app, { origin, session, sameSite, envFor }) {
  const base = `${app.prefix}/api/v1`;
  const route = url.pathname.slice(base.length) || '/';

  if (route === '/openapi.json' && request.method === 'GET') {
    return jsonResponse(openApiSpec({ server: `${origin}${base}`, app: app.name }), 200, { 'access-control-allow-origin': '*' });
  }

  if (route === '/key') {
    const user = await session();
    if (!user) {
      if (request.method === 'GET') return new Response(null, { status: 302, headers: { location: `${app.prefix}/`, 'cache-control': 'no-store' } });
      return jsonResponse({ error: 'unauthorized' }, 401);
    }
    if (request.method === 'GET') {
      const info = await keyInfo(env, app.name, user);
      const grants = app.open ? await listGrants(env, user) : null;
      return new Response(keyPage({ prefix: app.prefix, origin, info, grants }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }
    // Creating or revoking a key is a write made with the cookie: only this very site may ask.
    if (!sameSite()) return jsonResponse({ error: 'bad_origin' }, 403);
    if (request.method === 'POST') return jsonResponse({ key: await issueKey(env, app.name, user), schema: `${origin}${base}/openapi.json`, server: `${origin}${base}` });
    if (request.method === 'DELETE' && app.open && url.searchParams.has('grant')) {
      await revokeGrant(env, user, url.searchParams.get('grant'));
      return jsonResponse({ ok: true });
    }
    if (request.method === 'DELETE') {
      await revokeKey(env, app.name, user);
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ error: 'method not allowed' }, 405);
  }

  if (route === '/mcp' && request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...MCP_CORS, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'authorization, content-type, x-api-key, mcp-protocol-version, mcp-session-id', 'access-control-max-age': '86400' } });
  }

  // MCP clients that cannot set a header (some connector screens) may put the key in the address: ?key=<key>.
  const raw = bearerOf(request) || (route === '/mcp' ? url.searchParams.get('key') || '' : '');
  // The open app's MCP server also takes the access tokens of its OAuth sign-in (oauth.js).
  const oauth = app.open && route === '/mcp';
  const user = (await userOfKey(env, app.name, raw)) || (oauth ? await userOfAccessToken(env, raw) : null);
  if (!user) {
    // For MCP, the header says where to sign in: that is how claude.ai and ChatGPT start OAuth.
    const challenge = oauth ? `Bearer resource_metadata="${resourceMetadataUrl(origin)}"${raw ? ', error="invalid_token"' : ''}` : 'Bearer';
    const cors = route === '/mcp' ? { ...MCP_CORS, 'access-control-expose-headers': 'www-authenticate' } : {};
    return jsonResponse({ error: 'unauthorized: send Authorization: Bearer <key> (create one at ' + `${origin}${base}/key)` }, 401, { 'www-authenticate': challenge, ...cors });
  }
  try {
    if (route === '/mcp') {
      const userEnv = envFor(user);
      const callRoute = async ({ method, route: path, query, body }) => {
        const target = `${origin}${base}${path}${query && String(query) ? `?${query}` : ''}`;
        const init = { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined };
        const res = await handleTasksApi(new Request(target, init), userEnv, path);
        let parsed = null;
        try {
          parsed = await res.json();
        } catch {
          /* an empty reply */
        }
        return { status: res.status, body: parsed };
      };
      const res = await handleMcp(request, callRoute);
      for (const [name, value] of Object.entries(MCP_CORS)) res.headers.set(name, value);
      return res;
    }
    return await handleTasksApi(request, envFor(user), route);
  } catch (err) {
    console.error('api v1 failed', err);
    return jsonResponse({ error: String((err && err.message) || err).slice(0, 300) }, 500);
  }
}
