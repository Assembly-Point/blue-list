# mobile-touch-targets

- **Batch:** 02 (Mobile)
- **Seen:** audit

## Asked
Several small controls are under 44px on touch.

## Plan
- [x] In touch-base.css raise hit areas with padding or ::after for coarse pointers only; no visual growth on hover.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/shared/mobile-nav.*, touch-base.css, add-row.*`

## Retro
- **Status:** done (CSS only, not yet visually checked in a browser)
- **Changelog line:** Sur téléphone, les petites commandes ont une zone de toucher de 44 px, sans changer d'apparence.
