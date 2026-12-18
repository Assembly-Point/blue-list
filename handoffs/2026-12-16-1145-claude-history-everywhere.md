# History on every page

## Asked
Add undo, redo and history to the six pages without them.

## Plan
- [x] auto-history.js: SDK reports each write with its previous value, replays it
- [x] Browser check (local stand-in of /app)

## Decisions
Standalone app only (inside Trello those six stay disabled). Only writes within 10 s of user input; secrets skipped.
Not undoable: deletions, attachments, lists, labels, checklists.

## Retro
Verified how: create, rename and board setting recorded on Parcours and Notes, undone in order; screenshot.
Perfect? no. Follow-up: none planned.
