# Use the app, find and land improvements (10 scouts, 10 implementers)

- **Agent:** claude (Opus 5.5 coordinating, Sonnet 5.5 agents, as asked)
- **Asked at:** 2026-12-18 00:40
- **Finished at:** 2026-12-18 01:57

## Asked
Actually use the app and find ways to improve it: 10 Sonnet agents scout, 10 implement, commit and merge to `main` often, five hours at most.

## Plan
- [x] baseline: check and unit tests green, demo build running
- [x] 10 scouts used the demo in real browsers: 83 findings
- [x] 10 implementers in worktrees, each landing one fix at a time, then second rounds from the review
- [x] combined result reviewed: every view at 1280 and 390, light and dark
- [x] worktrees removed (the local `agent/*` branches stay: deleting branches needs the owner)

## Decisions
- Scouts and implementers used the demo build (seeded data in the tab), never real accounts.
- Landing was serialised by a lock: merge `origin/main`, check, all unit tests, push.
- Readability wins over "everything visible" when Mindmap and Parcours open.

## Files touched
One handoff per lot: `handoffs/2026-12-18-*-claude-{calendar-stats,mindmap-journey,kanban,docs-notes,tableau,dashboard,gantt,entities-settings,assistant-cards,shell}.md`.

## Changelog line
One per visible change, under 2026-12-18.

## Retro
- **Verified how:** unit tests, 93 Playwright tests, `e2e/focus-preload.js` on 15 views, screenshots of every view. Demo data only: not tried in real Trello or with a real Google or AI account.
- **Wasted time on:** CRLF files written by Python; with `merge=union` they duplicated CHANGELOG.md (repaired, see MEMORY.md).
- **Faster next time:** refuse CRLF in the landing step from the start.
- **Perfect?** no: see Follow-up.
- **Follow-up:** lines in `OPEN.md`.
