# Drive saving icon: Drive logo with an hourglass

- **Agent:** claude
- **Asked at:** 2026-12-18 05:20 (container time)
- **Finished at:** 2026-12-18 05:40

## Asked
The /app header icon shown while saving to Google Drive was a tag glyph. It should be the Google Drive logo with an hourglass.

## Plan
- [x] find why a tag shows (icon names missing from the vvd map fall back to the tag glyph)
- [x] Drive states use `brand-google-drive`, with a small badge (hourglass while working, x on error)
- [x] same glyph in the phone menu rows; fix the other missing names nearby
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- Used icons already in the generated set (the vvd-icons library is not in this checkout, so `npm run icons` cannot add `cloud-upload` or `cloud-x`).
- Server-only states (sending, sync error) keep the cloud, with the same badges; saved to Drive is the green Drive logo.
- `backup-local.js`: `cloud-upload` became `upload`, `database-exclamation` became `alert-triangle` (both drew a tag too).

## Files touched
- `components/work/work-saves.js`
- `components/work/backup-local.js`
- `CHANGELOG.md`

## Changelog line
- Application : pendant l'enregistrement dans Google Drive, l'icône en haut à droite est le logo Google Drive avec un sablier, au lieu d'une étiquette.

## Retro
- **Duration:** 20 min
- **Verified how:** one render of every state (Playwright, dark and light, 900 and 400 px, phone menu open); `npm run check`.
- **Wasted time on:** nothing.
- **Faster next time:** grep the generated icon list before using a new icon name.
- **Perfect?** no: not seen on bluelist.io against a real Drive save.
- **Follow-up:** none.
