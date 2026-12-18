# nav-group-chevron-hit

- **Batch:** 01 (Shell, navigation, search)
- **Seen:** audit: span.vt-chev under 24px

## Asked
The expand chevron in the side nav is a tiny span, hard to click and not keyboard reachable.

## Plan
- [x] Make it at least 24x24, focusable, with aria-expanded and an aria-label.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/shared/side-nav.*, view-shell.*, view-tabs.*, page-toolbar.*, command-palette.js, quick-find.*, back-button.*, nav-tools.js`

## Retro
- **Status:** done (not committed; browser check not run)
- **Changelog line:** Le chevron des groupes du menu fait 24 px, se manœuvre au clavier (Entrée ou Espace) et indique s’il est déplié. 
