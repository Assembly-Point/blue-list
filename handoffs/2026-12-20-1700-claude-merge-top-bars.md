# Merge stacked top bars

## Asked
Reclaim vertical space by combining the horizontally stacked sections at the top of Gantt, Tableau, Kanban, Triage etc.

## Plan
- [x] Move the view toolbar (.pt-bar) into the top bar (.sn-top) on screens 1100px and wider
- [x] Hide its duplicate search (top bar search shares the text through SearchScope)
- [x] Overflow goes to the existing "more" panel (page-toolbar.js fit)
- [x] check + unit tests, screenshots at 1400 and 1900

## Decisions
- Hoist in side-nav.js (hoistToolbar), so every view that uses PageToolbar is covered: Table, Kanban, Gantt, Mindmap, Journey.
- Below 1100px the toolbar stays in its view (no room beside brand, search, focus bar).
- Not covered: Gantt's second row (sort/status chip, task count) and the Dashboard's thin strip (only a + button); Documents did not show a .pt-bar.

## Files touched
components/shared/side-nav.js, side-nav.css, page-toolbar.js, CHANGELOG.md

## Changelog line
Barre du haut : outils de la vue dans la barre du haut sur grand écran.

## Retro
Duration: short. Verified how: screenshots in headless Chromium on the fake Trello, 1400 and 1900 wide; unit tests and check pass. Not looked at: dark mode, Documents. Perfect? no. Follow-up: Gantt second row and Dashboard strip.
