# Console as a table

## Asked
Console hard to read: high contrast, sortable table, relative times, high contrast badges.

## Plan
- [x] Sortable table (level, message, page, count, time), relative times, solid badges
- [x] Stop the blocked analytics beacon from flooding the console
- [x] Tests, browser check

## Decisions
- Newest first; identical lines fold across the whole list; sort is in the URL.

## Files touched
components/console/console-ui.{js,css}, components/shared/error-panel.js, test/console-ui.test.js, CHANGELOG.md

## Changelog line
La Console est un tableau triable et plus contrasté.

## Retro
Duration: short. Verified how: unit tests, npm run check, browser screenshots. Wasted time on: a failed heredoc. Perfect? yes.
