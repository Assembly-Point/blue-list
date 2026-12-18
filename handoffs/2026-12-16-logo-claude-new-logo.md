# New Blue List logo
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16
- **Finished at:** 2026-12-16

## Asked
Redraw the reference logo (glossy blueberry with check, "Blue List" wordmark) as SVG and use it everywhere.

## Plan
- [x] assets/icon.svg, components/shared/brand.css (wordmark colours)
- [x] one renderer: scripts/render-brand.js (icon.png, favicon.ico, apple-touch, og)
- [x] app bar, landing, legal, brand page, Worker sign-in page
- [x] changelog line
- [x] checks, visual look, on `main`

## Decisions
- apple-touch-icon sits on white: iOS paints transparency black.
- assets/notes-*.png (yellow bulb, unreferenced) left alone: not the app logo.

## Files touched
- see commit

## Changelog line
Nouveau logo (CHANGELOG.md, 2026-12-16).

## Retro
- **Duration:** about 15 min.
- **Verified how:** check, test:unit, browser renders light/dark/phone.
- **Wasted time on:** nothing.
- **Faster next time:** nothing.
- **Perfect?** no: hand-traced shape; not seen inside real Trello.
- **Follow-up:** none
