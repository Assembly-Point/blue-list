# mobile-composer-under-nav

- **Batch:** 02 (Mobile)
- **Seen:** OPEN.md, 375x812

## Asked
The assistant composer sits partly under the bottom bar.

## Plan
- [x] Reserve the bottom nav height plus env(safe-area-inset-bottom).
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/shared/mobile-nav.*, touch-base.css, add-row.*`

## Retro
- **Status:** done (CSS only, not yet visually checked in a browser; env() inset only applies if the page is served with viewport-fit=cover)
- **Changelog line:** Sur téléphone, la zone de message de l'assistant ne passe plus sous la barre du bas.
