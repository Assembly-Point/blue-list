# UX quick wins (Trello/Jira/Notion/Linear study)

## Asked
Four quick wins from the UX study: friendly errors, "?" shortcut sheet, dim 0% bars, toolbar "..." menu.

## Plan
- [x] TableModel.friendlyError + setStatus shows it (raw text in tooltip)
- [x] "?" opens a shortcut sheet (LinearKeys, Table/Kanban/Gantt/Dashboard)
- [x] Kanban 0% bar and number dimmed, bright on hover
- [x] Table toolbar: Logs, Activites, Synchroniser, Exporter moved into a "..." menu (generalItems)

## Decisions
- Kept the bar at 0% (dimmed) instead of removing it so the click-to-set-progress stays reachable and rows stay aligned.
- Error mapping lives in table-model.js (pure, tested). Only Table uses it; other views not covered.

## Files touched
table-model.js, table-ui-statut.js, table-ui-section.js, kanban-ui-smart.js, kanban-ui.css, linear-keys.js, view-shell.css, two tests.

## Retro
Duration: short. Verified: unit tests, npm run check, browser pane (help sheet, "..." menu, Kanban). Not checked: Gantt/Dashboard help sheet, phone width. Perfect? no. Follow-up: use friendlyError in Kanban/Gantt/Dashboard error toasts.
