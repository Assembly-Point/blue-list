# Cloudflare Worker requests and cost cap

Status: closed, needs Alex: set spending limits in the dashboard.

## Asked
The app is exploding Cloudflare Worker resources. Then: paid plan taken, never go above about 10 $/month.

## Plan
- [x] Stop loading all views in the background and redrawing them after each write
- [x] Serve /app scripts, styles, images and build-info.json without any Worker
- [x] Only the visible view polls (version, Drive status)
- [x] CPU cap per request in both Workers
- [x] (closed: owner sets the spending limits) Owner sets the spending limits in the dashboard

## Decisions
No prefetch: a view loads on first visit, then stays alive. 09236c5 (another session) already spaced the polling.

## Files touched
view-stack.js, version.js, work-saves.js, backup-ui.js, build-site.js, both wrangler.jsonc, CHANGELOG.md

## Changelog line
L'application sollicite beaucoup moins le serveur.

## Retro
- Verified how: npm run check, npm run test:unit (2281 pass), build of dist/app, wrangler dry run; live check after deploy.
- Wasted time on: another session changed the same polling in parallel.
- Faster next time: git fetch and read new commits before editing.
- Perfect? no. Follow-up: spending limits (OPEN.md); view switching not tried in a browser.
