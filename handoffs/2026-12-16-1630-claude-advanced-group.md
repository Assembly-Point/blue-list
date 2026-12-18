# Advanced group in left panel
## Asked
Advanced panel on left side with Performance, Statistiques, Entités.
## Plan
- [x] "Avancé" folding header (no page) with 3 children in view-tabs.js
- [x] New Performance page (browser timings), reuses Statistics layout
- [x] skeleton, view-stack, tests
## Decisions
- Performance did not exist: built as page-load timings (assumption, easy to change).
- Group header is not a view (ADVANCED const), so palette/jump lists are unchanged.
## Files touched
view-tabs.js, skeleton.js, view-stack.js, performance.html, components/performance/*, card-fields test.
## Changelog line
Groupe Avancé.
## Retro
Verified: check, unit tests, browser pane. Perfect? no. Follow-up: confirm what "Performance" should show.
