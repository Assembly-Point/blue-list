# Dashboard scout fixes

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 01:00 (local)
- **Finished at:** 2026-12-18 02:00

## Asked
Fix scouted Dashboard findings 1, 3-8 (2 and 9 belong to the shell implementer) plus the Today row layout.

## Plan
- [x] 1 triage focus kept (data-fk) + letter keys ignored for 2.5 s after a redraw ate a text field's focus
- [x] Today row: stacked layout under 560px, project/goal on one line with tooltip, empty chips icon-only under 330px
- [x] 8 done+blocked: muted look in card panel, ring, Table bar, Kanban title
- [x] 6 phone Triage: pager strip, one-row decision bar
- [x] 3 (menu + F2), 4, 5, 7
- [x] changelog, checks, landed

## Decisions
- 3: double-click on a Today title not added: the first click opens the card panel, so the second never lands on the row. Menu and F2 (row under the pointer) work.
- 8: completed look wins, "II" stays muted and clickable.
- No unit test: all changes are DOM closures or CSS; checked in the browser at 1280 and 390.

## Files touched
components/dashboard (triage-ui.js, dashboard-ui-*.js, today-ui-start.js, today-ui.css, triage-ui.css, dashboard-ui.css), components/shared (progress-ring.css, card-quick.css), table-ui.css, kanban-ui.css, CHANGELOG.md

## Changelog line
Four lines under 2026-12-18 (Tri, Aujourd'hui, Tri mobile, terminée et bloquée).

## Retro
- **Duration:** about 60 min.
- **Verified how:** browser scripts on the demo (focus after subtask add, F2, undo, add-card scroll, 390px triage, computed styles for done+blocked); check and unit tests pass.
- **Wasted time on:** other (Today add field is AddRow, selectors differ from the scout notes).
- **Faster next time:** grep AddRow first.
- **Perfect?** no: Today title double-click and Kanban/Table done+blocked screenshots not looked at (computed styles only).
- **Follow-up:** none
