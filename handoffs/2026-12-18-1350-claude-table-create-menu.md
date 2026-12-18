# Table right-click: new task / new subtask

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 13:49 (local)
- **Finished at:** 2026-12-18 14:15

## Asked
Right-click in the Table should let me create a new task or a new subtask (the menu on the add row only showed "Tout sélectionner / Recharger").

## Plan
- [x] find the Table context menu code (`table-ui-section.js`)
- [x] add "Nouvelle tâche" / "Nouvelle sous-tâche" to the card, subtask, add-row and general menus
- [x] inline subtask composer under the card, saved through `CompletionTrello`
- [x] e2e spec, render the result
- [x] changelog line (landed in another session's commit, 26597bdb)

## Decisions
- Subtask for a right-clicked card goes under that card; on a general or add-row menu it uses the selected card, and the item is left out when none is selected.
- On a subtask row the new subtask is a sibling (same parent); not offered below depth 1 (`addChecklistItem` only finds top-level items).
- Composer stays open after Enter to add several; Escape or an empty blur closes it.
- Code lives in `table-ui-section.js` (not `table-ui-statut.js`, being edited by another session); `renderSubRows` is wrapped in `run`.

## Files touched
- `components/table/table-ui-section.js`, `components/table/table-ui.css`
- `e2e/specs/table-create-menu.spec.js`

## Changelog line
Already in CHANGELOG.md: "Tableau : le menu clic droit et le menu général proposent de créer une tâche ou une sous-tâche sur place."

## Retro
- **Duration:** 26 min.
- **Verified how:** e2e spec (desktop and phone) passes; three renders in `tmp/create-*.png`.
- **Wasted time on:** flaky tool (a broken token-optimizer hook blocked Read and the browser pane; used Playwright instead).
- **Faster next time:** fix or remove the broken token-optimizer plugin hook.
- **Perfect?** no: not added to Gantt, Kanban, Mindmap or Documents menus; no undo entry for a created subtask.
- **Follow-up:** check the same two menu items in the other views.
