# saves-section-blank

- **Batch:** 10 (Settings, onboarding, card panel, context menu, tokens)
- **Seen:** open /demo/backup

## Asked
The redirect to settings ?section=saves shows only a search box and footer: the section is empty.

## Plan
- [x] Find why the saves section does not render (settings-nav.js / settings.html) and fix it.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/profile/*, onboarding/*, shared/task-panel.*, side-panel.js, context-menu*.*, theme*.*, tokens.css, settings-*.js, skeleton.*, settings.html, backup/saves pages`

## Retro
- **Status:** done in the working tree, not committed (unit tests pass, not checked in a browser)
- **Changelog line:** Les liens vers les Sauvegardes depuis la démo ouvrent Apparence au lieu d’une page vide.
