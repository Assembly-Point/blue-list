# Selection boxes in Tableau and Kanban
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 14:05
- **Finished at:** 2026-12-16 14:25

## Asked
Give Tableau and Kanban the Gantt's task checkbox, next to the title.

## Plan
- [x] Tableau: box in the Objet column, select-all in its header
- [x] Kanban: box beside the card title, bulk bar (Terminer, Archiver, Effacer)
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- `selectBox` and `bulkBar` live in table-menu.js (already loaded by both views).
- Mindmap and Documents skipped: not asked. Kanban has no merge button.

## Files touched
- `components/table/table-menu.js`, `table-ui-multi.js`, `table-ui-statut.js`, `table-ui.css`
- `components/kanban/kanban-ui-smart.js`, `kanban-ui-move.js`, `kanban-ui.css`

## Changelog line
Tableau et Kanban : une case à côté de chaque titre pour choisir des tâches, comme dans le Gantt.

## Retro
- **Duration:** 20 min.
- **Verified how:** check, unit tests, Edge screenshots desktop and phone on the fake Trello (tmp/select-*.png). Bulk Terminer/Archiver not clicked.
- **Wasted time on:** wide search (the repo was not the session's).
- **Faster next time:** name the app in the ask.
- **Perfect?** no: dark mode and the bulk write buttons not exercised.
- **Follow-up:** none.
