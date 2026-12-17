# table-row-hover-affordance

- **Batch:** 04 (Tableau)
- **Seen:** right of row number

## Asked
Open and archive icons appear only on hover in the gutter, easy to miss and shifting.

## Plan
- [x] Keep a fixed gutter column for them so nothing moves; dim until hover.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/table/*`

## Retro
- **Status:** done in worktree, not committed. Decision: buttons always drawn (no `visibility` swap), muted colour, colour-only hover. Gutter was already fixed at 96px.
- **Changelog line:** Les boutons ouvrir et archiver de la Table sont toujours visibles, à droite du numéro de ligne, sans rien décaler.
