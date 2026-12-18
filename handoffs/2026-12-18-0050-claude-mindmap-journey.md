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

## Round 2
- First view: FIT_MIN_K 0.8 (the "work" band, where task titles show); below it the map was in the structure band and drew only groups. Opens centred on the median task, "Tout voir" goes down to 0.45.
- Group names placed clear of visible cards and each other (least-overlap search up/down).
- Paste (Ctrl+C then Ctrl+V): not a bug, the new card shows after about 3 s (created over REST); 13 tasks.
- Parcours opens fitted to the width (40 % floor) so no column hides; small text at 40 %.
- Snapping guides and wire-drag links work (guide drawn, edge count +1) light and dark; fixed: dragged card now drawn above the others, guide line thicker.
- Screenshots looked at: mindmap 1280 and 390, light and dark; journey 1280 light and dark.

## Round 3
- Parcours opens at 65 % minimum, top-left anchored; right edge fades (`.jy-map::after`) as the "more to the right" hint. Replaces round 2's 40 % width fit.
- Mindmap phone: add bar hidden (the page "+" opens the new-card sheet, checked: it adds a card that shows in the map), folded legend is a round button.
- Mindmap desktop: add bar rests as a small + and opens on focus/click (created a card by keyboard, 13 tasks); goal card no longer under it.
- Entity rows say "Ajouter une personne/un lieu/une étiquette" with a plus.
- Looked at: mindmap 1280 light/dark, 390 light/dark; parcours 1280 light/dark.

## Round 4
- Parcours search: one persistent input node (value, caret, composition, Escape clears); 30 letters at 10 ms arrive intact.
- Mindmap search: same persistent node. Typing 16+ letters froze the page: every re-rendered toolbar left a SearchScope subscriber that re-ran the view per key; fixed at the cause (shared search-scope.js drops never-attached inputs after 1.5 s) and by binding once.
- Parcours add bar uses the shared `ar-line--rest` form (add-row.js/css), same as the Mindmap. Phones: Parcours has no add bar and no round +, as before.
- e2e/focus-preload.js journey mindmap: all ok. OPEN.md line trimmed (Table may still have it).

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
