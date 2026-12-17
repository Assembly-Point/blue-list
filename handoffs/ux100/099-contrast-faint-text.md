# contrast-faint-text

- **Batch:** 10 (Settings, onboarding, card panel, context menu, tokens)
- **Seen:** audit: span.vt-count, kbd.sn-key, db-chip

## Asked
Faint counts, shortcut keys and chips fail contrast 3:1.

## Plan
- [x] Raise the muted token in tokens.css for both themes.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/profile/*, onboarding/*, shared/task-panel.*, side-panel.js, context-menu*.*, theme*.*, tokens.css, settings-*.js, skeleton.*, settings.html, backup/saves pages`

## Retro
- **Status:** partial: muted token raised in both themes (light 5.4:1 on the subtle surface, dark 6.2:1); the opacity of counts and keys (side-nav.css 0.55 and 0.6) is still to lower in a file this batch does not own
- **Changelog line:** Les compteurs et raccourcis gris sont plus lisibles dans les deux thèmes.
