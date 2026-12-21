// Router for https://alderoberge.com/work/* and /life/* (Worker routes next to /storage on the same zone) and for
// https://bluelist.io/app/* (the open app: any Google account, a board of its own, see app.js).
//   /<app>/api/*   JSON API, Google sign-in and the session cookie (see api.js)
//   /<app>/api/v1/* the public API for outside clients such as ChatGPT, with a bearer key (see api-v1.js)
//   /<app>/sdk.js  the Trello SDK stand-in
//   /<app>/*.html  the Power-Up pages, served from bluelist.io through this Worker with the Trello SDK
//                  script swapped for the stand-in; they need a session, everything else is public static
// Sign-in is the same as /storage: Google, only WORK_ALLOWED_EMAILS.
// /work reads the work board (TRELLO_BOARD_ID), /life the home board (LIFE_BOARD_ID). Each keeps its own
// Power-Up data and its own session cookie; only /work is wired to the Google Sheet sync.

import { NotAllowedError, OPEN_APP, WORK_APP, finishGoogleSignIn, isConfigured, publicOrigin, readSession, sessionCookie, startGoogleSignIn } from './auth.js';
import { allData, boot, changes, jsonResponse, proxyTrello, rpc, storeOf } from './api.js';
import { statusReport } from './status.js';
import { handleAppApi, handleAppAuth, homeView } from './app.js';
import { erasedMarks, liveSession } from './ended.js';
import { identityOf } from './native.js';
import { handleAutomations, handleHook } from './automations/routes.js';
import { handleV1 } from './api-v1.js';
import { handleOAuth } from './oauth.js';
import { handleNotifications, handleTelegramBot } from './notify/routes.js';

const TRELLO_SDK = 'https://p.trellocdn.com/power-up.min.js';
const DEFAULT_ASSETS = 'https://bluelist.io';

const LIFE_APP = { name: 'life', prefix: '/life', cookie: 'life_session' };

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Which app a path belongs to, or null. */
export function appOf(pathname) {
  for (const app of [WORK_APP, LIFE_APP, OPEN_APP]) if (pathname === app.prefix || pathname.startsWith(`${app.prefix}/`)) return app;
  return null;
}

/** The environment as seen by one app: its own board and its own store. */
export function scopedEnv(env, app) {
  if (app.name === 'app') return { ...env, APP_NAME: 'app' };
  if (app.name !== 'life') return { ...env, APP_NAME: 'work' };
  // LIFE_BOARD_ID comes from trelloBoardApps.lifeBoardId (blue-list.config.json); a Trello short link works as an id.
  return { ...env, APP_NAME: 'life', TRELLO_BOARD_ID: env.LIFE_BOARD_ID || '' };
}

/** The environment of a signed-in person of the open app: their account and the ids of their own board. */
export function accountEnv(env, user) {
  return { ...env, APP_USER: user, TRELLO_BOARD_ID: identityOf(user).boardId };
}

const FAVICON = '<link rel="icon" type="image/svg+xml" href="/work/assets/icon.svg">';

const GOOGLE_G = '<svg class="g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

// Link previews (Messenger, Slack...) of the open app: the same card as https://bluelist.io/.
const PREVIEW_DESC = 'Vos tâches, enfin sous un ciel dégagé : Kanban, Gantt, calendrier et assistant IA. Vos données restent dans votre Google Drive. Code source ouvert.';
const PREVIEW = [
  ['og:type', 'website'], ['og:site_name', 'Blue List'], ['og:locale', 'fr_CA'],
  ['og:title', 'Blue List · Vos tâches, enfin sous un ciel dégagé'], ['og:description', PREVIEW_DESC],
  ['og:url', 'https://bluelist.io/'], ['og:image', 'https://bluelist.io/assets/og.png'],
  ['og:image:width', '1200'], ['og:image:height', '630'],
].map(([p, c]) => `<meta property="${p}" content="${c}">`).join('')
  + `<meta name="description" content="${PREVIEW_DESC}"><meta name="twitter:card" content="summary_large_image">`;
// Preview crawlers drop a page answered with 401; people still get the 401.
const CRAWLER = /facebookexternalhit|facebot|twitterbot|slackbot|discordbot|linkedinbot|whatsapp|telegrambot|skypeuripreview/i;
const signInStatus = (request, app) => (app.open && CRAWLER.test(request.headers.get('user-agent') || '') ? 200 : 401);

export function signInPage(reason, app = WORK_APP) {
  const messages = {
    not_allowed: 'Ce compte Google n’a pas accès.',
    failed: 'La connexion a échoué. Réessayez.',
    unconfigured: 'La connexion Google n’est pas configurée.',
  };
  const name = app.name === 'life' ? 'Life' : app.name === 'app' ? 'Blue List' : 'Work';
  const title = `${name} · Connexion`;
  const note = reason && messages[reason] ? `<p class="n" role="alert">${escapeHtml(messages[reason])}</p>` : '';
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>${title}</title>${app.open ? PREVIEW : ''}${FAVICON.replace('/work/', `${app.prefix}/`)}
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600;700&amp;display=swap"><style>
:root{color-scheme:dark light;--bg:#14171b;--card:rgba(32,37,43,.78);--line:rgba(255,255,255,.08);--fg:#f1f4f7;--muted:#8b96a3;--glow:rgba(77,163,255,.22);--warm:rgba(224,138,79,.10);--shadow:rgba(0,0,0,.55);--ring:#14171b}
@media (prefers-color-scheme:light){:root{--bg:#f3f6fa;--card:rgba(255,255,255,.86);--line:rgba(20,30,45,.09);--fg:#141a22;--muted:#6b7683;--glow:rgba(77,163,255,.26);--warm:rgba(224,138,79,.10);--shadow:rgba(30,50,80,.22);--ring:#f3f6fa}}
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{display:grid;place-items:center;padding:24px 20px 15vh;color:var(--fg);font:15px/1.4 Lexend,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;
background:radial-gradient(760px 480px at 50% 18%,var(--glow),transparent 68%),radial-gradient(700px 420px at 50% 115%,var(--warm),transparent 60%),var(--bg)}
main{position:relative;width:100%;max-width:380px;padding:44px 28px 28px;text-align:center;border-radius:24px;background:var(--card);border:1px solid var(--line);
box-shadow:0 1px 0 rgba(255,255,255,.05) inset,0 28px 70px -16px var(--shadow);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);animation:in .4s ease-out both}
.logo{display:block;width:76px;height:76px;margin:0 auto 22px;}
h1{display:flex;flex-direction:column;gap:6px;margin:0 0 30px;font-size:30px;font-weight:650;letter-spacing:-.025em;line-height:1.1}
h1 small{font-size:13px;font-weight:500;color:var(--muted)}
.n{display:flex;align-items:center;gap:8px;margin:-10px 0 20px;padding:10px 12px;border-radius:10px;background:rgba(248,113,104,.1);border:1px solid rgba(248,113,104,.28);color:#e5584d;font-size:14px;text-align:left}
@media (prefers-color-scheme:dark){.n{color:#ffb4ad}}
.n::before{content:"!";flex:none;display:grid;place-items:center;width:18px;height:18px;border-radius:50%;background:#f87168;color:#fff;font-weight:700;font-size:12px}
a.btn{display:flex;align-items:center;justify-content:center;gap:12px;width:100%;height:52px;padding:0 18px;border-radius:14px;background:#fff;color:#1f1f1f;font-weight:600;font-size:16px;text-decoration:none;
border:1px solid rgba(0,0,0,.12);box-shadow:0 1px 2px rgba(0,0,0,.12);transition:background-color .15s,box-shadow .15s}
a.btn:hover{background:#eef1f4;box-shadow:0 8px 20px -8px var(--shadow)}
a.btn:active{background:#e1e5ea}
a.btn:focus-visible{outline:none;box-shadow:0 0 0 3px var(--ring),0 0 0 5px #4da3ff}
.g{width:20px;height:20px;flex:none}
@keyframes in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){main{animation:none}a.btn{transition:none}}
@media (max-width:420px){main{padding:36px 20px 20px;border-radius:20px}}
</style></head><body><main><img class="logo" src="${app.prefix}/assets/icon.svg" alt="" width="76" height="76"><h1>${name}<small>Connexion</small></h1>${note}<a class="btn" href="${app.prefix}/api/auth/google" target="_top">${GOOGLE_G}<span>Se connecter avec Google</span></a></main></body></html>`;
}

function redirect(location, status = 302) {
  return new Response(null, { status, headers: { location, 'cache-control': 'no-store' } });
}

/** A write must come from this very site: the Origin header names the host the request was sent to. */
function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    const host = new URL(origin).host;
    return host === request.headers.get('host') || host === new URL(request.url).host;
  } catch {
    return false;
  }
}

async function handleAuth(request, env, url, app) {
  const route = url.pathname.slice(`${app.prefix}/api/auth`.length);
  if (app.open) {
    if (request.method === 'POST' && (!sameOrigin(request) || !request.headers.get('origin'))) return jsonResponse({ error: 'bad_origin' }, 403);
    const handled = await handleAppAuth(request, env, url, await liveSession(request, env, app), route);
    return handled || jsonResponse({ error: 'not found' }, 404);
  }
  if (route === '/google') {
    if (!isConfigured(env, app)) return redirect(`${app.prefix}/?signin=unconfigured`);
    return redirect(await startGoogleSignIn(env, request.url, app));
  }
  if (route === '/google/callback') {
    try {
      const token = await finishGoogleSignIn(env, request.url, app);
      return new Response(null, { status: 302, headers: { location: `${app.prefix}/`, 'set-cookie': sessionCookie(token, request.url, undefined, app) } });
    } catch (err) {
      const reason = err instanceof NotAllowedError ? 'not_allowed' : 'failed';
      if (reason === 'failed') console.error(`${app.name} sign-in failed`, err);
      return redirect(`${app.prefix}/?signin=${reason}`);
    }
  }
  if (route === '/logout' && request.method === 'POST') return logout(request, app);
  return jsonResponse({ error: 'not found' }, 404);
}

function logout(request, app) {
  if (!sameOrigin(request) || !request.headers.get('origin')) return jsonResponse({ error: 'bad_origin' }, 403);
  return jsonResponse({ ok: true }, 200, { 'set-cookie': `${app.cookie}=; Path=${app.prefix}; HttpOnly; Max-Age=0` });
}

async function handleApi(request, env, ctx, url, worker, app) {
  const base = `${app.prefix}/api`;
  if (url.pathname === `${base}/health`) return jsonResponse({ ok: true, signInConfigured: isConfigured(env, app) });
  if (url.pathname === `${base}/status` && request.method === 'GET') {
    const probes = [
      // Its own empty object: the route is public, so no account's store is opened.
      { id: 'storage', name: 'Base de données', run: () => env.WORK_STORE.get(env.WORK_STORE.idFromName('status')).getValue('meta', 'ping') },
      {
        id: 'site',
        name: 'Fichiers du site',
        run: async () => {
          const res = await fetchAsset(env, 'build-info.json', request);
          if (!res.ok) throw new Error(String(res.status));
        },
      },
    ];
    return jsonResponse(await statusReport({ request, probes, signInConfigured: isConfigured(env, app) }));
  }
  if (app.open && url.pathname.startsWith(`${base}/hook/`)) return handleHook(request, env, url);
  if (app.open && url.pathname === `${base}/notify/telegram`) return handleTelegramBot(request, env);
  if (url.pathname.startsWith(`${base}/auth/`)) return handleAuth(request, env, url, app);
  // The public API (ChatGPT Actions...): a bearer key instead of the cookie, except for the page that makes the key.
  if (url.pathname === `${base}/v1` || url.pathname.startsWith(`${base}/v1/`)) {
    return handleV1(request, env, url, app, {
      origin: publicOrigin(request, env),
      session: () => liveSession(request, env, app),
      sameSite: () => sameOrigin(request) && !!request.headers.get('origin'),
      envFor: (user) => (app.open ? accountEnv(env, user) : env),
    });
  }

  const user = await readSession(request, env, app);
  if (!user) return jsonResponse({ error: 'unauthorized' }, 401);
  // Signed in before the account was deleted elsewhere: the header makes that tab reload onto the sign-in page.
  if (app.open && !(await liveSession(request, env, app))) return jsonResponse({ error: 'account_deleted' }, 409, { 'x-account-changed': '1' });
  if (request.method !== 'GET' && request.method !== 'HEAD' && !sameOrigin(request)) return jsonResponse({ error: 'bad_origin' }, 403);
  if (app.open) {
    // A tab opened under another account (switched elsewhere) must not read or write this one.
    const page = request.headers.get('x-account');
    if (page && decodeURIComponent(page).toLowerCase() !== user.email.toLowerCase()) return jsonResponse({ error: 'account_changed' }, 409, { 'x-account-changed': '1' });
    env = accountEnv(env, user);
  }

  try {
    if (app.open) {
      const automations = await handleAutomations(request, env, url, user, url.pathname.slice(base.length), publicOrigin(request, env));
      if (automations) return automations;
      const notifications = await handleNotifications(request, env, url, user, url.pathname.slice(base.length), publicOrigin(request, env));
      if (notifications) return notifications;
      const handled = await handleAppApi(request, env, url, user);
      if (handled) return handled;
    }
    if (url.pathname === `${base}/me`) return jsonResponse({ user });
    if (url.pathname === `${base}/boot`) return jsonResponse(await boot(env, user, publicOrigin(request, env)));
    if (url.pathname === `${base}/rpc` && request.method === 'POST') return jsonResponse(await rpc(env, request));
    if (url.pathname === `${base}/data`) return jsonResponse(await allData(env));
    if (url.pathname === `${base}/changes`) return jsonResponse(await changes(env, url.searchParams.get('since')));
    if (url.pathname.startsWith(`${base}/trello/`)) return await proxyTrello(env, request, url, `${base}/trello`);
    if (url.pathname.startsWith(`${base}/sheet/`) && app.name === 'work') {
      // Same endpoints as the Worker's own admin API; the session replaces the shared secret.
      const headers = new Headers({ 'x-sync-secret': env.SYNC_SECRET });
      const type = request.headers.get('content-type');
      if (type) headers.set('content-type', type);
      const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
      const inner = new Request(`${url.origin}/${url.pathname.slice(`${base}/sheet/`.length)}${url.search}`, {
        method: request.method,
        headers,
        body: hasBody ? await request.arrayBuffer() : undefined,
      });
      return await worker.fetch(inner, env, ctx);
    }
  } catch (err) {
    return jsonResponse({ error: String((err && err.message) || err) }, 500);
  }
  return jsonResponse({ error: 'not found' }, 404);
}

function assetsOrigin(env) {
  return String(env.WORK_ASSETS_ORIGIN || DEFAULT_ASSETS).replace(/\/+$/, '');
}

/** The page with the Trello SDK script replaced by the stand-in, and the signed-in identity injected before it. */
/**
 * The open app's own scripts, asked as the plain files they are (no Worker request; see run_worker_first in the
 * site's wrangler.jsonc, and _headers in build-site.js which keeps them revalidated).
 */
export function useStaticScripts(html) {
  return html.replace(/src="\/app\/(saves|sdk|account)\.js"/g, 'src="/app/components/work/work-$1.js"');
}

export function rewriteHtml(html, config, app = WORK_APP) {
  const inject = `<script>window.__WORK__=${JSON.stringify(config).replace(/</g, '\\u003c')};</script>${app.open ? `<script src="${app.prefix}/saves.js"></script>` : ''}<script src="${app.prefix}/sdk.js"></script>${app.open ? `<script src="${app.prefix}/account.js"></script>` : ''}`;
  const body = html.includes(TRELLO_SDK) ? html.split(`<script src="${TRELLO_SDK}"></script>`).join(inject) : html;
  return body.replace('</head>', `${FAVICON.replace('/work/', `${app.prefix}/`)}</head>`);
}

/**
 * A static file of the site. When the Worker is reached through the site Worker (bluelist.io/app) the file is asked
 * from that Worker over the SITE service binding: fetching bluelist.io over the network from inside a request
 * that came from bluelist.io loops back into the same Worker and fails (502). /work and /life, which come in on
 * alderoberge.com, and local development, which has no SITE binding, fetch the public site as before.
 */
async function fetchAsset(env, path, request) {
  const headers = { accept: request.headers.get('accept') || '*/*' };
  if (env.SITE && env.APP_NAME === 'app') {
    try {
      const res = await env.SITE.fetch(`${assetsOrigin(env)}/${path}`, { method: 'GET', headers });
      // A binding that points at nothing (local development) answers 5xx instead of throwing.
      if (res.status < 500) return res;
      console.error('SITE binding answered', res.status, 'fetching the public site');
    } catch (err) {
      console.error('SITE binding unavailable, fetching the public site', err);
    }
  }
  return fetch(`${assetsOrigin(env)}/${path}`, { method: 'GET', headers, cf: { cacheEverything: true, cacheTtl: 60 } });
}

const htmlHeaders = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' };

async function handlePage(request, env, url, app) {
  let path = url.pathname.slice(`${app.prefix}/`.length);
  if (!path) {
    const user = await liveSession(request, env, app);
    if (!user) return new Response(signInPage(url.searchParams.get('signin'), app), { status: signInStatus(request, app), headers: htmlHeaders });
    return redirect(`${app.prefix}/${homeView(request)}`);
  }
  if (path.includes('..')) return new Response('bad path', { status: 400 });
  // The address never shows .html: /work/docs.html moves to /work/docs (the query and hash are kept)
  if (path.endsWith('.html')) return redirect(`${app.prefix}/${path.slice(0, -'.html'.length)}${url.search}`, 301);

  if (path === 'sdk.js') path = 'components/work/work-sdk.js';
  if (path === 'saves.js') path = 'components/work/work-saves.js';
  if (path === 'account.js') path = 'components/work/work-account.js';
  // The service worker that lets the open app start offline; it may control the whole /app/ scope.
  const isWorker = path === 'sw.js' && app.open;
  if (isWorker) path = 'components/work/work-sw.js';
  // A page is one plain word (/work/docs); the file is its .html (no dot, so assets and scripts stay as they are)
  if (/^[a-z][a-z0-9-]*$/.test(path)) path += '.html';
  const isHtml = path.endsWith('.html');
  let config = null;
  if (isHtml) {
    const user = await liveSession(request, env, app);
    if (!user) return new Response(signInPage(undefined, app), { status: signInStatus(request, app), headers: htmlHeaders });
    const info = await boot(app.open ? accountEnv(env, user) : env, user, publicOrigin(request, env));
    // The account id stays on the server: the page only needs who is signed in.
    config = { board: info.board, member: info.member, user: { email: user.email, name: user.name, picture: user.picture }, app: app.name };
    // This browser drops whatever it kept from before the data was erased (work-saves.js).
    if (app.open) config.erasedAt = (await erasedMarks(env, user, { fresh: true })).erasedAt || 0;
  }
  const res = await fetchAsset(env, path, request);
  // A signed-in person who follows a dead address lands on their board rather than on a bare 404.
  if (app.open && isHtml && res.status === 404) return redirect(`${app.prefix}/${homeView(request)}`);
  if (!res.ok) return new Response('Not found', { status: res.status === 404 ? 404 : 502 });
  if (!isHtml) return new Response(res.body, { status: 200, headers: { 'content-type': res.headers.get('content-type') || 'application/octet-stream', ...(isWorker ? { 'service-worker-allowed': `${app.prefix}/` } : {}), 'cache-control': /work-(sdk|saves|account|sw).js$/.test(path) ? 'no-cache' : url.searchParams.has('v') || path.startsWith('components/b/') ? 'public, max-age=31536000, immutable' : 'public, max-age=60' } });
  let html = rewriteHtml(await res.text(), config, app);
  // Only on the public site: local development has no static copy under /app/.
  if (app.open && url.hostname === new URL(assetsOrigin(env)).hostname) html = useStaticScripts(html);
  return new Response(html, { status: 200, headers: htmlHeaders });
}

export async function handleWork(request, env, ctx, worker) {
  const url = new URL(request.url);
  const app = appOf(url.pathname);
  if (!app) return new Response('Not found', { status: 404 });
  if (url.pathname === app.prefix) return redirect(`${app.prefix}/`, 301);
  if (!env.WORK_STORE) return jsonResponse({ error: 'WORK_STORE binding is missing' }, 500);
  const scoped = scopedEnv(env, app);
  if (url.pathname.startsWith(`${app.prefix}/api/`)) return handleApi(request, scoped, ctx, url, worker, app);
  // OAuth sign-in of MCP clients (claude.ai, ChatGPT): open app only.
  if (app.open && url.pathname.startsWith(`${app.prefix}/oauth/`)) {
    return handleOAuth(request, scoped, {
      origin: publicOrigin(request, scoped),
      session: () => liveSession(request, scoped, app),
      sameSite: () => sameOrigin(request) && !!request.headers.get('origin'),
      signInPage: () => signInPage(undefined, app),
    });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  return handlePage(request, scoped, url, app);
}
