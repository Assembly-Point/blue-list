# Documents sidebar: documents may stay in the Documents section

- **Agent:** claude (Opus)
- **Asked at:** 2026-12-18 01:20
- **Finished at:** 2026-12-18 01:30

## Asked
Follow-up of 2026-12-18-0038-claude-docs-custom-sidebar: should a root document dropped in the Documents section stay there instead of moving to Notes? User said "you decide": yes.

## Plan
- [x] model: `filed` map in the folder index (parse, pack, undo diff)
- [x] UI: `M.rootSection` buckets root rows; drag beside a folder or a filed document files it, beside a note unfiles it; the Documents section `+` creates filed documents; moving into a folder clears it
- [x] drag-to-place recorded in the undo history like other moves
- [x] changelog line; OPEN.md item removed
- [x] checks pass; looked at in a browser; merged to `main`

## Decisions
- Notes stays the default home of a new root document; only an explicit placement files it in Documents.

## Files touched
- `components/docs/docs-model-html-folders.js`, `docs-ui-arrange.js`, `docs-ui-folder.js`, `docs-ui-hist.js`
- `docs.html`, `drive.html`, `sandbox/e2e/docs.html`, `test/docs-folders.test.js`, `CHANGELOG.md`, `handoffs/OPEN.md`

## Changelog line
Documents : un document glissé dans la section Documents, ou créé avec son `+`, y reste au lieu de passer dans Notes.

## Retro
- **Duration:** about 10 min.
- **Verified how:** unit tests (full suite); one Playwright run on the fake Trello (table created from the Documents `+`, note dragged beside a folder; both end in Documents).
- **Wasted time on:** nothing.
- **Faster next time:** nothing notable.
- **Perfect?** yes, dark theme not looked at.
- **Follow-up:** none.
