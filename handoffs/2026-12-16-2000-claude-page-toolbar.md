# One page toolbar in every view
## Asked
Standardize page settings and tools at the top like Google Docs: left = search, page tools, grouping; right = filters, history, undo/redo, refresh.
## Plan
- [x] Shared `components/shared/page-toolbar.js` + `.css`
- [x] Gantt, Tableau, Kanban, Mindmap, Parcours use it
- [x] Annuler, Rétablir, Historique move from the header to the toolbar (`NavTools.historyGroup`)
## Decisions
Back/forward and the global "Chercher" stay in the header. Under 1500px, repeated labels hide to keep one row. Table's own "Historique" button removed (the shared one opens the same drawer). Docs, Notes, Entités, Dashboard, Statistiques have no filters and were not changed.
## Files touched
page-toolbar.js/.css, nav-tools.js, view toolbar renderers, gantt-filters.js, page HTML.
## Changelog line
See CHANGELOG.md 2026-12-16.
## Retro
Duration: ~30 min. Verified how: check, unit, smoke e2e desktop+phone (84), screenshots of the 5 views and popovers, light theme only. Wasted time on: a truncated heredoc. Faster next time: write edit scripts with Write. Perfect? no (dark theme not looked at). Follow-up: OPEN.md.
