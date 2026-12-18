# Side nav: smooth reordering, hiding and showing

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18
- **Finished at:** 2026-12-18

## Asked
"Do side nav": rows of the side panel glide when reordered (drag or Alt+arrows), hidden or shown, with the shared `Flip` helper.

## Plan
- [x] `change()` in `components/shared/side-nav-items.js` captures, applies, plays
- [x] `flip.js` added before `side-nav-items.js` on every page that loads it
- [x] `Flip` ignores elements that are not displayed (no fly-in from a corner)
- [x] browser check, changelog line

## Decisions
- Rows are moved in the DOM (not rebuilt), so each element carries its id (`el.snId`, set in `apply`) and the key function reads it.
- Only user changes (`change`) glide; changes from another tab or the phone menu still apply instantly.
- Zero-size elements are skipped in `Flip.read`, which also protects Table and Kanban rows hidden by a filter.

## Files touched
- `components/shared/side-nav-items.js`, `components/shared/flip.js`, 19 page `.html` files plus sandbox copies (one script line each), `CHANGELOG.md`, `handoffs/OPEN.md`

## Changelog line
Menu latéral : les lignes glissent doucement quand on les déplace, les masque ou les affiche.

## Retro
- **Duration:** about 20 minutes.
- **Verified how:** Table page on the fake Trello in headless Chromium: Alt+Down moves two rows with a glide, hiding a row slides six rows up, showing it does not fly in; settles. Mouse drag reorder, phone menu and reduced motion not exercised.
- **Wasted time on:** nothing.
- **Faster next time:** none.
- **Perfect?** no: toggling "Masqués" (show hidden rows) still appears instantly.
- **Follow-up:** `OPEN.md` line lists what still jumps (Gantt, Docs, Keep, Mindmap, Kanban project shells).
