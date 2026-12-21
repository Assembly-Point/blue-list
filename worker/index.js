// The Worker in front of https://bluelist.io. The site itself is static files served by Cloudflare (dist/).
// /roadmap/api/* (public ideas and votes) and /share/api/* (public progress links) go to the same data Worker; /share gets its link preview here. Only /app, /app/*, /roadmap/api/* and the script chunks reach this script (assets.run_worker_first in wrangler.jsonc): they are the open app,
// answered by the data Worker (workers/trello-sheet-sync) through a service binding. Everything else, and
// every static file the app pages load, is served by the assets binding exactly as before.

/** Writes the link's title and percent into the og/twitter tags of share.html. Any failure keeps the static tags. */
async function withShareMeta(request, env, res) {
  const url = new URL(request.url);
  const id = url.searchParams.get('v') || '';
  if (!/^[A-Za-z0-9]{8,32}$/.test(id) || !(res.headers.get('content-type') || '').includes('text/html')) return res;
  let view = null;
  try {
    const r = await env.DATA.fetch(new Request(new URL('/share/api/views/' + id, url).href));
    if (r.ok) view = (await r.json()).view;
  } catch (e) {
    return res;
  }
  if (!view || typeof view.title !== 'string') return res;
  const percent = typeof view.percent === 'number' ? view.percent : null;
  const title = view.title + (percent === null ? '' : ' · ' + percent + ' %');
  const desc = percent === null ? 'Avancement partagé avec Blue List' : 'Avancement : ' + percent + ' %, partagé avec Blue List';
  const set = (value) => ({ element(el) { el.setAttribute('content', value); } });
  return new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[property="og:title"]', set(title))
    .on('meta[name="description"]', set(desc))
    .on('meta[property="og:description"]', set(desc))
    .on('meta[property="og:url"]', set('https://bluelist.io/share?v=' + id))
    .transform(res);
}

// Baseline security headers for every answer of this Worker (static files get theirs from _headers, see scripts/build-site.js).
// X-Frame-Options is left out: Trello embeds the Power-Up pages.
const BASELINE = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), geolocation=(), payment=(), usb=()',
};
export function withBaseline(res) {
  if (!res || res.status === 101) return res;
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(BASELINE)) if (!headers.has(k)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export default {
  async fetch(request, env) {
    return withBaseline(await route(request, env));
  },
};

async function route(request, env) {
  {
    const { pathname } = new URL(request.url);
    // A chunk asked while a deploy rolls out can be missing for a moment. _headers marks the whole folder
    // "immutable", 404 included, so that browser would keep the hole for a year.
    if (['/components/', '/app/components/', '/demo/components/'].some((base) => pathname.startsWith(base))) {
      const res = await env.ASSETS.fetch(request);
      if (res.status !== 404) return res;
      const headers = new Headers(res.headers);
      headers.set('cache-control', 'no-store');
      return new Response(res.body, { status: 404, headers });
    }
    if (pathname === '/app' || pathname.startsWith('/app/')) return env.DATA.fetch(request);
    // ChatGPT's plugin directory proves the domain with this token (docs/submission). Set it with
    // `wrangler secret put OPENAI_APPS_CHALLENGE`; the body must be the token and nothing else.
    if (pathname === '/.well-known/openai-apps-challenge') {
      return env.OPENAI_APPS_CHALLENGE
        ? new Response(env.OPENAI_APPS_CHALLENGE.trim(), { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } })
        : new Response('Not found', { status: 404 });
    }
    // Where MCP clients learn how to sign in to /app (OAuth discovery, workers/.../work/oauth.js).
    if (pathname.startsWith('/.well-known/oauth-')) return env.DATA.fetch(request);
    if (pathname === '/roadmap/api' || pathname.startsWith('/roadmap/api/')) return env.DATA.fetch(request);
    if (pathname.startsWith('/share/api/')) return env.DATA.fetch(request);
    // A pasted progress link previews its own title and percent (the page itself is static, share.html).
    if (pathname === '/share' || pathname === '/share.html') return withShareMeta(request, env, await env.ASSETS.fetch(request));
    // /docs is two pages: the documentation for a browser visit, the Documents view for Trello's iframe and for
    // the data Worker (which sends no Sec-Fetch-Dest). The view's file is documents.html (build-site.js).
    if (pathname === '/docs' || pathname === '/docs.html') {
      const url = new URL(request.url);
      if (request.headers.get('sec-fetch-dest') === 'document') return Response.redirect(new URL('/docs/', url).href, 302);
      url.pathname = '/documents';
      return env.ASSETS.fetch(new Request(url.href, request));
    }
    return env.ASSETS.fetch(request);
  }
}
