# Google Sheet sync: nicer look, Lexend, frozen first row

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-18 05:25 (local)
- **Finished at:** 2026-12-18 05:40

## Asked
Make the synced Google Sheet much nicer, in the Lexend font, with the first row frozen. Reading taken: this is the Trello Sheet sync Worker (`workers/trello-sheet-sync`), all three tabs, both themes.

## Plan
- [x] Lexend in the light theme too (it was Arial; dark already used it)
- [x] First row frozen on Tâches, Journal, Activités (already was; kept and tested)
- [x] Nicer look: no grid, soft row lines, tinted header with a firmer line and taller row, faint row banding, centered number/date columns, widths for every column, blue tab colors
- [x] Existing sheets repaint once on the next sync (`formatVersion` in `_Config`)
- [x] changelog line; checks pass

## Decisions
- Banding is a conditional rule added first so the progress gradient and the completed gray still win.
- Data row heights not set: a row range past the grid size makes the Sheets API refuse the whole batch.
- Worker must be deployed for sheets to pick the new look.

## Files touched
- `workers/trello-sheet-sync/src/sync.js`
- `test/sheet-sync-engine.test.js`
- `CHANGELOG.md`

## Changelog line
Google Sheet : police Lexend, première ligne figée, en-tête plus net, lignes alternées, colonnes mieux alignées.

## Retro
- **Duration:** 15 min.
- **Verified how:** tests (sheet-sync-engine, full unit suite, npm run check). Not opened in real Google Sheets.
- **Wasted time on:** nothing.
- **Faster next time:** n/a.
- **Perfect?** no: not seen in a real Sheet (only fakes).
- **Follow-up:** deploy the Worker, then open the Sheet once: `npm --prefix workers/trello-sheet-sync run deploy`.
