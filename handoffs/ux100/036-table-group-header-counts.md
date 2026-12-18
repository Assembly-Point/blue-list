# table-group-header-counts

- **Batch:** 04 (Tableau)
- **Seen:** group rows

## Asked
Project group rows show no count or progress on desktop (phones show both).

## Plan
- [x] Show count and progress on desktop group headers, aligned in the columns.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/table/*`

## Retro
- **Status:** partly done in worktree, not committed. The group band spans all columns, so count and progress were off screen right on desktop; now sticky to the right edge. NOT aligned to the Priorité/Progrès columns (would need per-column cells in `sectionRow`, and a phone rework). Follow-up open.
- **Changelog line:** Les compteurs et l'avancement des groupes de la Table restent visibles à droite sur ordinateur.
