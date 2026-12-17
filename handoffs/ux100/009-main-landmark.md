# main-landmark

- **Batch:** 01 (Shell, navigation, search)
- **Seen:** audit: most pages lack <main>

## Asked
Table, Gantt, Kanban, Mindmap, Parcours, Assistant have no main landmark.

## Plan
- [x] Give the view root role="main" from the shared shell.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/shared/side-nav.*, view-shell.*, view-tabs.*, page-toolbar.*, command-palette.js, quick-find.*, back-button.*, nav-tools.js`

## Retro
- **Status:** done (not committed; browser check not run). Set on the body child whose id ends in Mount, unless the page already has a main.
- **Changelog line:** Chaque page a une zone principale (main) pour les lecteurs d’écran, sans changement visuel. 
