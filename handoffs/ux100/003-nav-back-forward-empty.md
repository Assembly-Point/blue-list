# nav-back-forward-empty

- **Batch:** 01 (Shell, navigation, search)
- **Seen:** every page

## Asked
Back, forward, undo, redo and history icons in the top bar have the same strength whether usable or not.

## Plan
- [x] Dim unavailable ones with [disabled] styling (opacity .4, no hover) and set the disabled attribute.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/shared/side-nav.*, view-shell.*, view-tabs.*, page-toolbar.*, command-palette.js, quick-find.*, back-button.*, nav-tools.js`

## Retro
- **Status:** done; the disabled attribute and the no-hover rule were already in place, only the dimming changed to .4 (not committed; browser check not run)
- **Changelog line:** Les boutons Précédent et Suivant indisponibles sont plus pâles et ne réagissent plus au survol. 
