# Google sign-in and a Trello-free Blue List at bluelist.io/app

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 (time not recorded)
- **Finished at:** 2026-12-16 13:09

## Asked
"Make bluelist website allow us to log in using Google and start using it right away, with saves to Google Drive and Google Sheets optionally."
Reading taken: bluelist.io gets `/app`, open to any Google account (no allowlist), with its own board per user and no Trello. Drive and Sheets are opt-in saves, never required.

## Plan
- [x] read /work (Worker, SDK, fake Trello) and decide what to reuse
- [x] `work/native.js`: Trello-free board model (lists, cards, labels, custom fields, REST subset), starter board with an Inbox
- [x] auth: open sign-in for `/app` (no allowlist, `sub` in the session), incremental Drive consent on the same callback
- [x] `work/google.js`: Drive save (JSON backup) and Google Sheet (CSV converted by Drive), token refresh
- [x] store/api/index: per-user Durable Object, `/app/api/*`, autosave through a DO alarm
- [x] SDK: `/app` base, account chip (user, Google save, sign out); `backup.html` page
- [x] bluelist Worker forwards `/app/*` to the data Worker; deploy.yml deploys both
- [x] landing CTA, docs/app.md, tests, changelog
- [x] checks pass; committed; on `main`

## Decisions
- Only the `drive.file` scope (non-sensitive, no Google verification): the Sheet is a CSV that Drive converts, so the sensitive `spreadsheets` scope is not needed.
- One redirect URI: the connect step reuses `/app/api/auth/google/callback`, told apart by the signed `state`.
- The bluelist assets Worker runs first only for `/app` and forwards to `trello-sheet-sync` through a service binding (a route on the same hostname as a custom domain has unclear precedence).

## Files touched
- `workers/trello-sheet-sync/src/work/native.js`, `google.js`, `app.js` (new); `auth.js`, `api.js`, `index.js`, `store.js`, `../index.js` (open app, per-account store, alarm)
- `components/work/work-sdk.js` (/app base, account chip), `components/work/backup-ui.js`, `backup.css`, `backup.html` (new)
- `worker/index.js` (new), `wrangler.jsonc`, `scripts/build-site.js`, `.github/workflows/deploy.yml`, `scripts/setup-work.ps1`
- `index.html` (Google sign-in button), `docs/app.md`, `test/app-native.test.js`, `test/app-store.test.js`, `CHANGELOG.md`, `handoffs/OPEN.md`, `handoffs/MEMORY.md`

## Changelog line
Two French lines under 2026-12-16: Google sign-in at bluelist.io/app, and the optional Drive, Sheet and automatic saves.

## Retro
- **Duration:** not measured (the start time was not recorded).
- **Verified how:** tests (25 new in test/app-native.test.js and test/app-store.test.js, full unit suite 2170+ pass, `npm run check`); a real local run (`wrangler dev` with a real Durable Object): board, REST, plugin data, export, pages; screenshots of dashboard, kanban, table, gantt, settings, backup page (desktop and phone) with no console errors.
- **Wasted time on:** flaky tool: `wrangler dev` rewrites the host to the route's host, so the localhost-only dev sign-in never matched until `--local-upstream` was used.
- **Faster next time:** start wrangler with `--local-upstream localhost:8787` from the first run.
- **Perfect?** no. Real Google was never called: sign-in, the Drive consent and the Drive/Sheet writes ran only against fakes. Whether updating a CSV-converted Sheet in place works on Drive is unconfirmed (it falls back to creating the file again).
- **Follow-up:** three lines in `OPEN.md` (Google Cloud Console redirect URI and drive.file scope, a real-Google pass after that, Trello-only features not available in /app).
