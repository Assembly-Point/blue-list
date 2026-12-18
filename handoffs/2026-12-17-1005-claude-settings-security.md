# Settings > Sécurité
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-17 10:05
- **Finished at:** 2026-12-17 10:20

## Asked
Add a Sécurité sub page to Settings with "Delete my account" and "Delete all data" (read as: open app only).

## Plan
- [x] erase routes, store.eraseAll, UI, nav, search, privacy, guide
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- App only: Trello Power-Up and demo have no account. Drive files are never deleted. Confirmation by typing "supprimer".

## Files touched
- components/work/security-ui.js, work-saves.js, backup.css; settings.html; shared settings nav/index/tabs
- workers/trello-sheet-sync/src/work/store.js, app.js; privacy.html; docs/guide/*/sync.md; tests

## Changelog line
Nouvelle section Paramètres > Sécurité : supprimer toutes vos données ou votre compte.

## Retro
- **Duration:** 15
- **Verified how:** check, unit tests, local wrangler with dev user (erase and delete-account calls), one desktop render.
- **Wasted time on:** flaky tool, local worker launch from a worktree.
- **Faster next time:** a launch.json entry for the /app Worker.
- **Perfect?** no: sessions on other devices stay valid after account deletion (stateless cookie); Google/Trello revocation not tried against real services.
- **Follow-up:** see OPEN.md.
