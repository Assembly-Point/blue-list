# Brand page: animated success and error badges

- **Agent:** claude
- **Asked at:** 2026-12-18 05:50 (container time)
- **Finished at:** 2026-12-18 06:25

## Asked
Add animated icons to the brand page, like the red x and the green checkmark. They become a red and a green blueberry, with the mark moved on top like the logo, and return to the current (flat badge) state by default.

## Plan
- [x] `assets/badges/success.svg` and `error.svg`: flat badge at rest, CSS animation inside the SVG to the berry and back
- [x] brand page section "Icônes animées" with downloads, replay on hover, focus and click
- [x] look at it: rest and mid-animation, 1000 and 390 px
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- Reading taken: the resting look is today's flat badge (coloured disc, white mark centred); the berry is the animated state.
- The berry reuses the logo's crown path and shading, recoloured; colours are the app's status green and red.
- Brand page only: the app's save badge is unchanged.
- Class names carry a per-file prefix (`ok-`, `err-`), because an inlined SVG's style rules apply to the whole page.

## Files touched
- `assets/badges/success.svg`, `assets/badges/error.svg`
- `brand/brand-badges.js`, `brand/index.html`
- `CHANGELOG.md`

## Changelog line
- Page Marque : deux icônes animées, Réussi (bleuet vert avec un crochet) et Erreur (bleuet rouge avec un x). Au survol, le signe monte sur la couronne comme dans le logo, puis revient au centre.

## Retro
- **Duration:** 35 min
- **Verified how:** renders of the SVG frames at 96 and 24 px; the brand page on the dev server at 1000 and 390 px, at rest, on hover and after.
- **Wasted time on:** stale server: the dev server's live reload fired on my own files in `tmp/`.
- **Faster next time:** keep logs and screenshots out of the repo while `npm run dev` runs.
- **Perfect?** no: a native speaker should check the two French descriptions.
- **Follow-up:** none.
