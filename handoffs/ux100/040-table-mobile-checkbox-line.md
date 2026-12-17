# table-mobile-checkbox-line

- **Batch:** 04 (Tableau)
- **Seen:** 390px

## Asked
The checkbox sits alone on its own line above the title.

## Plan
- [x] Lay checkbox and title on one row with wrapping title.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/table/*`

## Retro
- **Status:** done in worktree, not committed. Cause: the title max-width (100% - 58px) assumed a 16px box; a 22px touch box plus the fold slot overflowed, so the title wrapped under it. Now `--tb-name-lead` (64px, 70px on touch).
- **Changelog line:** Sur téléphone, la case à cocher et le titre de la tâche sont sur la même ligne. 
