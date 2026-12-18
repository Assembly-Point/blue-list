# Berry badges in the app's save indicator

- **Agent:** claude
- **Asked at:** 2026-12-18 06:35 (container time)
- **Finished at:** 2026-12-18 06:55

## Asked
Use the brand's animated success and error berry badges in the app's save indicator.

## Plan
- [x] phone save button (floppy disk): the CSS check and x badge becomes the berry SVG from `assets/badges`
- [x] plays when the state changes to saved or error, rests on the flat badge
- [x] look at it: dark and light, saved, error, busy, mid-animation and at rest
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- Only the phone button has a check or x badge, so only it changed; the desktop icons keep their colour and glyph badges.
- The SVG is fetched once from `/app/assets/badges/` and cloned per change; if it cannot be fetched, the old CSS check or x still shows.
- Busy keeps its spinner.

## Files touched
- `components/work/work-saves.js`
- `CHANGELOG.md`

## Changelog line
- Application sur téléphone : le crochet vert et le x rouge de l'icône d'enregistrement deviennent un instant un bleuet, comme dans le logo, chaque fois que l'état change.

## Retro
- **Duration:** 20 min
- **Verified how:** one render per state (Playwright, 390 px, dark and light), with the badge files served at `/app/assets/badges/`; `npm run check`.
- **Wasted time on:** other: my test page set the state through `report()`, which ignores the Drive fields.
- **Faster next time:** read `report()` before scripting states.
- **Perfect?** no: not seen on bluelist.io/app, where the Worker must serve `/app/assets/badges/*.svg` (falls back to the old badge if not). In light mode the phone floppy stays grey in every state while dark mode colours it: existing behaviour, left alone.
- **Follow-up:** open https://bluelist.io/app/ at phone width and confirm the badge animates after a save.
