# Resizable and foldable panels
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 11:55 (local)
- **Finished at:** 2026-12-16 12:08

## Asked
Every panel resizable like the left one: right, bottom and top panels, foldable, showing more or less.

## Plan
- [x] shared module `panel-resize.js/.css` (handles in one fixed layer, registry of panels)
- [x] loaded by `side-nav.js` so every shell page gets it without touching the HTML files
- [x] unit test for the pure size/fold logic
- [x] changelog line
- [x] checks, commit, main

## Decisions
- Handles live in a fixed layer outside the panels: overflow or a view redraw never clips or loses them.
- Registry `PANELS` in `panel-resize.js` lists each panel (selector, edge, min/max, fold rail). Add a line to cover a new panel.
- `data-pr-size="compact|regular|collapsed"` lets CSS show less (Parcours queue drops effort and date columns when narrow).
- Left menu, Dashboard/Docs/Entités side panels and the assistant dock already had their own handles: untouched.

## Files touched
- `components/shared/panel-resize.js`, `panel-resize.css`, `side-nav.js` (loader), `test/panel-resize.test.js`, `CHANGELOG.md`

## Changelog line
Panneaux : les panneaux de droite (Parcours, Kanban, Mindmap), celui du bas (Parcours) et les barres du haut se redimensionnent...

## Retro
- **Duration:** 13 min
- **Verified how:** unit tests; one render (tmp/panel-resize.png); real drag, fold and persist in the browser pane on Parcours (skeleton data only, no Trello in the pane).
- **Wasted time on:** other (a python heredoc hung the shell).
- **Faster next time:** use Edit, never python heredocs.
- **Perfect?** no: Kanban detail, Mindmap card panel and the Parcours bottom detail were not seen with real data; Goals drawer, Entités composer aside and Keep drawer are not covered.
