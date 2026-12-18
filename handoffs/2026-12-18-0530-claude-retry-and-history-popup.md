# Assistant retry button, history as a popup

- **Agent:** claude (cloud session)
- **Asked at:** 2026-12-18 05:30 (UTC, container clock)
- **Finished at:** 2026-12-18 05:55

## Asked
1. Add a retry button next to the pencil and copy icons on the person's own message in the assistant.
2. Make the "Historique" panel a popup in the middle of the screen instead of a strip docked at the bottom.

## Plan
- [x] Split `resumeFromUserMessage` into `rewindToUserMessage` (cancel the turn, drop the rows and history from that message) and the composer part
- [x] `retryFromUserMessage` + `attachUserRetryControl` (ti-refresh, hover reveal like pencil/copy, hidden on queued messages, shown on touch)
- [x] "Réessayer" in the user message right-click menu (icon refresh, group Modifier)
- [x] History panel: overlay + backdrop + centered dialog, Escape / backdrop / x close, focus to search, focus back on close, toast hidden while open
- [x] Table: every "Historique" entry opens the same popup; its drawer keeps Logs and Activités
- [x] Tests, `npm run check`, screenshots (desktop light and dark, phone)
- [x] changelog line

## Decisions
- Retry resends the same text as is and replaces everything after it (same rewind as edit, without the composer step).
- "History" read as the shared undo history panel (`history-panel.js`), the only history docked at the bottom.
- One popup for every view (shared code), Table included, so the views stay consistent.

## Files touched
- `components/agent/agent-ui-chat.js`, `components/agent/agent-ui-listen.js`, `components/agent/agent-ui.css`
- `components/shared/context-menu-core-agent.js`, `components/shared/context-menu-core-menu.js`, `components/shared/touch-base.css`
- `components/shared/history-panel.js`, `components/shared/history-panel.css`, `components/shared/view-shell.css`
- `components/table/table-ui-section.js`
- `test/context-menu.test.js`, `test/phone-basics.test.js`

## Changelog line
See CHANGELOG.md, 2026-12-18 (two lines).

## Retro
- **Duration:** about 25 minutes.
- **Verified how:** unit tests (all pass), `npm run check`; fake Trello + Playwright: retry replaced the answer (still one user row); popup on Kanban at 1200 px light and dark and 390 px; Escape closes; Table opens the popup and keeps its drawer closed.
- **Wasted time on:** ambiguous ask: the request started in the apds repo, the screenshot was Blue List.
- **Faster next time:** set `localStorage['tp-onboarded'] = '1'` before opening a page on the fake Trello, or it redirects to onboarding.
- **Perfect?** yes for what was asked; not checked on a real phone.
