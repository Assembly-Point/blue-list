# Calendar right panel always open and resizeable

## Asked
Right side panel of the calendar always open and resizeable.

## Plan
- [x] Dock mode in task-focus, .tf-panel in panel-resize
- [x] Verify in demo (wide: empty, open, drag, close)

## Decisions
- Docked only from 900px; narrow screens keep the overlay.
- No fold on this panel; the shared grip also resizes the panel on other views.

## Files touched
task-focus.js/css, panel-resize.js, calendar-ui.js, test, CHANGELOG

## Retro
Verified how: npm run check, unit tests, demo in browser pane. Not seen: phone width.
Perfect? no
