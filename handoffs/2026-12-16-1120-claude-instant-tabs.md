# Instant tab switching and navigation buttons

## Asked
Make switching tabs in bluelist.io/app instant; add back, forward, undo, redo and history on all pages.

## Plan
- [x] view-stack.js: views stay alive in frames, others prefetched (standalone only)
- [x] nav-tools.js in the tab strip
- [x] Browser check against a local stand-in of /app

## Decisions
Pages stay separate (no rewrite). A write marks other views stale; they reload in the background.
Undo, redo and history are disabled on pages that record none (Dashboard, Parcours, Notes, Entités, Assistant, Réglages).

## Retro
Verified how: tab click 1 to 4 ms locally; new card shows in Tableau and Gantt; 375 px screenshot.
Perfect? no. Follow-up: history on the six pages without one (handoffs/OPEN.md).
