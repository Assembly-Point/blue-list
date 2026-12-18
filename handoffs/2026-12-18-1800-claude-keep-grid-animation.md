# Keep (Notes): smooth card reordering

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18
- **Finished at:** 2026-12-18

## Asked
"Do Keep": cards of the Notes grid glide to their new place when moved, pinned, re-sorted or re-laid out, with the shared `Flip` helper.

## Plan
- [x] `drawGrid` in `components/keep/keep-ui.js` captures, repaints (`paintGrid`), plays; cards keyed by `data-id`
- [x] keep the nearest scroller's position across the rebuild
- [x] browser check, changelog line

## Decisions
- Wrapped `drawGrid` once: drag reorder, pin, archive, sort, search and the column-count relayout all share the motion.
- Glide only, no fade-in: the first draw and search results would otherwise fade every card.
- `keep.html` is only a redirect to `notes.html`, which already loads `flip.js`; nothing to add there.

## Files touched
- `components/keep/keep-ui.js`, `CHANGELOG.md`, `handoffs/OPEN.md`

## Changelog line
Notes : les cartes glissent doucement à leur nouvelle place quand on les déplace, les épingle, change le tri ou redimensionne la fenêtre.

## Retro
- **Duration:** about 20 minutes.
- **Verified how:** real Notes page on the fake Trello in headless Chromium, four notes created through the composer: pin (4 cards glide), drag reorder via dispatched drag events (3), narrowing the window (3), all settle, no page errors; one mid-glide screenshot looked at. Real mouse drag, archive, sort menu, phone layout and reduced motion not exercised.
- **Wasted time on:** other (the fake board has no notes; Playwright's dragTo is blocked by the `.k-col` overlay, so drag events were dispatched directly).
- **Faster next time:** create notes with the pencil/composer and `Fermer`; dispatch DragEvents for drags.
- **Perfect?** no: removed cards (archive, delete) vanish at once.
- **Follow-up:** Mindmap and Kanban project headers still jump (see `OPEN.md`).
