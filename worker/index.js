// The Worker in front of https://bluelist.io. The site itself is static files served by Cloudflare (dist/).
// /roadmap/api/* (public ideas and votes) goes to the same data Worker. Only /app, /app/* and /roadmap/api/* reach this script (assets.run_worker_first in wrangler.jsonc): they are the open app,
// answered by the data Worker (workers/trello-sheet-sync) through a service binding. Everything else, and
// every static file the app pages load, is served by the assets binding exactly as before.

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/app' || pathname.startsWith('/app/')) return env.DATA.fetch(request);
    if (pathname === '/roadmap/api' || pathname.startsWith('/roadmap/api/')) return env.DATA.fetch(request);
    // /docs is two pages: the documentation for a browser visit, the Documents view for Trello's iframe and for
    // the data Worker (which sends no Sec-Fetch-Dest). The view's file is documents.html (build-site.js).
    if (pathname === '/docs' || pathname === '/docs.html') {
      const url = new URL(request.url);
      if (request.headers.get('sec-fetch-dest') === 'document') return Response.redirect(new URL('/docs/', url).href, 302);
      url.pathname = '/documents';
      return env.ASSETS.fetch(new Request(url.href, request));
    }
    return env.ASSETS.fetch(request);
  },
};
