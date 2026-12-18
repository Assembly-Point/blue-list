# Focus progress bar with points

- **Agent:** claude
- **Asked at:** 2026-12-18 00:36 (local)
- **Finished at:** 2026-12-18 00:44

## Asked
A progress bar at the top centre of the app for the current task: completing a subtask moves the parent's bar (animated, "like defeating a boss"), and a star on the right counts points earned automatically from estimate, difficulty, reach and urgency. Opening another task switches the bar to it. Gamified but serious.

## Plan
- [x] pure model (points, transitions, ledger) with unit tests
- [x] completion saves notify the bar (shared choke point: saveCardCompletion / ById)
- [x] bar UI in the top bar (side-nav), loaded lazily on every view, focus follows ItemUrl task
- [x] changelog line
- [x] check, unit tests, browser look (wide, narrow, dark); committed; on `main`

## Decisions
- Hooks the two completion save functions (every view writes progress through them) and ItemUrl.set('task') (every view's "open task"), so all views get it through shared code.
- Points ledger per board in localStorage: undoing a completion takes its points back, so toggling never farms points.
- Wide screens only (the top bar does not exist on phones).

## Files touched
- `components/shared/focus-bar.js`, `focus-bar.css`, `focus-bar-model.js` (new), `test/focus-bar-model.test.js` (new)
- `components/shared/side-nav.js` (slot, lazy load, search stops before the bar), `components/shared/item-url.js` (`listen`)
- `components/completion/completion-trello-completion-data-completion.js` (save hooks)
- `docs/guide/{en,fr}/views.md`, `CHANGELOG.md`

## Changelog line
- Barre de progression : en haut au milieu, la tâche ouverte avance à chaque étape terminée, et l’étoile à droite compte les points gagnés (estimation, difficulté, portée et urgence).

## Retro
- **Duration:** about 45 min.
- **Verified how:** unit tests (8 new, suite 2420 pass), `npm run check`; Playwright against the fake Trello at 820, 1050, 1280, 1440 px, light and dark: focus from Kanban/Gantt/Table open, a step done (+10, bar hit), task done (green, +points), real Table progress slider to 100 % gave +72.
- **Wasted time on:** wide search: finding the one place every view saves progress.
- **Faster next time:** `docs/architecture.md` could name `saveCardCompletion(ById)` as the progress choke point.
- **Perfect?** no: phones have no top bar, so no focus bar there; points live in localStorage per board (not synced across devices); a linked parent is found only once its card was read in this page.
- **Follow-up:** see OPEN.md.
