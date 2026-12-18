# Mobile search in the bottom bar
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 13:05
- **Finished at:** 2026-12-16 13:20

## Asked
On phones, collapse search into an icon in the bottom bar that opens on press, centred.

## Plan
- [x] bottom-bar search button, middle slot
- [x] notes page: search pill hidden until pressed
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- "Center it" read as: the icon sits in the middle of the bar.
- Notes filters its own box; other views open the global search. Pages without search (settings) show no icon.

## Files touched
- `components/shared/mobile-nav.{js,css}`, `components/keep/keep-phone.{js,css}`

## Changelog line
Sur téléphone, la recherche est repliée dans une icône au centre de la barre du bas.

## Retro
- **Duration:** 15 min.
- **Verified how:** phone-width renders (notes, kanban), 59 tests, `npm run check`.
- **Wasted time on:** flaky tool (screenshot coordinate frame).
- **Faster next time:** a static preview config in launch.json.
- **Perfect?** no: not tried on a real device (keyboard behaviour).
- **Follow-up:** none
