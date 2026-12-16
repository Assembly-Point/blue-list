// The Worker in front of https://bluelist.io. The site itself is static files served by Cloudflare (dist/).
// /roadmap/api/* (public ideas and votes) goes to the same data Worker. Only /app, /app/* and /roadmap/api/* reach this script (assets.run_worker_first in wrangler.jsonc): they are the open app,
// answered by the data Worker (workers/trello-sheet-sync) through a service binding. Everything else, and
// every static file the app pages load, is served by the assets binding exactly as before.

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/app' || pathname.startsWith('/app/')) return env.DATA.fetch(request);
    if (pathname === '/roadmap/api' || pathname.startsWith('/roadmap/api/')) return env.DATA.fetch(request);
    return env.ASSETS.fetch(request);
  },
};
