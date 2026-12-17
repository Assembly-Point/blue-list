# table-scrollbar-position

- **Batch:** 04 (Tableau)
- **Seen:** 1440px

## Asked
The horizontal scrollbar floats far below the last row.

## Plan
- [x] Pin the scrollbar to the bottom of the table viewport, or let the table fill the height.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/table/*`

## Retro
- **Status:** done in worktree, not committed. Chose "let the table fill the height": `.tb-fill` after the grid in `table-ui-statut.js`, flex column in `table-ui.css`. Not checked in a browser (no server started).
- **Changelog line:** La Table occupe toute la hauteur de la fenêtre : la barre de défilement horizontale reste au bas, même avec peu de cartes.
