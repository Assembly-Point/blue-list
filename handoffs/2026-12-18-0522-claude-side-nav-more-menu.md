# Side panel: Hide and Home under a "..." menu

- **Agent:** claude (Haiku 5.5)
- **Asked at:** 2026-12-18 05:21 (UTC)
- **Finished at:** 2026-12-18 05:40 (UTC)

## Asked
Put the "hide" and "home" buttons of the side panel rows under a "..." dropdown. Reading taken: the hover buttons on each side panel row (Blue List, `components/shared/side-nav-items.js`), not the Blue Design site.

## Plan
- [x] find the two buttons
- [x] one "..." button per row opening the shared context menu (home, hide)
- [x] keep the home row marked in the primary colour
- [x] changelog line (fr)
- [x] `npm ci`, side-nav unit test, `npm run check`, screenshot at 1280 px
- [x] commit, push, PR assigned to AldeRoberge (not merged)

## Decisions
- Used `ContextMenu.show` (the shared menu) rather than a new popover.
- The home row keeps its "..." visible in the primary colour, so the home mark is still on screen.
- Folding headers (Avancé) have no page, so their menu only offers hide.

## Files touched
- `components/shared/side-nav-items.js`
- `components/shared/side-nav.css`
- `CHANGELOG.md`

## Changelog line
Menu latéral : le bouton « ... » de chaque ligne ouvre un menu pour définir la page d’accueil ou masquer la ligne, à la place des deux boutons.

## Retro
- **Duration:** about 20 minutes.
- **Verified how:** `node --test test/side-nav.test.js` (4 pass), `npm run check` (structure ok), one Playwright render of table.html at 1280 px with the menu open (screenshot only, not at phone width or in dark mode).
- **Wasted time on:** nothing significant.
- **Faster next time:** nothing.
- **Perfect?** no: the phone menu (mobile-nav.js) was not changed, and phone width, dark mode and the menu on a hidden row were not looked at.
- **Follow-up:** check the menu at phone width and in dark mode, and on the Avancé folding header.
