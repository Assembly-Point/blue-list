# mobile-safe-area

- **Batch:** 02 (Mobile)
- **Seen:** iOS

## Asked
Fixed bars do not all respect the safe area.

## Plan
- [x] Apply env(safe-area-inset-*) to fixed header, bottom bar and FAB.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/shared/mobile-nav.*, touch-base.css, add-row.*`

## Retro
- **Status:** done (CSS only; the bottom bar and FAB already included the inset, not yet visually checked)
- **Changelog line:** Sur iPhone, la barre du haut et le bouton de compte respectent maintenant l'encoche et la barre d'état. 
