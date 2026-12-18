# Folding skins in Blue List
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16
- **Finished at:** 2026-12-16

## Asked
More themes, like the Folding project's.

## Plan
- [x] port Folding skins, light and dark
- [x] contrast test on every style
- [x] changelog, checks, on `main`

## Decisions
- Added six: retro, vitre, ciel, rayures, studio, pop. Material 3 skipped: "Tonal" already is it.
- App font stays Lexend (Folding changes fonts per skin).
- Cristal blue darkened: it failed 4.5:1 on button text.

## Files touched
- `components/shared/{themes-skins.css,themes.css,theme.js,trello-theme.css}`, `test/theme-contrast.test.js`

## Changelog line
Six nouveaux styles (voir CHANGELOG.md).

## Retro
- **Duration:** about 15 min.
- **Verified how:** check, unit tests, gym screenshots of the six in light and dark (tmp/skins-*.png).
- **Wasted time on:** other (patch script quoting).
- **Faster next time:** write patch scripts with the Write tool.
- **Perfect?** no: looks checked in the gym only, not view by view; contrast test covers token pairs, not computed colours as Folding's does.
- **Follow-up:** none.
