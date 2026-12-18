# Documents: smooth list reordering

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18
- **Finished at:** 2026-12-18

## Asked
"Do Documents": rows of the Documents side list glide when documents or folders move, the sort changes or a folder opens, with the shared `Flip` helper.

## Plan
- [x] `M.paintList` (docs-ui-folder.js) captures, repaints, plays; the old body is `M.paintListNow`
- [x] doc and folder rows keyed (`d:<id>`, `f:<folder>`); folder open/close, move into a folder and nest also fade in new rows
- [x] browser check, changelog line

## Decisions
- Wrapped `paintList` once instead of patching its 38 call sites: every move path (drag, menus, undo, sort) shares the motion.
- The wrapper restores the list's `scrollTop`: the rebuild empties the list first, which reset the scroll and would have skewed the glide (it also keeps the user's place now).
- Typing in the search box also glides rows into their new place; the filter paints stay otherwise unchanged.

## Files touched
- `components/docs/docs-ui-folder.js`, `sandbox/e2e/docs.html`, `CHANGELOG.md`, `handoffs/OPEN.md`

## Changelog line
Documents : dans la liste, les documents et les dossiers glissent doucement quand on les déplace, qu'on change le tri ou qu'on ouvre un dossier.

## Retro
- **Duration:** about 25 minutes.
- **Verified how:** real Documents page on the fake Trello in headless Chromium: sort by name (5 rows glide), drag a document into a new folder (glide plus fade), close and open the folder (fade in), all settle, no page errors. Task rows, search filtering, phone width and reduced motion not exercised.
- **Wasted time on:** other (the fake board has no documents: created three through the UI first; rows below the fold are skipped by design, so the Tasks section had to be collapsed).
- **Faster next time:** collapse the Tasks section before testing list motion.
- **Perfect?** no: see Follow-up.
- **Follow-up:** Keep grid and Mindmap still jump (see `OPEN.md`); the Tasks rows in this list were not checked.
