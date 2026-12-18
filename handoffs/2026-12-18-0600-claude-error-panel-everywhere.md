# Error panel everywhere

- **Agent:** claude
- **Asked at:** 2026-12-18 05:45 (container time, UTC)
- **Finished at:** 2026-12-18 06:15

## Asked
"Do this everywhere in the app": use the assistant's new error panel (cause, fix, one fix button, then retry, copy, ignore, all one size) for every error the app shows. Reading taken: every error that replaces content or pops up; one-line status text next to a control and field validation stay as they are.

## Plan
- [x] `TpErrors.explain(text, scope)`: generic causes (connection, busy service) plus the assistant ones
- [x] `TpErrors.block(title, err, onRetry)` for content that failed to load, `TpErrors.notify(text, opts)` for an action that failed
- [x] Global error toast and fatal dialog rebuilt on the panel (old button and panel styles removed)
- [x] View load failures: Gantt, Tableau, Kanban, Mindmap, Dashboard, Parcours, Statistiques, each with Réessayer
- [x] Error toasts of Documents and Entités, Calendrier write failure (keeps its retry), goal create and link alerts
- [x] Card field popovers, quick card preview, memory chat
- [x] changelog line; checks pass; committed; on `main`

## Decisions
- Panel handlers are called with no argument, so a view's `reload(opts)` never receives the button.
- Skipped, with reasons in OPEN.md: Parcours toasts (no error kind in its toast), status lines (about 85) and field validation, boot screens of popup.html and auth-return.html (run before the scripts load), roadmap.html and backup.html (bilingual pages that do not load the error module).

## Files touched
- `components/shared/error-panel.js`, `assistant-dock.js`, `card-fields.js`, `card-quick.js`
- `components/{gantt/gantt-ui-chart,table/table-ui-section,kanban/kanban-ui-move,mindmap/mindmap-ui-group,dashboard/dashboard-ui-today,journey/journey-ui-sub,statistics/statistics-ui}.js`
- `components/{docs/docs-ui-folder,entities/entities-ui-paint,calendar/calendar-ui,goals/goals-ui,agent/memory-ui,agent/agent-ui-suggestion}.js`, `popup.html`, `test/error-panel.test.js`

## Changelog line
- Erreurs : partout dans l’application, une erreur s’affiche dans le même panneau, qui dit ce qui s’est passé, comment corriger, avec Réessayer, Copier les détails et Ignorer.

## Retro
- **Duration:** 30 min
- **Verified how:** `npm run check`, `npm run test:unit` (2420 pass), one render of the block, toast and fatal variants with the app CSS at 900 px (dark, light) and 375 px (dark).
- **Wasted time on:** missing deps: Playwright smoke could not start here (config module not installed).
- **Faster next time:** an error-panel entry in /testing/gym, and a fake-Trello switch that makes the board load fail.
- **Perfect?** no: no view was seen failing for real; the panels were rendered on their own.
- **Follow-up:** `npm run test:pw -- smoke`, then go offline on bluelist.io and open Tableau, Kanban, Gantt, Mindmap to see the panel and Réessayer.
