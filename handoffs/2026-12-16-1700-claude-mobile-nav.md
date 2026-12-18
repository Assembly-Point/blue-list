# Mobile bottom navigation
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 17:00 (local)
- **Finished at:** 2026-12-16 17:25

## Asked
Make the app work very nicely on phones, with a layout like Linear, ClickUp, Trello.

## Plan
- [x] bottom bar + "Plus" sheet reading the existing tab strip (mobile-nav.js/css)
- [x] top bar keeps title, search, account; Kanban snaps one column per swipe
- [x] wired into the 13 pages that load side-nav.js
- [x] changelog, test, check

## Decisions
- New file instead of editing view-tabs.js (another session had uncommitted edits there).
- Bar items click the strip's own anchors, so navigation, color mode and card context keep one code path.
- Not applied to popup.html (task page) or embeds.

## Files touched
- `components/shared/mobile-nav.{js,css}`, `test/mobile-nav.test.js`, pages (`*.html` script/link lines), `CHANGELOG.md`

## Changelog line
Téléphone : barre du bas (Dashboard, Tableau, Kanban, Assistant, Plus) ...

## Retro
- **Duration:** 25 min
- **Verified how:** browser pane at 375px on fake-trello (table, kanban, dashboard, Plus sheet); unit test; npm run check. Dark mode, Gantt, Mindmap, real device not looked at.
- **Wasted time on:** nothing
- **Faster next time:** n/a
- **Perfect?** no: Table is still a horizontally scrolled grid on phones (a card list would be better); Dashboard weather hour row is cramped.
