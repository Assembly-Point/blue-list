# Assistant dock on phones: one line with "..." to expand

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 21:30 (local)
- **Finished at:** 2026-12-18 21:50

## Asked
The bottom AI box on mobile is too high, too tall and too detailed: make it a single thing at the bottom with a "..." to expand. Reading taken: the dock mounted under Table, Gantt, Kanban, Mindmap, Dashboard, Documents, Entités (assistant-dock.js), not the Assistant page.

## Plan
- [x] measure the dock on a 390 px phone (146 px: edge, two-line field, six controls)
- [x] one row at rest: text, "...", send; "..." opens attach, photo and settings chips under it
- [x] check portrait, landscape, desktop (unchanged), tap targets
- [x] changelog line, checks, PR merged

## Decisions
- Phone = `max-width: 760px` or landscape coarse pointer (same media as the old landscape-only rule, whose "controls on focus" is replaced by the "..." button, one behaviour everywhere).
- The top edge (drag to open the conversation) only shows when expanded; the last reply line still opens it on tap.
- Sending folds it again.
- Landscape: the dock's right padding for the "+" no longer depends on focus: focusing the button moved it before the click landed.

## Files touched
- `components/shared/assistant-dock.js`, `components/shared/assistant-dock.css`, `CHANGELOG.md`

## Changelog line
Assistant en bas de page, sur téléphone : la boîte tient sur une seule ligne ...

## Retro
- **Duration:** about 20 min
- **Verified how:** screenshots and heights on the fake Trello at 390x800 and 740x360 (62 px at rest, 128/118 expanded), tapped "..." on touch emulation, desktop still 146 px; `npm run check`, unit tests.
- **Wasted time on:** nothing
- **Faster next time:** `tp-onboarded=1` in localStorage skips onboarding on the fake Trello.
- **Perfect?** yes. Not seen on a real phone.
- **Follow-up:** none
