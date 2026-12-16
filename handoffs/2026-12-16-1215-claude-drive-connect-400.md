## Asked
Google Drive connect shows Google's 400 page on /app/saves.
## Plan
- [x] Trace flow  - [x] Fix  - [x] Repro before/after
## Decisions
Cause: views run in full-screen frames (view-stack.js), so the connect link sent the frame to Google, which refuses to be framed. `target="_top"` on the connect, reconnect and sign-in links.
## Files touched
components/work/backup-ui.js, workers/trello-sheet-sync/src/work/index.js, CHANGELOG.md
## Changelog line
La connexion à Google Drive fonctionne : elle ne mène plus à une page d’erreur 400 de Google.
## Retro
Duration: ~10 min. Verified how: mocked Playwright repro (Edge), not real Google. Wasted time on: nothing major. Faster next time: check view-stack first for any external redirect. Perfect? no. Follow-up: owner clicks Connect on bluelist.io.
