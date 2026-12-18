# Minuteur chip in every view

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 14:00 (local)
- **Finished at:** 2026-12-18 14:35

## Asked
"Add timer to all views so we can start, stop, get notified." Reading taken: the countdown timer (Timers, TimerSection, chime, Notification, toast, Worker email) already existed but was only reachable from the right-click menu and a Kanban chip. This adds one visible control in every view.

## Plan
- [x] shared `TimerChip` (idle, running, paused, finished; live clock; opens the existing popover)
- [x] Table column Minuteur (opt-in in Colonnes, sorts by time left)
- [x] Gantt row slot, Kanban tile, Mindmap panel, Documents property row
- [x] unit tests, check, look in a browser at the fake Trello
- [x] changelog line, handoff

## Decisions
- One chip (`components/shared/timer-chip.js`), one 1 s ticker for the page, no new timing logic: all state stays in Timers.
- Table column is opt-in (not in DEFAULT_COLUMNS) so saved layouts do not change.
- Dashboard, Parcours, Calendar, Entities, Drive keep the existing popover and Timers ticker only; no chip added there.
- The chip's popover is the existing TimerSection (start, pause, +5/+15, stop); notification path unchanged.

## Files touched
- `components/shared/timer-chip.js` (new), `components/shared/card-fields.css`, `test/timer-chip.test.js` (new)
- `components/table/table-model.js`, `table-ui-statut.js`; `components/gantt/gantt-ui.css`, `gantt-ui-chart.js`, `gantt-ui-subtask.js`
- `components/kanban/kanban-ui-smart.js`, `kanban-ui.css`; `components/mindmap/mindmap-ui-edge.js`; `components/docs/docs-ui-paint.js`
- ten `*.html` pages load `timer-chip.js` after `timer-section.js`

## Changelog line
Minuteur : une pastille Minuteur apparaît sur les cartes dans le Tableau, Gantt, Kanban, Mindmap et Documents, avec démarrer, pause et ajout de temps.

## Retro
- **Duration:** about 35 minutes.
- **Verified how:** tests (test/timer-chip.test.js, full unit suite 2527 pass), npm run check, Playwright against the fake Trello: chip ticks, a 3 s timer reaches Terminé with its toast, chips present in Table, Gantt, Kanban, Mindmap panel, Documents; screenshots in tmp/timer-*.png.
- **Wasted time on:** other (the in-app browser tools were blocked by a broken plugin hook, so Playwright from a sibling repo was used).
- **Faster next time:** the fake Trello keeps column and timer state between runs; reset or check for it first.
- **Perfect?** no: not looked at on a real phone width or in Trello itself; Dashboard and Parcours have no chip.
- **Follow-up:** add the chip to Dashboard and Parcours rows if wanted.
