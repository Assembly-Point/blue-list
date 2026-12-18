# Tableau scout fixes

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 01:00 (local)
- **Finished at:** 2026-12-18 02:10

## Asked
Fix scout 2 findings (Tableau) one at a time and land each on main.

## Plan
- [x] 1 phone rename, 5 corner z-index, 6 group header, 7 column widths
- [x] 3 completed gray, 4/11 empty values, 12 phone bottom space
- [x] 10 persist sort, 8 drop toast, 9 toolbar
- [x] 2 Ctrl+A/C/V

## Decisions
- 2: Ctrl+A/C/V in new `table-ui-clip.js` on native copy/paste events (fields and selected text keep native). Paste: one card per line in the new-card list, one Annuler toast, confirm above 20 lines (TpConfirm, script added to table.html).
- 8: no status group mode exists, so a drop across statuses is no longer offered; order only inside one status.
- 9: icons-only labels and hidden count while picking; the wrap-message part belongs to Kanban.
- 4/11: dim pencil, label on hover; empty urgency stays a pencil, not Aucun.
- 10: sort kept in localStorage like grouping.

- Round 2: shared `components/shared/clip-cards.js` used by Tableau and Kanban (Kanban pastes into the picked or focused card's column, else first open column). Paste clears the busy status so only the undo toast remains. Project drop records one `project` history entry (project + position), applied by `M.applyProjectEntry`. Double-click, F2 and Enter rename checked at 1280 and 390 (a tap on the checkbox corner is not a cell selection).

- Round 3: Tableau search keeps one input node (SearchScope.bind callback no longer rebuilds the bar), caret and focus restored when the bar is re-arranged, Escape clears. Checked: 30 letters at 10 ms, accent insert, caret, 390 overflow panel, e2e/focus-preload.js table.

## Files touched
components/table/*, table.html, sandbox/e2e/table.html, test/table-model.test.js, CHANGELOG.md

## Changelog line
See CHANGELOG.md, four Tableau lines (French).

## Retro
- **Duration:** about 70 min
- **Verified how:** unit tests (table-model) plus browser runs at 1280, 390, 1000 widths, light and dark; Ctrl+C/V checked with synthetic clipboard events (headless Edge fires none for real keys).
- **Wasted time on:** other: sticky group name needed overflow visible on the td, found by measuring.
- **Faster next time:** measure sticky offsets before editing.
- **Perfect?** no: project change on drop has no undo entry; real-key clipboard not run in a headed browser.
- **Follow-up:** see OPEN.md
