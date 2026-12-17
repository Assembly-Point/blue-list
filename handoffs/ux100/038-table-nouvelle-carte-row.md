# table-nouvelle-carte-row

- **Batch:** 04 (Tableau)
- **Seen:** bottom

## Asked
Nouvelle carte row is very faint.

## Plan
- [x] Use the shared add-row placeholder style and hover brightening.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/table/*`

## Retro
- **Status:** no change needed in `components/table`. The row already uses the shared `.ar-input` / `.ar-plus` from `components/shared/add-row.css` (placeholder at 0.55 opacity, brightens on hover); no table override dims it further. Visual check not run. If still too faint, the fix belongs in the shared file.
- **Changelog line:** 
