# table-empty-category-column

- **Batch:** 04 (Tableau)
- **Seen:** 1440px

## Asked
The Categorie column is wide and empty on every row.

## Plan
- [x] Hide columns with no value on any row by default, still listed in Colonnes; remember the choice.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/table/*`

## Retro
- **Status:** done in worktree `C:\Users\rotmg\Documents\GitHub\trello-priority-powerup-ux`, not committed. Logic: `visibleColumnKeys` in `table-model.js`; choice in `localStorage` key `tp-table-kept-blank`.
- **Changelog line:** La Table masque les colonnes vides (Catégorie, Tâche parente, etc.) tant qu'aucune carte ne les remplit; elles restent cochables dans Colonnes.
