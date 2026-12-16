# Settings fuzzy search and demo progress panel

## Asked
Settings search: « demo » must match « Démonstration ». Make demo creation loading nicer (icons, bar, spinners).

## Plan
- [x] Settings filter uses SettingsIndex.matches (accents, keywords, typos)
- [x] components/shared/demo-panel.js + .css
- [x] Tests, screenshot

## Files touched
settings.html, components/shared/{settings-index.js, demo-panel.js, demo-panel.css, demo-blueberry.js}, test/settings-index.test.js, CHANGELOG.md

## Changelog line
Paramètres : recherche sans accents ; Démonstration : barre de progression et étapes.

## Retro
Verified how: npm run check, test:unit (2296 pass), panel screenshot in a static harness (not inside real Trello).
Perfect? yes, apart from the live Trello run. Follow-up: none.
