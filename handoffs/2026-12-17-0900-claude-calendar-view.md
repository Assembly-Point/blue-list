# Calendar view synced with Google Agenda
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 (resumed 2026-12-17)
- **Finished at:** 2026-12-17

## Asked
A Calendar view that looks like Google Agenda (month grid, left column, event box) and is synced with it.

## Plan
- [x] view (month, week, day), event box, card tasks
- [x] Worker: calendar consent, list/read/write events
- [x] changelog, guide, privacy page
- [x] checks pass; committed; on `main`

## Decisions
- Sync is live read and write of Google events; dated cards are not copied into Google.
- Separate consent and refresh token from Drive, so Drive keeps only `drive.file`.
- /app only: /work, /life and the Trello Power-Up show dated cards without Google.

## Files touched
- components/calendar/*, calendar.html, workers/trello-sheet-sync/src/work/calendar*.js, app.js, auth.js, store.js

## Changelog line
Nouvelle vue Calendrier, à la façon de Google Agenda.

## Retro
- **Duration:** two sessions.
- **Verified how:** unit tests; renders in the fake Trello with a mocked Google API (dark, light, phone).
- **Wasted time on:** missing deps (the first worktree vanished between sessions).
- **Faster next time:** keep worktrees outside tmp/.
- **Perfect?** no: never run against real Google. No repeat, guests or Meet in the event box.
- **Follow-up:** enable the Google Calendar API and add both calendar scopes on the OAuth consent screen.
