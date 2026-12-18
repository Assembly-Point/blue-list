# Gantt: zoom buttons, stacked header, day grid (from references)

## Asked
Study villevd.ca/calendrier (#gantt) and bluelist.io/app/gantt, then improve the Blue List Gantt. Coordinator approved all three steps. Keep the today line as the code draws it now.

## Plan
- [x] Step 1: − / + zoom buttons next to the Jour/Semaine/Mois/Année tabs (same animation as the wheel)
- [x] Step 2: week header stacked (day name over date), today column filled with the primary colour
- [x] Step 3: day grid lines: already drawn by `--gantt-day-w` in row and header backgrounds (chart.js sets it per zoom). No change made.
- [x] Unit test for the zoom step maths, changelog line (fr)
- [ ] Browser check at 375 px and 1280 px: not done, the Gantt page needs a Trello session and did not render in the local dev server

## Decisions
- Zoom buttons use `ti-zoom-in` / `ti-zoom-out`, not `+` / `−` text (AGENTS: `+` means add).
- Zoom buttons clamp at the existing min/max zoom; not disabled at the limits.
- Today line left as it is (coordinator instruction).
- Only the Gantt is touched.

## Files touched
- components/gantt/gantt-ui.js (`zoomButtonTarget` helper and export)
- components/gantt/gantt-ui-bar.js (`M.zoomStep`)
- components/gantt/gantt-ui-project.js (buttons)
- components/gantt/gantt-ui-chart.js (stacked class in week mode)
- components/gantt/gantt-ui.css (stacked and today styles)
- test/gantt-ui.test.js
- CHANGELOG.md

## Changelog line
Gantt : boutons − et + pour zoomer et dézoomer, à côté des échelles Jour, Semaine, Mois et Année.

## Retro
- Duration: about 15 minutes of edits.
- Verified how: `node --test test/gantt-ui.test.js` (12 pass), `npm run check` (structure ok).
- Wasted time on: two sandbox URLs (static server 404, dev server "Not found"), and the root gantt.html without a Trello session.
- Faster next time: check for a Playwright-usable fixture before starting visual work.
- Perfect? no
- Follow-up: look at the zoom buttons and the stacked week header in a browser at 375 px and 1280 px, light and dark (see handoffs/OPEN.md).
