# Console page redesign

## Asked
Make the console nicer and more modern.

## Plan
- [x] New rows, toolbar with search and level counts
- [x] Look at it (desktop, phone)

## Decisions
- Stack traces fold to the first line; back-to-back duplicates show a count.
- DOM rebuilt only when lines change, so selection survives the 1.5 s timer.

## Files touched
components/console/console-ui.js, components/console/console-ui.css, CHANGELOG.md

## Changelog line
Console plus moderne : lignes compactes qui se déplient au clic, répétitions regroupées, compteurs par niveau.

## Retro
- Duration: ~10 min
- Verified how: npm run check, unit tests, browser pane (desktop, phone, light)
- Wasted time on: worktree preview (launch.json only serves the main checkout)
- Faster next time: serve the worktree with a temporary python http.server config
- Perfect? no (dark mode not looked at)
- Follow-up: none
