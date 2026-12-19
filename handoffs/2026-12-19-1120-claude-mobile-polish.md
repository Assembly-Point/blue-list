# Mobile polish: 12 reported problems and what turned up next to them

- **Agent:** claude
- **Asked at:** 2026-12-19 (morning)
- **Finished at:** 2026-12-19 11:25

## Asked
Try the app, find problems and fix them. Twelve examples: save button colour, footer on Assistant, conversation list, share icon, header gap, search field, pull to refresh, Dashboard bottom gap, Security last, task from the top bar, Notes header, day page text.

## Plan
- [x] run the app locally, phone and desktop, light and dark
- [x] the twelve examples
- [x] extra problems found on the way
- [x] changelog, guide (en and fr)
- [x] checks for what was touched pass; committed; on `main`

## Decisions
- The bottom bar hides on the real keyboard (visualViewport), no longer on field focus.
- Pull to refresh reloads the page; off where a drag pans (Mindmap), in dialogs, and once scrolled.
- The task window hides the view tabs only inside the app's own modal; the full page keeps them.
- Day pages no longer store the explanation in their text; the old one is stripped on load.
- Extra fixes: icons drawn as a tag, priority label overlap, Table long titles, toast over the bottom bar, Dashboard tools under the "+", long task names leaving the page in Documents, local /app without sign-in.

## Files touched
- `components/shared/` (mobile-nav, pull-refresh, page-toolbar, settings, view-tabs, icons), `components/{agent,dashboard,docs,keep,work}/`, `popup.html`, `settings.html`, the view pages (script tag), `scripts/work-dev.js`, tests

## Changelog line
See `CHANGELOG.md`, 2026-12-19 (ten lines).

## Retro
- **Duration:** about one morning.
- **Verified how:** unit tests, and Playwright screenshots and touch gestures at 390 and 1280 px, light and dark.
- **Wasted time on:** stale sibling vvd-icons checkout.
- **Faster next time:** `node scripts/work-dev.js` now serves /app locally without sign-in.
- **Perfect?** no: not tried on a real phone with its keyboard.
- **Follow-up:** see `OPEN.md`, 2026-12-19.
