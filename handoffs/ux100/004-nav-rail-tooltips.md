# nav-rail-tooltips

- **Batch:** 01 (Shell, navigation, search)
- **Seen:** audit: button.pr-chev has no title

## Asked
The panel resize chevron (button.pr-chev) has no tooltip on every page.

## Plan
- [ ] Add title and aria-label that say collapse or expand.
- [ ] checked; committed; on `main`

## Files owned by the batch
`components/shared/side-nav.*, view-shell.*, view-tabs.*, page-toolbar.*, command-palette.js, quick-find.*, back-button.*, nav-tools.js`

## Retro
- **Status:** skipped: button.pr-chev is created in components/shared/panel-resize.js, which is not in this batch's file list. Needs its own batch or an OK to edit that file.
- **Changelog line:** 
