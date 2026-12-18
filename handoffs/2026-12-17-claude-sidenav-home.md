# Side panel: home, reorder, hide
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-17

## Asked
Hover a left panel row: home icon marks it as home; rows can be reordered and hidden.

## Plan
- [x] side-nav-items.js, home in view-tabs.js, cookie read by /app sign-in
- [x] changelog, docs, tests, one look at desktop and phone

## Decisions
- Order and hidden share the phone menu store; home button only on the desktop panel (no room in the phone editor).
- Home drives the brand link, /app sign-in landing and the Trello view restore.

## Retro
- Verified how: npm run check, unit tests (2335 pass), browser pane render; real sign-in not tried.
- Perfect? no: rows have no right-click menu for these actions.
