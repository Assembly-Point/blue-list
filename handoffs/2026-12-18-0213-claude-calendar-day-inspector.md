# Calendar: day hours in the right panel, task inspector

- **Agent:** claude (Haiku 5.5)
- **Asked at:** 2026-12-18 02:13 (UTC)
- **Finished at:** 2026-12-18 (see commit)

## Asked
In the calendar, select a day and show its hours on the right, like the day view. Selecting a task there shows it in the right inspector. The inspector is dynamic.

Reading taken: month view. A click on a month cell selects the day; the right panel shows its hours. Week and day views keep the task hint there.

## Plan
- [x] Shared dock fill in task-focus.js (`TaskFocus.dock(hint, fill)`, `refreshDock`)
- [x] Month cell click selects the day; selected cell marked
- [x] Day hours in the dock; task chips open in the inspector; closing the task restores the day
- [x] Unit tests for the dock (test/task-focus-dock.test.js)
- [x] Changelog line (French)
- [ ] Phone width check (not done)

## Decisions
- Month cell click now selects instead of creating; creation is by the Créer button or clicking an hour.
- Narrow screens (<900px) send a selected day to the day view, since the panel is hidden there.
- Selecting a day closes an open task so the panel shows the day again.

## Files touched
- components/shared/task-focus.js
- components/calendar/calendar-ui.js, calendar-grid.js, calendar-ui.css
- test/task-focus-dock.test.js
- CHANGELOG.md

## Changelog line
- Calendrier : en vue mois, un clic sur un jour affiche ses heures à droite, et un clic sur une tâche l’ouvre dans ce panneau.

## Retro
- **Verified how:** npm run check; npm run test:unit (2405 pass, 0 fail); one render on desktop with the fake Trello (month, day selected, task open). Not seen: phone width.
- **Wasted time on:** the onboarding wizard hid the calendar in the fake Trello; fixed by setting tp-onboarded.
- **Perfect?** no: the day panel opens scrolled near 01:00 instead of 07:00; the scroll restore is not working.
- **Follow-up:** see OPEN.md.
