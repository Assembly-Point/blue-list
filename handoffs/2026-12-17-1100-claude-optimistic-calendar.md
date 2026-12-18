# Client-side prediction with spinners

## Asked
Show actions like calendar dragging at once, with a spinner while the server answers.

## Plan
- [x] Calendar: pending layer (calendar-pending.js), spinners, retry
- [x] Gantt: spinner on the save status
- [x] Tests and browser check

## Decisions
- Kanban and Tableau already predict and show a saving status; left as is.
- Popup closes at once; a failure offers "Réessayer".

## Files touched
components/calendar/*, calendar.html, gantt-ui-bar.js, view-shell.css, panel-resize.js

## Changelog line
In CHANGELOG.md.

## Retro
Verified how: node --test, check, harness page with a slow and a failing fake API (month view).
Wasted time on: long heredocs get truncated; use the Write tool.
Perfect? no. Follow-up: Gantt still locks further edits while one saves (see OPEN.md).
