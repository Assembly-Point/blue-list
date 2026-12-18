# Assistant page: no layout shift on load, one title

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 06:21 (local)
- **Finished at:** 2026-12-18 07:05

## Asked
The Assistant page jumps a lot while it loads, and it shows two redundant titles. Reading taken: the page is Blue List's assistant.html (not the apds AssistantUI).

## Plan
- [x] measure the shifts with a layout-shift observer on the fake Trello (`npm run test:pw:serve`)
- [x] drop the static "Assistant" header (the side nav and the phone header already name the page; "Par où commencer ?" stays as the one title)
- [x] hold the place of the docked conversation list so the tabs below stop jumping 70 px
- [x] re-measure; look at desktop (open and folded panel) and phone widths
- [x] changelog line, `npm run check` and unit tests pass; PR merged

## Decisions
- The page jumped for four reasons: the docked conversation list pushed the nav tabs down 70 px, the connect card flashed for a frame before the saved provider was read (then the composer appeared and moved the title 13 px), the header search was drawn full width until the lazily loaded focus bar shrank it, and a static "Assistant" header repeated the side nav label.
- Header: the title is hidden on the Assistant page only (CSS); the list buttons stay on phones.
- Search box: `visibility: hidden` (keeps its place) until the focus bar has mounted, 2 s timeout fallback.
- Chat panel: hidden while the provider is pending (`providerPending`), connect card starts hidden.

## Files touched
- `components/agent/agent-chats.css`, `agent-ui.css`, `agent-ui-agent.js`, `agent-ui-btn.js`, `agent-ui-lane.js`
- `components/shared/side-nav.js`, `side-nav.css`
- cache-busting `?v=` bumps in the HTML pages that load agent-ui.css and agent-chats.css
- `CHANGELOG.md`

## Changelog line
Assistant : la page ne saute plus au chargement ... et le titre en double disparaît.

## Retro
- **Duration:** about 45 min
- **Verified how:** layout-shift observer on the fake Trello (assistant, table, kanban: 0.022 to 0 on the assistant); screenshots at 1280, folded panel, dark, 390 phone; `npm run check` and `npm run test:unit` pass. Playwright e2e not run (@playwright/test not installed here).
- **Wasted time on:** other: first tried the live dev server, which needs real Trello; the fake Trello (`npm run test:pw:serve`) is the way.
- **Faster next time:** start the fake Trello and the layout-shift observer first.
- **Perfect?** yes, except the folded-panel search box is narrow (not from this change).
- **Follow-up:** none
