# Docs, Notes, Drive scouted fixes

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 01:20 (local)
- **Finished at:** 2026-12-18 02:30

## Asked
Fix scout findings 1,2,3,7 (plus 5), then exercise @@ links, folder drag, doc colours, desktop dark mode.

## Plan
- [x] 1 notes autosave drafts (debounce 800 ms, pagehide, localStorage stash replayed on load)
- [x] 2 docs archive/restore/move/rename/task archive in undo history (diff of index entries)
- [x] 3 "Cliquer pour" wording in docs properties
- [x] 7 Drive demo empty state with sign-in
- [x] 5 title scales with page width
- [x] 4 one search message + hidden-completed action, 6 pin undo restores position (Notes toast z-index raised too), cover popover sized, remaining Cliquer pour (priority, entities), undo of open archived doc reopens it

## Decisions
- Folder-index edits record only the entries they touched, so undo never reverts another edit.
- Composer sync is held while a draft exists so its local id is not swapped mid-typing.
- Checked, nothing broken: @@ task link, folder drag, doc cover colours, dark desktop.

## Files touched
components/keep/keep-ui.js, keep-model.js; components/docs/docs-ui-folder.js, -hist.js, -paint.js, -cover.js, docs-model-html-folders.js, docs-trello.js, docs-ui.css; components/drive/drive-ui.js, drive.css; tests.

## Changelog line
Four lines under 2026-12-18 (Notes drafts, Documents history, empty properties, Drive demo, title).

## Retro
- **Duration:** about 70 minutes.
- **Verified how:** unit tests (keep-model, docs-folders) and browser runs of reload, archive+undo, drag, dark, 1280 and 390.
- **Wasted time on:** other (python writes CRLF on Windows; landed a CRLF keep-ui once, fixed next commit).
- **Faster next time:** edit with newline='' or the Edit tool.
- **Perfect?** no: findings 4 and 6 not done; other "Cliquer pour" strings remain outside docs.
- **Follow-up:** see OPEN.md.
