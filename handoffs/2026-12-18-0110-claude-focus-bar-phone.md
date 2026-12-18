# Focus bar on phones

- **Agent:** claude
- **Asked at:** 2026-12-18 01:10 (local)
- **Finished at:** 2026-12-18 01:25

## Asked
"I don't see it", with a phone screenshot of the Tableau: the focus bar only lived in the wide-screen top bar.

## Plan
- [x] move the bar into the view header on phones (side-nav.js placeFocusBar), title keeps its icon only
- [x] empty state opens the phone search
- [x] changelog line
- [x] check, unit tests, look at 390 px (empty, open, step, done, star list); committed; on `main`

## Decisions
- One bar element moved between the top bar and the phone header by a media query, like the history buttons (placeActions).

## Files touched
- `components/shared/side-nav.js`, `components/shared/focus-bar.js`, `components/shared/focus-bar.css`, `CHANGELOG.md`, `handoffs/OPEN.md`

## Changelog line
- Barre de progression : aussi sur téléphone, dans l’en-tête de chaque vue, avec l’étoile des points.

## Retro
- **Duration:** 15 min.
- **Verified how:** Playwright at 390x844 against the fake Trello, and 1280 still mounts; `npm run check`, unit tests pass.
- **Wasted time on:** nothing.
- **Faster next time:** design for the phone header from the start (the user is on a phone).
- **Perfect?** no: not seen on a real iPhone; points not synced between devices.
- **Follow-up:** see OPEN.md.
