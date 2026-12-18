# Unified design language + component gym
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16
- **Finished at:** 2026-12-16

## Asked
Same page/layer colours everywhere; a /testing/gym page showing components, with a theme dropdown.

## Plan
- [x] audit computed backgrounds per page
- [x] one token file, views and public pages on it
- [x] /testing/gym
- [x] changelog, tests, on `main`

## Decisions
- Page white (light) / #1d2125 (dark); surface-subtle for wells and rails; surface for cards. Tokens in `components/shared/tokens.css`.
- Landing page (marketing) left as is.
- Gym theme lives in the URL, never saved.

## Files touched
- `components/shared/{tokens.css,trello-theme.css,theme.js,trello-polish.css,site-page.css}`, priority-ui, today-ui, mindmap-ui, backup, roadmap CSS
- `testing/gym.html`, `components/testing/gym.{js,css}`, public page HTML

## Changelog line
Style unifié (voir CHANGELOG.md).

## Retro
- **Duration:** about 30 min.
- **Verified how:** check, unit tests, Chrome screenshots of 8 pages light/dark and the gym (tmp/style-*.png), against the fake Trello.
- **Wasted time on:** flaky tool (batched writes refused once).
- **Faster next time:** sample computed backgrounds first.
- **Perfect?** no: hard-coded status colours remain in agent blocks, docs table, weather; gym shows base components, not every shared widget.
- **Follow-up:** OPEN.md line.
