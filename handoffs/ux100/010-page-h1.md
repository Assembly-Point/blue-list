# page-h1

- **Batch:** 01 (Shell, navigation, search)
- **Seen:** audit: dashboard and onboarding have 2 h1

## Asked
Some pages have two h1 elements.

## Plan
- [x] Keep one h1 per page; demote the others to h2 without changing the look.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/shared/side-nav.*, view-shell.*, view-tabs.*, page-toolbar.*, command-palette.js, quick-find.*, back-button.*, nav-tools.js`

## Retro
- **Status:** done (not committed; browser check not run). Tags are not swapped: extra h1 get role=heading and aria-level=2, so the look does not change.
- **Changelog line:** Chaque page n’a qu’un seul titre de niveau 1 ; les autres titres deviennent de niveau 2, sans changement visuel. 
