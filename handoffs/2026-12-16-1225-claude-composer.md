# Nicer assistant box
- **Agent:** claude (Sonnet 5.5)

## Asked
Bottom AI chat panel nicer: more bottom padding, controls for power, model, tools, images.

## Plan
- [x] one card composer, chip + menu per setting, image button
- [x] more bottom padding; fix phone bottom bar covering the box
- [x] changelog, checks, browser check

## Files touched
`components/shared/assistant-dock{.js,.css,-settings.js}`, `view-shell.css`, `mobile-nav.css`, `?v=dock-9` pages, `CHANGELOG.md`

## Changelog line
Assistant : boîte plus aérée, réglages visibles et bouton image.

## Retro
- **Verified how:** dock tests, `npm run check`, Table in fake Trello (desktop, menu, 375 px).
- **Wasted time on:** long heredocs truncated; `.tp-page` padding outranking `body.has-mobile-nav`.
- **Faster next time:** Write tool for scripts.
- **Perfect?** no: only Table opened; dark mode not looked at.
