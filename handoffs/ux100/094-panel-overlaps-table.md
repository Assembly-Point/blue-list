# panel-overlaps-table

- **Batch:** 10 (Settings, onboarding, card panel, context menu, tokens)
- **Seen:** card panel

## Asked
The panel covers table columns and the search bar.

## Plan
- [ ] Push or shrink the view when the panel is open on wide screens.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/profile/*, onboarding/*, shared/task-panel.*, side-panel.js, context-menu*.*, theme*.*, tokens.css, settings-*.js, skeleton.*, settings.html, backup/saves pages`

## Retro
- **Status:** blocked: the floating panel is styled in components/shared/task-focus.css, which this batch does not own; the push rule (body padding-right 404px above 760px) is ready for that file
- **Changelog line:** 
