# Side panel drag-to-collapse, logo button
- **Agent:** claude (Sonnet 5.5)

## Asked
Make the left panel resizable into its collapsed state, and use the app logo instead of the hamburger icon.

## Plan
- [x] drag / arrows fold into the 56px icon rail and unfold, stored width kept
- [x] logo replaces `menu-2` (still toggles the panel on click)
- [x] changelog line
- [x] tests, `npm run check`, one render; on `main`

## Files touched
- `components/shared/side-nav.js`, `components/shared/side-nav.css`, `test/side-nav.test.js`, `CHANGELOG.md`

## Retro
- **Verified how:** `node --test test/side-nav.test.js`, `npm run check`, render of table.html at 1200px (light). Dark theme and real pointer drag not tried (synthetic events).
- **Perfect?** yes, apart from the above.
- **Follow-up:** none
