# Aujourd'hui by default, minimal, phone preview

## Asked
Dashboard: Aujourd'hui first and opened by default, customizable, almost empty by default, a resizable mobile view whose arrangement the phone uses.

## Plan
- [x] Aujourd'hui first and default section
- [x] Default board: "À faire" only (overdue rows join it when "En retard" is closed)
- [x] Phone board + preview (today-ui-phone.js), saved in member private data
- [x] Check in fake Trello: computer, preview, 375px

## Decisions
- Saved computer boards are kept; "Disposition d'origine" gives the new minimal one.
- Phone board used under 640px; until arranged, it is the computer board stacked.
- Preview is `?phone=1`.

## Files touched
components/dashboard/{today-ui-phone.js,today-ui-start.js,today-ui.js,today-ui.parts.json,today-model.js,today-ui.css,dashboard-ui-project.js,dashboard-ui-today.js}, components/shared/view-tabs.js, dashboard.html, test/today-model.test.js, CHANGELOG.md

## Changelog line
In CHANGELOG.md under 2026-12-16.

## Retro
- Duration: about 25 min
- Verified how: npm run check, test:unit (2239 pass), browser pane on fake Trello
- Wasted time on: edit script failing on changed version strings
- Faster next time: git pull before reading files
- Perfect? no
- Follow-up: not tried on a real phone against real Trello or /app
