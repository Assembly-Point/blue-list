# Resizable side panels

## Asked
Side panels must always be resizable (example: task panel in Documents).

## Plan
- [x] Register the remaining fixed panels in panel-resize.js
- [x] Verify, changelog, push

## Decisions
- Added: Documents task, outline and history list; Entity composer rail and preview; Calendar, Notes and chat-history sidebars.
- `.sp` left panels and the assistant rail already had their own splitter.

## Files touched
panel-resize.js/.css, task-panel.js, entities-composer-ui.css, keep-ui.css, CHANGELOG.md

## Changelog line
Tous les panneaux latéraux se redimensionnent et se replient.

## Retro
- Duration: ~10 min
- Verified how: npm run check, test:unit, Playwright drag on the Documents task panel (360 to 500 px)
- Wasted time on: nothing
- Faster next time: a new side panel gets a PANELS entry in panel-resize.js
- Perfect? no (other panels not dragged in a browser)
- Follow-up: none
