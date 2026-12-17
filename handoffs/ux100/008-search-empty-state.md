# search-empty-state

- **Batch:** 01 (Shell, navigation, search)
- **Seen:** Ctrl+K

## Asked
A query with no result should say so and offer to create the card.

## Plan
- [x] Add an empty state row "Aucun resultat" plus a create action if the palette can create.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/shared/side-nav.*, view-shell.*, view-tabs.*, page-toolbar.*, command-palette.js, quick-find.*, back-button.*, nav-tools.js`

## Retro
- **Status:** partial: the empty row is done; no create action (the palette has no create flow in this batch) (not committed; browser check not run)
- **Changelog line:** Ctrl+K affiche « Aucun résultat » quand rien ne correspond à la recherche. 
