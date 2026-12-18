# Page de connexion plus soignée

## Asked
"Make this page nicer" (screenshot of the Blue List sign-in page on phone).

## Plan
- [x] Restyle `signInPage` (name + quiet "Connexion" label, bigger logo glow, larger button, light/dark)
- [x] Look at it at 390 px, dark and light

## Decisions
- Page sits slightly above center; no new text or controls added (simple first).
- Light theme follows the device (`prefers-color-scheme`).

## Files touched
- workers/trello-sheet-sync/src/work/index.js
- CHANGELOG.md

## Changelog line
La page de connexion est plus soignée.

## Retro
Duration: short. Verified how: rendered the HTML in Chromium at 390 px, dark and light (logo asset missing from file://, only in the test). Perfect? yes. Follow-up: Worker deploy needed (`npm --prefix workers/trello-sheet-sync run deploy`).
