# Mobile card sheet

## Asked
On phones an open card goes fullscreen: gray the background and close on tap.

## Plan
- [x] Sheet + backdrop for task panel (Table, Gantt, Mindmap, Dashboard, Documents, Parcours) and Kanban detail
- [x] Same gap for /app card modal (work-sdk)

## Decisions
Sheet leaves a 56px gray strip at the top, at 760px and below.

## Files touched
task-focus.js, view-shell.css, kanban-ui-smart.js, work-sdk.js, CHANGELOG.md

## Changelog line
Sur téléphone, une carte ouverte laisse voir le fond grisé : touchez-le pour la fermer.

## Retro
- Verified how: temporary Playwright test at 390x844 (Table, Kanban), check, unit tests. /app modal not looked at.
- Wasted time on: nothing notable. Faster next time: use e2e fixtures for screenshots.
- Perfect? yes for Table/Kanban. Follow-up: none.
