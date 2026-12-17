# Calendar drag like Google Agenda

## Asked
Expand, move and change hours by dragging in the calendar; UX like Google or Outlook.

## Plan
- [x] Pointer-based drag module (move, resize, create), replaces HTML5 drag and drop
- [x] Card dates: a point (due time) until resized, then start + due time on the same day
- [x] Undo (toast + Ctrl+Z), tests, browser check

## Decisions
- 15 minute snap; finger holds 350 ms before dragging so the grid still scrolls.
- Calendar only: no other view has a time grid.

## Files touched
components/calendar/*, calendar.html, test/calendar.test.js, CHANGELOG.md

## Changelog line
Calendrier : glisser pour déplacer, étirer, créer.

## Retro
- Duration: 15 min
- Verified how: node tests, npm run check, stubbed harness in the browser pane (move, resize, create, month resize, undo).
- Wasted time on: a long heredoc got truncated; write edit scripts with the Write tool.
- Faster next time: same.
- Perfect? no: not tried on a real Google account or a phone.
- Follow-up: none.
