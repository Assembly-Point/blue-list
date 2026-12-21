# Open source: one config file, fork-friendly CI, docs

- **Agent:** claude (Opus 5.5)
- **Asked at:** 2026-12-21 09:50
- **Finished at:** 2026-12-21 10:45

## Asked
"Clean it up, make it customizable, amazing, ready for open source." Reading taken: a fork can run its own copy on its own domain by editing one file; CI is friendly to forks and pull requests; the repo front page and community files look like a real open-source project.

## Plan
- [x] `blue-list.config.json` + `scripts/configure.js` (`npm run configure`, `--check`): writes the marked blocks of both `wrangler.jsonc`, `brand.js`, `trello-sync.js`
- [x] browser reads the site origin and Trello key from `PriorityBrand` (rest-config, trello-link-ui, share-dialog, sort-actions); the Trello key now has one source instead of three copies
- [x] `/life` board id only from config (no hardcoded default in the Worker)
- [x] `build-site.js` rewrites the upstream domain in `dist/` for a fork; stops serving `.overnight/`, `.githooks/`, dotfiles, the config
- [x] setup scripts read the domains from the config
- [x] tests: `test/configure.test.js` (drift, fork config, CRLF, validation), fork host in `standalone-redirect.test.js`
- [x] CI: `ci.yml` for pull requests; deploy skips (green) when Cloudflare secrets are missing
- [x] README en/fr, self-hosting guide en/fr, SECURITY.md, CONTRIBUTING, issue and PR templates
- [x] changelog line: none, not user-visible
- [x] check + 2569 unit tests pass; committed; on `main`

## Decisions
- Generated blocks between `configure:start`/`configure:end` markers, so hand-written comments stay; a unit test fails on drift.
- Agent files stay tracked (no answer to the question; they hold no secrets and drive the multi-agent workflow).
- Worker fallbacks to `https://bluelist.io` (health.js, work/index.js, notify) stay: `WORK_ASSETS_ORIGIN` is always set from the config.

## Files touched
- `blue-list.config.json`, `scripts/configure.js`, `scripts/build-site.js`, `scripts/setup-bluelist.ps1`, `scripts/setup-work.ps1`, `package.json`
- `wrangler.jsonc`, `workers/trello-sheet-sync/wrangler.jsonc`, `workers/trello-sheet-sync/src/work/{index,trello-sync}.js`
- `components/shared/{brand,rest-config}.js`, `components/work/trello-link-ui.js`, `components/share/share-dialog.js`, `components/priority/priority-trello-sort-actions.js`
- `test/{configure,standalone-redirect,work-worker}.test.js`
- `.github/workflows/{ci,deploy}.yml`, `.github/ISSUE_TEMPLATE/*`, `.github/pull_request_template.md`
- `README.md`, `README.fr.md`, `CONTRIBUTING.md`, `SECURITY.md`, `docs/guide/{en,fr}/self-hosting.md`

## Changelog line
none: not user-visible

## Retro
- **Duration:** 55 min
- **Verified how:** unit tests; demo page in headless Chromium (no console errors, brand values); docs page at 1280 and 390 px (no overflow); PowerShell parse check of both setup scripts.
- **Wasted time on:** flaky tool: the token-optimizer plugin hooks are broken (missing run.py), blocking Read and the browser pane.
- **Faster next time:** fix or disable that plugin first.
- **Perfect?** no: a real fork deploy to another domain was not run; README rendering on GitHub not seen before push.
