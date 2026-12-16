# Phone save menu and history filters
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16
- **Finished at:** 2026-12-16 12:59

## Asked
On phones: one floppy icon for both save states (check, cross, spinner), with the history button inside its menu. History panel: hide filters with 0 entries.

## Plan
- [x] floppy icon and menu (640px and under)
- [x] hide empty history filters
- [x] changelog line
- [x] checks pass; committed; on `main`

## Decisions
- Offline counts as an issue (red cross).
- The menu row presses the existing `[data-nav="history"]` button, so no new coupling.

## Files touched
- `components/work/work-saves.js`, `components/shared/history-panel.js`

## Changelog line
Two lines under 2026-12-16.

## Retro
- **Duration:** about 30 min.
- **Verified how:** unit suite, `npm run check`, renders of an isolated harness in Edge. Not seen in the signed-in app.
- **Wasted time on:** flaky tool (heredoc escaping).
- **Faster next time:** write patch scripts with the Write tool.
- **Perfect?** no: not looked at in the real signed-in app.
- **Follow-up:** none
