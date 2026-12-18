# Kanban: smooth project blocks

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18
- **Finished at:** 2026-12-18

## Asked
"Do project headers": in Kanban's project view, a project dragged to another column and a project folded or unfolded glide instead of jumping (last item of the animation list).

## Plan
- [x] `M.FLIP.projects` group in `components/kanban/kanban-ui-move.js`
- [x] `moveProject` and the fold button (`kanban-ui-smart.js`) pass `{ flip: 'projects' }`
- [x] browser check with seeded projects, changelog line

## Decisions
- Keys: a project's own block is `p:<id>` so it can cross columns; a guest block (only some of its cards are in that column) is `g:<id>@<list>` so duplicates do not collide and it stays put.
- Cards inside a block travel with it, so only the projects group is played (same one-group-at-a-time rule as cards and columns).
- Removed the last "still jumps" line from `handoffs/OPEN.md`: every item of the original survey is done.

## Files touched
- `components/kanban/kanban-ui-move.js`, `components/kanban/kanban-ui-smart.js`, `CHANGELOG.md`, `handoffs/OPEN.md`

## Changelog line
Kanban : en vue par projet, un projet glisse doucement vers sa nouvelle colonne, et les blocs glissent quand on en replie un.

## Retro
- **Duration:** about 15 minutes.
- **Verified how:** real Kanban page on the fake Trello in headless Chromium with two projects seeded through the app's own goals store: dragging a project to another column glides 2 elements, folding glides 1, both settle. Phone width, lanes mode and reduced motion not exercised.
- **Wasted time on:** other (the fake board has no projects; seeded with `MindmapGoalsTrello.save` and `WorkOS.withTaskProject`).
- **Faster next time:** same seeding snippet.
- **Perfect?** no: guest blocks of a moved project re-form in their columns instantly.
- **Follow-up:** none.
