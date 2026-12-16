# Statistics page

## Asked
Statistics page at /app/statistics: velocity, tasks created and completed.

## Plan
- [x] Pure model (created from card id, completed from last activity), tests
- [x] Page, KPIs, two SVG charts, range in URL
- [x] Tab in nav, view-stack, skeleton

## Decisions
- Trello keeps no completion date: finish date = last activity of done cards, said on the page.
- Archived cards are not counted (t.cards returns open cards only).

## Files touched
statistics.html, components/statistics/*, view-tabs.js, view-stack.js, skeleton.js, tests.

## Changelog line
Nouvelle page Statistiques.

## Retro
Verified: unit tests, structure check, browser pane with synthetic cards. Perfect? no.
Follow-up: store real completion dates on completion (needs a write on complete).
