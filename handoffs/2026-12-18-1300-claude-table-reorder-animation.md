# Table: smooth row and column reordering

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18
- **Finished at:** 2026-12-18

## Asked
"Build Table reorder": rows and columns glide to their new place instead of jumping (follow-up of the animation survey).

## Plan
- [x] shared `components/shared/flip.js` (capture, rebuild, play; pure `shifts()`)
- [x] Table: row drop, sort, column move/hide/show
- [x] reduced motion respected; off-screen items skipped
- [x] unit test for `shifts()`, browser check on the fake Trello
- [x] changelog line

## Decisions
- Items are matched by key (row id, `row|column`), so the existing full re-render stays; no rewrite of `renderGrid`.
- `renderGrid({ flip: 'rows' | 'cols' })` captures before and plays after. The save-complete re-render also passes flip so it continues the motion instead of cutting it.
- The row handle's `dragend` no longer redraws after a drop (it cancelled the glide); a cancelled drag still redraws.
- Web Animations API, 260 ms; no inline styles to clean up.

## Files touched
- `components/shared/flip.js` (new), `components/table/table-ui-statut.js`, `components/table/table-ui-section.js`, `table.html`, `sandbox/e2e/table.html`, `test/flip.test.js`, `CHANGELOG.md`

## Changelog line
Tableau : les lignes et les colonnes glissent doucement à leur nouvelle place...

## Retro
- **Duration:** about 45 minutes.
- **Verified how:** unit test (`test/flip.test.js`); real Table page on the fake Trello in headless Chromium: column drag, sort, row drag all start glides and settle; one mid-motion screenshot looked at. Phone width, reduced motion and group-by-project drops not exercised in the browser.
- **Wasted time on:** other (the repo's Playwright runner is not installed here, so a plain script drove the page).
- **Faster next time:** `NODE_PATH=/opt/node-tools/node_modules` with the `playwright` library and `e2e/fake-trello/server.js`.
- **Perfect?** no: Kanban, Gantt, Docs, side nav and Mindmap still jump (same helper fits Kanban and side nav first).
- **Follow-up:** Kanban cards and lists: `Flip` around `renderBoard` in `components/kanban/kanban-ui-move.js`, add flip.js to kanban.html.
