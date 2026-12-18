# Kanban: smooth card and column reordering

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18
- **Finished at:** 2026-12-18

## Asked
"Do Kanban": cards and columns glide to their new place on drop, using the shared `Flip` helper built for the Table.

## Plan
- [x] `renderBoard({ flip: 'cards' | 'cols' })` in `kanban-ui-move.js`
- [x] dropCard (both renders) and dropList pass flip; flip.js added to kanban.html and its sandbox copy
- [x] browser check on the fake Trello
- [x] changelog line

## Decisions
- One group per render (cards or columns), never both: a card inside a moving column would be shifted twice.
- The post-save `renderBoard` also passes flip, so it continues the glide (same fix as the Table).
- Dropping into a hidden completed column keeps the existing dissolve; project shells (moveProject) untouched.
- Kanban `dragend` handlers do not redraw, so they needed no change.

## Files touched
- `components/kanban/kanban-ui-move.js`, `kanban.html`, `sandbox/e2e/kanban.html`, `CHANGELOG.md`, `handoffs/OPEN.md`

## Changelog line
Kanban : les cartes et les colonnes glissent doucement à leur nouvelle place quand on les déplace.

## Retro
- **Duration:** about 20 minutes.
- **Verified how:** real Kanban page on the fake Trello in headless Chromium: card to another column (8 glide), reorder inside a column (2), column reorder (3), all settle; one mid-glide screenshot looked at. Lanes and project grouping modes, phone width and reduced motion not exercised.
- **Wasted time on:** nothing.
- **Faster next time:** none.
- **Perfect?** no: a card crossing columns is clipped by the target column while it slides in; project shells and lane view untested.
- **Follow-up:** see the updated line in `OPEN.md` (side nav, Gantt, Docs, Keep, Mindmap).
