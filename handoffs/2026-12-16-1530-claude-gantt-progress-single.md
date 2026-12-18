# Gantt progress popover: one item only
- **Agent:** claude (Sonnet 5.5)

## Asked
Progress should be edited per item, not in a panel listing the whole group.

## Plan
- [x] popover shows only the clicked item's slider
- [x] screenshot, changelog, checks, commit

## Decisions
- Gantt only: it was the one view listing a whole tree in the progress popover.

## Files touched
- components/gantt/{gantt-ui-subtask.js,gantt-ui.css}

## Changelog line
Gantt : cliquer sur le progrès d’une tâche ouvre seulement son curseur.

## Retro
- **Verified how:** Gantt harness screenshot, npm run check, unit tests.
- **Perfect?** yes.
- **Follow-up:** sandbox/e2e/gantt.html no longer loads page-toolbar.js or progress-ring (noted in OPEN.md).
