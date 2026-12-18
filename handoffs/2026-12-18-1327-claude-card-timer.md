# Minuteur sur la carte de tâche

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 13:27 (local)
- **Finished at:** 2026-12-18 14:00

## Asked
A "Minuteur" section on the task card (play, countdown, pause, add time, stop, finished with add time or mark completed), a finish toast with the same two actions, and a stub notification seam (`BlueNotify.send`) the real notification system will replace. Extends `components/shared/timers.js`; `workers/` untouched.

## Plan
- [x] pure model: pause, resume, add time, state, remaining, progress (old records still read)
- [x] `notify-client.js` stub; `Timers.announce` goes through it, once per timer
- [x] `timer-section.js` shared UI; mounted in CardQuick and in the right-click popover
- [x] toast with add time and mark completed
- [x] pages load the two new scripts; check + unit tests
- [x] browser look (phone, desktop, dark)
- [x] changelog line

## Decisions
- A paused record keeps `endsAt` far in the future (30 days) so the Worker never emails a paused timer; the real remaining time is `remainingMs`.
- Adding time to a finished timer starts a new record id (new announce, new Worker key).
- The finish claim is written before announcing, so two frames of the app do not both announce.

## Files touched
`components/shared/{timers,timer-section,notify-client,card-quick,card-fields}.js`, `card-fields.css`, `test/timers.test.js`, 11 pages (scripts), `CHANGELOG.md`.

## Changelog line
Minuteur : la carte de tâche a une section Minuteur (...), 2026-12-18.

## Retro
- **Duration:** about 35 min
- **Verified how:** tests (timers, card-fields, unit suite), npm run check, browser renders on the fake Trello (phone, desktop, dark).
- **Wasted time on:** nothing
- **Faster next time:** nothing
- **Perfect?** no: no live countdown chip on rows (Kanban chip shows the end time), TriageUI.detail panel (Mindmap/Docs side panel) not given the section, no undo on completion from the timer.
- **Follow-up:** wire the real delivery into `BlueNotify.send`.
