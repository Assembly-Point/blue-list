# search-match-highlight

- **Batch:** 01 (Shell, navigation, search)
- **Seen:** Ctrl+K

## Asked
Typed text is not highlighted inside result titles.

## Plan
- [x] Highlight the matching substring with <mark> styled by tokens, escaping text safely.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/shared/side-nav.*, view-shell.*, view-tabs.*, page-toolbar.*, command-palette.js, quick-find.*, back-button.*, nav-tools.js`

## Retro
- **Status:** done (not committed; browser check not run). First occurrence only; text is inserted as text nodes.
- **Changelog line:** Ctrl+K met en évidence le texte recherché dans le nom de chaque résultat. 
