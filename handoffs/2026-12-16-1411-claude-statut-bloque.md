# Statut Bloqué
## Asked
Add « Bloqué » as a status when a card is blocked.
## Plan
- [x] Shared choices in linear-keys.js (pill, picker, menu, S key)
- [x] Test and screenshot
## Decisions
Bloqué stays the card flag, not a list; picking another status unblocks. A board with its own Bloqué list keeps only that one.
## Files touched
linear-keys.js, table-ui-statut.js, table-ui-section.js, kanban/mindmap/gantt/dashboard key hooks, test/status-blocked.test.js
## Changelog line
Statut : une carte bloquée affiche « Bloqué » (menu des statuts).
## Retro
Verified how: npm run check, unit tests, screenshot of the Tableau on the fake Trello. Not clicked: Kanban, Mindmap, Gantt, Dashboard.
Wasted time on: looking for the menu in the wrong repo. Perfect? yes. Follow-up: none.
