# Shared task panel (Triage editor everywhere)
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 12:00 (local)
- **Finished at:** 2026-12-16 12:50

## Asked
Use the Dashboard Triage task editor as the one task editor on every page, make the right panel expandable, and show it in Documents when a task is selected.

## Plan
- [x] `TriageUI.detail` gets `host.noDecide` and `host.expand` (button in the top row)
- [x] `components/shared/task-panel.js` (+ css): standalone host over DashboardTrello, one board read shared by panels
- [x] Mindmap: task node, Information tab = TaskPanel; Documents: task page = right aside
- [x] Dashboard Triage: expand button (list narrows to 260px)
- [x] changelog line; `npm run check` and unit tests pass; looked at Mindmap and Documents on the fake Trello board

## Decisions
- Did not move the Dashboard host into shared code: other sessions were editing dashboard files. TaskPanel re-implements the host methods it needs (setProgress, plan, subtasks, images, project); see OPEN.md.
- Gantt, Kanban and Tableau keep the TaskFocus modal (no side panel exists there).
- Widen state is remembered per page (`tp-task-panel-wide:<page>`).

## Files touched
- `components/shared/task-panel.js`, `components/shared/task-panel.css` (new)
- `components/dashboard/triage-ui.js`, `dashboard-ui-zoom.js`, `dashboard-ui.css`
- `components/mindmap/mindmap-ui-edge.js`, `components/docs/docs-ui-paint.js`, `docs-ui-folder.js`
- `mindmap.html`, `docs.html`

## Changelog line
Tâche : le même éditeur que le triage du Dashboard ... (CHANGELOG.md, 2026-12-16)

## Retro
- **Duration:** 50 min
- **Verified how:** check + unit tests; one render each of Mindmap and Documents (tmp/task-panel-*.png); Dashboard expand button not looked at (no triage data in the fake board)
- **Wasted time on:** wide search (the host lives inside the Dashboard mount, not reusable as is)
- **Faster next time:** extract the Dashboard host into a shared module first
- **Perfect?** no: host logic is duplicated between Dashboard and TaskPanel; Gantt/Kanban/Tableau not covered
