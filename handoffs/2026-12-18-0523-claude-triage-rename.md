# Rename a card from the triage (menu and double-click)

- **Agent:** claude
- **Asked at:** 2026-12-18 05:23 (local)
- **Finished at:** 2026-12-18 06:05

## Asked
Allow renaming right in the UI: a "Renommer" entry in the right-click menu and a double-click on the name in the triage. Reading taken: the Dashboard card menu (shared by Tri, Aujourd'hui and the plan), plus subtask lines of the triage tree.

## Plan
- [x] "Renommer" (F2) in the Dashboard card menu, under Modifier
- [x] `M.renameCard`: edits the name where the card is shown (list row, plan card), else the pane title
- [x] double-click on a triage row really renames (it did nothing before), on the whole name area
- [x] F2 renames the selected card; the pane title follows the new name
- [x] unit test for the menu entry
- [x] changelog line
- [x] checks pass; looked at in the browser; on `main`

## Decisions
- One inline editor (`M.editRowTitle`) for every Dashboard surface: it restores the name element itself, so it no longer depends on the triage list being there.
- The browser sends no `dblclick` on a triage row: the first click redraws the list, so the two clicks hit different nodes. The row's click handler counts two clicks within 450 ms instead.
- Subtask and project lines are not renamed from the list (the pane does it).
- The card menu of Table, Gantt, Kanban and Mindmap was not touched: they already rename by double-click on the title (see Follow-up).

## Files touched
- `components/dashboard/dashboard-ui.js`
- `components/dashboard/dashboard-ui-zoom.js`
- `components/dashboard/dashboard-ui-project.js`
- `components/dashboard/dashboard-ui-today.js`
- `test/dashboard-menu.test.js`
- `CHANGELOG.md`

## Changelog line
Tri : « Renommer » dans le menu du clic droit (F2), et le double-clic sur le nom d’une carte le modifie sur place.

## Retro
- **Duration:** 42 minutes.
- **Verified how:** tests (`test/dashboard-menu.test.js`, `npm run check`) and one render against the fake Trello (dashboard triage, desktop width: double-click, menu, F2, Escape, name saved in Trello).
- **Wasted time on:** other: seeding an Inbox list and cards in the fake Trello (REST needs `?token=x`), and the silent dblclick.
- **Faster next time:** the fake Trello (`node e2e/fake-trello/start.js`) plus a short Playwright script is enough to try a Dashboard interaction.
- **Perfect?** no: "Renommer" is only in the Dashboard card menu; phone width and the plan cards of Aujourd'hui were not looked at.
- **Follow-up:** add the same "Renommer" entry to the card menus of Table, Gantt, Kanban and Mindmap through a shared builder (one line in `OPEN.md`).
