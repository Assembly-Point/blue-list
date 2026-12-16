# Same canvas for Mindmap and Parcours

## Asked
Standardize the Mindmap and Parcours backgrounds and take the best of both.

## Plan
- [x] Shared background (`.gc` / `.gc-surface` in components/shared/graph-canvas.css)
- [x] Shared zoom control, wheel/trackpad behaviour and smooth "Tout voir" (graph-canvas.js)
- [x] Parcours opens at 65 % minimum, double-click on empty canvas focuses the add row
- [x] Mindmap: "/" focuses search, legend clears the + button on phones
- [x] Checked in fake Trello: desktop light and dark, phone

## Decisions
Canvas colour is `--tp-surface`: `--tp-bg` is transparent in light mode. Plain wheel still zooms.

## Files touched
components/{shared/graph-canvas,mindmap,journey}, journey.html, mindmap.html, sandbox/e2e, test/graph-canvas.test.js

## Changelog line
Mindmap et Parcours : même fond, mêmes commandes de zoom.

## Retro
Duration: 20 min. Verified: check, unit tests, browser pane. Wasted time on: long heredoc truncated. Faster next time: Write the edit script. Perfect? no. Follow-up: Parcours layout stacks a project with many tasks in one long column.
