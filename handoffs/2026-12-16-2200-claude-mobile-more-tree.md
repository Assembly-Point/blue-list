# Mobile "Plus" sheet follows the desktop tree

## Asked
The "Plus" page on phones must use the same sub-page layout as desktop where root pages have children.

## Plan
- [x] Read ViewTabs tree (child tabs, "Avancé" group, section links)
- [x] mobile-nav.js: read tree with depth, render headings and indented children
- [x] CSS indents, unit test, changelog

## Decisions
- Sections of pages already in the bottom bar (Dashboard) stay out of the sheet; Notes is in the bar too, so its sections stay out.
- "Avancé" is a non-clickable heading shown only when it has children.

## Files touched
components/shared/mobile-nav.js, mobile-nav.css, test/mobile-nav.test.js, CHANGELOG.md

## Changelog line
Done (French).

## Retro
Duration: short. Verified how: unit test + npm run check. Not looked at in a browser pane (see OPEN). Perfect? no.
Follow-up: visual check at 390px.

## Part 2: edit mode
Added "Modifier" at the bottom of Plus: pin up to 5 pages to the bar, hide pages, move up/down. Saved in localStorage `bluelist.mobileNav.v1`, with a Réinitialiser row. Reorder uses arrows (no drag yet).
