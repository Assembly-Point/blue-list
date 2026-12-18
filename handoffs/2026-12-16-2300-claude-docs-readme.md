# READMEs in English and French, documentation at bluelist.io/docs

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 22:35
- **Finished at:** 2026-12-16 23:00

## Asked
Simpler README, English by default with a French one, more screenshots, documentation hosted at bluelist.io/docs. Also: rename the repo to blue-list and set its GitHub description.

## Plan
- [x] Screenshot script, READMEs, `docs/guide/{en,fr}` and its builder
- [x] `/docs` routing and test
- [x] changelog line
- [x] checks pass; on `main`

## Decisions
- `/docs` was the Documents view: a browser visit gets the documentation, Trello's iframe and the data Worker get the view (`dist/documents.html`), chosen by `Sec-Fetch-Dest`.

## Files touched
- `scripts/build-docs.js`, `scripts/screenshots.js`, `scripts/build-site.js`, `worker/index.js`, `wrangler.jsonc`, `components/docsite/`, `docs/guide/`, `docs/img/`, READMEs

## Changelog line
"Documentation : le guide de l’application est maintenant à bluelist.io/docs, en français et en anglais."

## Retro
- **Duration:** 25 minutes.
- **Verified how:** unit tests, local `wrangler dev` routing, docs pages looked at on desktop and narrow dark.
- **Wasted time on:** stale server (another checkout held port 4174).
- **Faster next time:** give the screenshot server its own port from the start.
- **Perfect?** no: French copy not reviewed by a native speaker.
- **Follow-up:** see `OPEN.md`.
