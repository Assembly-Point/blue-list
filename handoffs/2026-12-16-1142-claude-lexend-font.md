# Lexend everywhere
- **Agent:** claude (Opus 5.5)

## Asked
Make the app use the Lexend font. Read as: every page and every visual style.

## Plan
- [x] one font token, used by every page
- [x] screenshots of the views, desktop and phone
- [x] changelog line, checks, on `main`

## Decisions
- Cause: the styles Cristal, Fluide, Tonal and Sauge each replaced the font. `--tp-font` is now set once, in `trello-theme.css`.
- Code and build ids stay monospace; the meme effects keep their own fonts.

## Files touched
- `components/shared/` trello-theme, themes, trello-polish, site-page, linear-pick, quick-find (css), version.js
- gantt, keep, priority and agent-chats css, `work-sdk.js`, sign-in page in `workers/trello-sheet-sync/src/work/index.js`, `auth-return.html`, `outlook-auth.html`

## Changelog line
Toute l’application utilise la police Lexend, peu importe le style choisi.

## Retro
- **Verified how:** check, unit tests, computed font of all visible text on 13 pages (1280 light) and 6 pages (390 dark), screenshots.
- **Wasted time on:** nothing.
- **Perfect?** The sign-in and auth return pages were not looked at.
- **Follow-up:** none.
