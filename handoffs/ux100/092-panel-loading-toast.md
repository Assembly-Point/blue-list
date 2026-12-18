# panel-loading-toast

- **Batch:** 10 (Settings, onboarding, card panel, context menu, tokens)
- **Seen:** open card from Tableau

## Asked
Opening a card shows skeleton bars plus a floating "Lecture de la carte..." box with a timer on top of them.

## Plan
- [x] Show one loading state only; show the toast only past 3s.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/profile/*, onboarding/*, shared/task-panel.*, side-panel.js, context-menu*.*, theme*.*, tokens.css, settings-*.js, skeleton.*, settings.html, backup/saves pages`

## Retro
- **Status:** done in the working tree, not committed (not checked in a browser)
- **Changelog line:** Le chargement d’une carte n’affiche plus la liste de lecture flottante avant 3 secondes.
