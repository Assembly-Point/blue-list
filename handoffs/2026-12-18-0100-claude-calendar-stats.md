# Calendar and Statistics fixes

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 01:00 (local)
- **Finished at:** 2026-12-18 02:00

## Asked
Fix scouted findings 1-8 for the Calendar day panel, week layout and Statistiques, then test drag/create/empty paths.

## Plan
- [x] 1 day panel styled, 2 scroll to 07:00, 3 "+N autres", 7 collapse empty dock in week/day, 8 phone
- [x] 4/5 statistics show "-" and a note when creation dates are unknown; native and demo cards get a dated id
- [x] 6 checked: no completion date is fetched anywhere (no actions call), left as is
- [x] extras: create popup, drag and resize in week view, all-day end handling, empty Statistics: all fine
- [x] changelog, checks, landed

## Decisions
- 7 done in calendar CSS (body class cal-no-dock), no shared edit.
- Real root cause of 4: native boards (and the demo) made random card ids, so creation dates were unknown in production too. newCardId now puts the time in the id; the demo seed spreads cards over six weeks.

## Files touched
components/calendar/calendar-ui.{js,css}, components/statistics/*, workers/trello-sheet-sync/src/work/native.js, scripts/demo/store.mjs, tests

## Changelog line
Two lines under 2026-12-18 (Calendrier, Statistiques).

## Retro
- **Duration:** about 60 min
- **Verified how:** browser renders at 1280 and 390 (month, week, phone dark), tests statistics-plausible-dates and app-native, drag/resize script
- **Wasted time on:** nothing
- **Faster next time:** n/a
- **Perfect?** no: finding 6 (done date = last activity) remains; unknown-creation "-" path only unit tested, not rendered
- **Follow-up:** see OPEN.md

## Follow-ups (coordinator)
- Chart axes: StatisticsModel.niceTicks (whole, even steps), unit test in test/statistics-model.test.js.
- Phone charts: SVG width follows the page (redraw on resize), 11px labels, fewer x labels.
- Velocity was the average of the 4 finished weeks (running week left out, so 0 when everything is done this week). Now completed in the period / weeks in the period, title says so.
- Phone bottom bar missing on calendar: mobile-nav.css hid it whenever any .tf-panel existed, and calendar always has an (empty, hidden) docked one. Now only a non-empty panel hides it (shared file, one selector).
