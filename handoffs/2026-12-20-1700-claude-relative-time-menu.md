# Relative time menu

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-20 11:56
- **Finished at:** 2026-12-20 12:10

## Asked
Make the menu that opens from the "Heure…" chip (Aujourd'hui) better and relative to now.

## Plan
- [x] TodayModel.relativeTimes (now, +15/30/60/90/120 min, then half hours to 22 h 30)
- [x] timeItems uses it, with "dans X" hints and separators, current time kept, "Sans heure" last
- [x] unit test, changelog

## Decisions
- Reused the shared ContextMenu (hint + sep) rather than a custom panel, so search and keyboard keep working.

## Files touched
- components/dashboard/today-model.js, today-ui-start.js, test/today-model.test.js, CHANGELOG.md

## Changelog line
Aujourd’hui : le menu de l’heure part de maintenant ...

## Retro
- **Duration:** 14
- **Verified how:** today-model tests; one render of the menu in a standalone page (not the full app)
- **Wasted time on:** nothing
- **Faster next time:** n/a
- **Perfect?** no: not checked inside the running dashboard
- **Follow-up:** open Aujourd'hui, click "Heure…"
