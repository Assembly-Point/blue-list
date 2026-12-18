## Asked
Create a place right inside the Lieux popover.
## Plan
- [x] Find picker (components/shared/card-entities.js)
- [x] Visible "Nouveau lieu" row, test, browser check
## Decisions
Typing + "Ajouter « x »" already worked; the gap was discoverability with an empty box. Same row for Personnes. Labels and Projet have no create pattern.
## Files touched
card-entities.js, card-entities.test.js, sandbox/e2e/dashboard.html (harness lacked triage-dnd.js and dashboard-ui-bulk.js, Triage crashed there), CHANGELOG.md
## Changelog line
Lieux et Personnes : « Nouveau lieu » / « Nouvelle personne » dans le menu.
## Retro
Duration: ~5 min. Verified how: npm run check, test:unit (2176 pass), dashboard Triage in browser. Wasted time on: stale harness. Faster next time: compare harness script lists first. Perfect? yes. Follow-up: none.
