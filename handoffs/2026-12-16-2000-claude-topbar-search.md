# Top-bar buttons and settings search

## Asked
Unify top-right buttons (mobile). Add icons to result types in search. Global search finds settings (fuzzy).

## Plan
- [x] One size (--vt-btn) for search, history, account
- [x] Type icon in the result type column
- [x] settings-index.js + ?open= deep link

## Decisions
Result rows lose the leading icon (same glyph now sits beside the type).

## Files touched
view-tabs.css, mobile-nav.css, work-sdk.js, quick-find.js/.css, settings-index.js, settings-nav.js, pages loading quick-find

## Changelog line
In CHANGELOG.md, 2026-12-16.

## Retro
Verified how: npm run check, test:unit, Edge screenshots at 390 and 1280 on the fake Trello. Account button not seen (needs /app sign-in).
Perfect? yes
