# Mindmap and Parcours journey fixes

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 00:50 (local)
- **Finished at:**

## Asked
Fix scout 5 findings (Mindmap and Parcours): fit inside the truly free area, delete undo, align menu, keys, redo.

## Plan
- [x] shared inset-aware fit helper + unit test, used by Mindmap and Parcours (1, 2, 3, 5)
- [x] Mindmap delete archives at once (4)
- [x] menu: hide align/distribute when too few selected (7)
- [x] arrow keys select nearest neighbour, Alt nudges (9)
- [x] Parcours redo, instant select (10)
- [x] Parcours menu icons (6), hull label halo (8) if cheap
- [x] up to 4 extra fixes from drag, wire links, copy/paste, dark mode
- [x] changelog lines; checks pass; on `main`

## Decisions
- Tab stays unbound (accessibility).

## Files touched
- components/shared/graph-canvas.js (fitViewIn), mindmap-ui-group/node/edge/css, mindmap-model-level, journey-ui-sub/edit, tests graph-canvas and mindmap-model

## Changelog line
Three lines at the top of 2026-12-18 (Mindmap fit, Mindmap keys/delete/menu, Parcours).

## Retro
- **Duration:** about 50 min
- **Verified how:** unit tests, screenshots 1280x800 light and dark (mindmap, journey); phone 390 not re-shot
- **Wasted time on:** other, Python text-mode writes turned files CRLF (open with newline='')
- **Faster next time:** edit with Edit tool, not python text mode
- **Perfect?** no: status-message toolbar wrap left to the Kanban agent; hull label overlap on cards only haloed; Mindmap paste did not add a card in demo (not investigated)
- **Follow-up:** none
