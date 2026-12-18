# "Renommer" in the card menu of every view

- **Agent:** claude
- **Asked at:** 2026-12-18 05:34 (local)
- **Finished at:** 2026-12-18 06:10

## Asked
Add "Renommer" to the card menus of Tableau, Gantt, Kanban and Mindmap, as the Dashboard got it in the previous task.

## Plan
- [x] Tableau: "Renommer" (F2) in the row menu, opens the title cell editor
- [x] Gantt: "Renommer" in the row menu, opens the existing inline rename
- [x] Mindmap: "Renommer" (F2) for a card or a goal, opens the existing title editor
- [x] Kanban: "Renommer" (F2), plus double-click on the title, with a new inline editor (undo supported)
- [x] changelog line
- [x] checks pass; looked at in the browser; on `main`

## Decisions
- Each view keeps its own inline editor (cell editor, Gantt input, Mindmap overlay); only the Kanban had none, so it got one (`M.renameCard` in kanban-ui-move.js).
- The entry is the same everywhere: label "Renommer", pencil icon, in the edit group. The F2 hint is shown only where the key works.
- Tableau: the per-cell "Titre (F2)" line of the Modifier submenu is dropped on the title cell, since "Renommer" replaces it.

## Files touched
- `components/table/table-ui-section.js`
- `components/shared/context-menu-builders.js`, `components/gantt/gantt-ui-chart.js`
- `components/mindmap/mindmap-ui-group.js`
- `components/kanban/kanban-ui-move.js`, `components/kanban/kanban-ui-smart.js`, `components/kanban/kanban-ui.css`
- `CHANGELOG.md`

## Changelog line
Tableau, Gantt, Kanban et Mindmap : « Renommer » dans le menu du clic droit d’une carte. Dans le Kanban, le double-clic sur le titre ou F2 le modifie sur place.

## Retro
- **Duration:** 36 minutes.
- **Verified how:** `npm run check`, `npm run test:unit`, and one render per view against the fake Trello (desktop width).
- **Wasted time on:** nothing.
- **Faster next time:** grep `Archiver` to find every card menu at once.
- **Perfect?** no: phone width not looked at; Calendrier, Parcours and Documents menus have no "Renommer".
- **Follow-up:** same entry in the card menus of Calendrier (`components/calendar/calendar-ui.js` `menu`), Parcours and the Documents task menu, if wanted.
